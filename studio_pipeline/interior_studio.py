import cv2
import torch
import numpy as np
from PIL import Image
from .config import DEVICE, CANVAS_W, CANVAS_H


class InteriorStudioProcessor:
    """
    Production studio pipeline for vehicle cabin/interior photographs:
    1. Multi-cue interior classification (BiRefNet silhouette absence + 3D depth structure).
    2. Dynamic A-pillar & dashboard cowl contour detection.
    3. Dual-pass SAM 2 point-prompted glass segmentation (Upper Sky pass + Lower Exterior
       Scenery pass) with explicit candidate diagnostics so masks are never silently dropped.
    4. Exact cabin trim protection (A-pillars, rearview mirror, side mirrors, dashboard cowl)
       and sub-pixel RGB edge matting with zero overlining.
    5. OEM white cyclorama glass synthesis & 5600K cabin lighting harmonization.
    """

    def __init__(self, segmenter):
        self.segmenter = segmenter

    def is_interior_shot(self, bgr_img: np.ndarray, car_alpha: np.ndarray, depth_map: np.ndarray) -> bool:
        fg_cov = float(np.mean(car_alpha > 100))
        if 0.08 <= fg_cov <= 0.82:
            return False

        h, w = bgr_img.shape[:2]
        gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY)

        upper_band = gray[int(h * 0.16) : int(h * 0.54), :]
        lower_band = gray[int(h * 0.55) : int(h * 0.92), :]

        bright_window_ratio = float(np.mean(upper_band > 155))
        dark_cabin_ratio = float(np.mean(lower_band < 135))

        d_upper = float(np.percentile(depth_map[int(h * 0.22) : int(h * 0.50), :], 30))
        d_lower = float(np.median(depth_map[int(h * 0.65) : int(h * 0.95), :]))

        return (bright_window_ratio > 0.06 and dark_cabin_ratio > 0.25) or (
            fg_cov < 0.05 and d_lower > d_upper + 0.08 and bright_window_ratio > 0.05
        )

    def _find_pillar_x_positions(self, depth_map: np.ndarray) -> tuple[int, int]:
        h, w = depth_map.shape[:2]
        band_d = depth_map[int(h * 0.30) : int(h * 0.45), :]
        profile_d = np.mean(band_d, axis=0)

        k = max(5, int(w * 0.02) | 1)
        smooth_d = cv2.GaussianBlur(profile_d.reshape(1, -1), (k, 1), 0).flatten()

        l_start, l_end = int(w * 0.08), int(w * 0.28)
        r_start, r_end = int(w * 0.72), int(w * 0.92)

        left_pillar_x = l_start + int(np.argmax(smooth_d[l_start:l_end]))
        right_pillar_x = r_start + int(np.argmax(smooth_d[r_start:r_end]))
        return left_pillar_x, right_pillar_x

    def _trace_dashboard_cowl_curve(self, lab_img: np.ndarray) -> np.ndarray:
        """
        Traces a smooth, continuous 1D y-curve y_cowl[x] representing the physical top lip
        of the black/dark dashboard cowl across the frame width.
        """
        h, w = lab_img.shape[:2]
        l_chan = lab_img[:, :, 0]
        y_top = int(h * 0.44)
        y_bot = int(h * 0.54)

        raw_y = np.full(w, int(h * 0.49), dtype=np.float32)
        for x in range(w):
            col_l = l_chan[y_top:y_bot, x]
            dark_ys = np.where(col_l < 82)[0]
            if len(dark_ys) >= 4:
                for idx in range(len(dark_ys) - 3):
                    if dark_ys[idx + 3] - dark_ys[idx] == 3:
                        raw_y[x] = float(y_top + dark_ys[idx])
                        break

        k_med = max(15, int(w * 0.05) | 1)
        smooth_y = cv2.medianBlur(raw_y.astype(np.uint8).reshape(1, -1), k_med).astype(np.float32).flatten()
        smooth_y = cv2.GaussianBlur(smooth_y.reshape(1, -1), (max(21, int(w * 0.08) | 1), 1), 0).flatten()
        return smooth_y.astype(np.int32)

    @torch.inference_mode()
    def _run_sam2_point_pass(
        self,
        rgb_pil: Image.Image,
        pos_pts: list[list[int]],
        neg_pts: list[list[int]],
        tag: str = "pass",
        max_area_ratio: float = 0.42,
    ) -> np.ndarray:
        """
        Runs SAM 2 using pure point prompts and logs candidate mask coverages
        so masks are never silently discarded.
        """
        h, w = rgb_pil.height, rgb_pil.width
        total_px = float(h * w)

        all_pts = pos_pts + neg_pts
        all_lbls = [1] * len(pos_pts) + [0] * len(neg_pts)

        inputs = self.segmenter.sam2_processor(
            images=rgb_pil,
            input_points=[[all_pts]],
            input_labels=[[all_lbls]],
            return_tensors="pt",
        ).to(DEVICE)

        outputs = self.segmenter.sam2(**inputs)
        masks = self.segmenter.sam2_processor.post_process_masks(
            outputs.pred_masks.cpu(),
            inputs["original_sizes"].cpu(),
        )[0]

        covs = []
        best = np.zeros((h, w), dtype=np.uint8)
        best_cov = 0.0
        for idx in range(masks.shape[1]):
            cand = masks[0, idx].numpy().astype(np.uint8) * 255
            cov = float(np.sum(cand > 0)) / total_px
            covs.append(f"m{idx}={cov:.1%}")
            if 0.005 <= cov <= max_area_ratio and cov > best_cov:
                best_cov = cov
                best = cand

        print(f"     [SAM2 {tag}] candidates: {', '.join(covs)} -> selected {best_cov:.1%}")
        return best

    def _guided_alpha_matte(self, bgr_img: np.ndarray, binary_mask: np.ndarray) -> np.ndarray:
        """
        Sub-pixel RGB-guided edge smoothing strictly inside a 1px boundary band
        (zero dilation, zero white halo/overlining onto A-pillars or mirror).
        """
        mask_f = (binary_mask > 128).astype(np.float32)
        guided = cv2.bilateralFilter(mask_f, d=5, sigmaColor=0.07, sigmaSpace=2.0)

        eroded = cv2.erode((binary_mask > 128).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1)
        dilated = cv2.dilate((binary_mask > 128).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1)

        alpha = np.where(eroded > 0, 1.0, np.where(dilated > 0, guided, 0.0))
        return np.clip(alpha * 255.0, 0, 255).astype(np.uint8)

    def extract_window_panes(self, bgr_img: np.ndarray, depth_map: np.ndarray) -> np.ndarray:
        """
        Extracts razor-sharp windshield and front side-window masks down to the dashboard
        cowl while preserving A-pillars, rearview mirror, and exterior side mirrors.
        """
        h, w = bgr_img.shape[:2]
        if not self.segmenter.has_sam2:
            return np.zeros((h, w), dtype=np.uint8)

        lab = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2LAB)
        l_chan = lab[:, :, 0]
        a_chan = lab[:, :, 1]
        gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY)
        rgb_pil = Image.fromarray(cv2.cvtColor(bgr_img, cv2.COLOR_BGR2RGB))

        left_px, right_px = self._find_pillar_x_positions(depth_map)
        cowl_y = self._trace_dashboard_cowl_curve(lab)

        center_strip = gray[:, int(w * 0.25) : int(w * 0.75)]
        bright_rows = np.where(np.mean(center_strip > 160, axis=1) > 0.25)[0]
        win_top = max(int(h * 0.18), int(bright_rows.min()) - int(h * 0.01)) if len(bright_rows) > 0 else int(h * 0.24)
        win_bot = int(np.median(cowl_y))

        common_neg = [
            [int(w * 0.50), int(h * 0.14)],                              # Roof headliner
            [int(w * 0.25), int(h * 0.22)],                              # Left sun visor
            [int(w * 0.75), int(h * 0.22)],                              # Right sun visor
            [int(w * 0.49), int(win_top + (win_bot - win_top) * 0.44)],  # Rearview mirror
            [int(w * 0.49), int(win_top + (win_bot - win_top) * 0.18)],  # Mirror stalk
            [left_px, int(h * 0.34)],                                    # Left A-pillar upper
            [left_px + int(w * 0.03), int(h * 0.43)],                    # Left A-pillar lower
            [right_px, int(h * 0.34)],                                   # Right A-pillar upper
            [right_px - int(w * 0.03), int(h * 0.43)],                   # Right A-pillar lower
            [int(w * 0.30), win_bot + 4],                                # Dashboard left
            [int(w * 0.50), win_bot + 4],                                # Dashboard center
            [int(w * 0.70), win_bot + 4],                                # Dashboard right
            [int(w * 0.50), int(h * 0.65)],                              # Center console
        ]

        # Pass A: Upper sky & bright glass across windshield + left/right side windows
        y_sky = int(win_top + (win_bot - win_top) * 0.28)
        pos_sky = [
            [max(4, int(left_px * 0.32)), y_sky + 10],
            [int(left_px + (right_px - left_px) * 0.24), y_sky],
            [int(left_px + (right_px - left_px) * 0.76), y_sky],
            [min(w - 4, int(right_px + (w - right_px) * 0.68)), y_sky + 10],
        ]
        mask_sky = self._run_sam2_point_pass(rgb_pil, pos_sky, common_neg, tag="sky", max_area_ratio=0.40)

        # Pass B: Lower exterior scenery inside the windshield & side windows (above cowl)
        y_low = int(win_top + (win_bot - win_top) * 0.74)
        pos_low = [
            [int(left_px + (right_px - left_px) * 0.28), y_low],
            [int(left_px + (right_px - left_px) * 0.50), y_low],
            [int(left_px + (right_px - left_px) * 0.72), y_low],
        ]
        mask_low = self._run_sam2_point_pass(rgb_pil, pos_low, common_neg, tag="lower", max_area_ratio=0.38)

        combined = cv2.bitwise_or(mask_sky, mask_low)

        # Clip strictly between headliner (win_top) and traced dashboard cowl curve (cowl_y)
        combined[: max(0, win_top - 2), :] = 0
        for x in range(w):
            combined[int(cowl_y[x]) :, x] = 0

        # Fill enclosed islands inside each window pane (e.g. outside van hood, fence, poles)
        contours, _ = cv2.findContours(combined, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        filled = np.zeros_like(combined)
        for cnt in contours:
            if cv2.contourArea(cnt) >= h * w * 0.003:
                cv2.drawContours(filled, [cnt], -1, 255, thickness=cv2.FILLED)

        # Re-clip below cowl curve after hole filling
        for x in range(w):
            filled[int(cowl_y[x]) :, x] = 0

        # Protect exterior side-view mirrors (colored or dark housings on left/right edges)
        side_mirror_zone = np.zeros((h, w), dtype=bool)
        side_mirror_zone[int(h * 0.43) : int(h * 0.54), : max(1, left_px - 6)] = True
        side_mirror_zone[int(h * 0.43) : int(h * 0.54), min(w - 1, right_px + 6) :] = True
        colored_mirror = (np.abs(a_chan.astype(np.int16) - 128) > 16) & side_mirror_zone
        dark_mirror = (l_chan < 110) & side_mirror_zone
        mirror_housing = cv2.dilate((colored_mirror | dark_mirror).astype(np.uint8), np.ones((3, 3), np.uint8))
        filled[mirror_housing > 0] = 0

        # Protect rearview mirror housing in upper-center windshield
        mir_x1, mir_x2 = int(w * 0.40), int(w * 0.58)
        mir_y1, mir_y2 = win_top, int(win_top + (win_bot - win_top) * 0.52)
        roi_d = depth_map[mir_y1:mir_y2, mir_x1:mir_x2]
        roi_l = l_chan[mir_y1:mir_y2, mir_x1:mir_x2]
        if roi_d.size > 0:
            is_mirror = (roi_d > float(np.percentile(roi_d, 74))) & (roi_l < 150)
            is_mirror_u8 = cv2.morphologyEx(is_mirror.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
            filled[mir_y1:mir_y2, mir_x1:mir_x2][is_mirror_u8 > 0] = 0

        coverage_pct = float(np.mean(filled > 0)) * 100.0
        print(f"     [Interior Glass] Masked {coverage_pct:.1f}% of frame as exterior window glass.")

        return self._guided_alpha_matte(bgr_img, filled)

    def _synthesize_studio_window_backdrop(self, h: int, w: int, studio_bg: np.ndarray) -> np.ndarray:
        bg = cv2.resize(studio_bg, (w, h), interpolation=cv2.INTER_LINEAR).astype(np.float32)

        y_norm = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
        x_norm = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]

        softbox = np.exp(-((x_norm * 0.85) ** 2 + ((y_norm - 0.32) * 3.0) ** 2)) * 7.0
        sun_strip = np.clip((0.29 - y_norm) * 14.0, 0.0, 5.0)
        horizon = np.where(y_norm > 0.43, (y_norm - 0.43) * 24.0, 0.0)

        glass_view = bg + softbox[..., None] - sun_strip[..., None] - horizon[..., None]
        return np.clip(glass_view, 228, 253)

    def _harmonize_cabin_lighting(self, bgr_img: np.ndarray, win_mask: np.ndarray) -> np.ndarray:
        cabin_mask = win_mask < 90
        lab = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2LAB).astype(np.float32)

        if np.any(cabin_mask):
            l_chan = lab[:, :, 0]
            shadow_lift = np.clip((110.0 - l_chan) * 0.24, 0.0, 18.0)
            l_lifted = np.clip(l_chan + shadow_lift, 0, 255).astype(np.uint8)

            clahe = cv2.createCLAHE(clipLimit=1.4, tileGridSize=(8, 8))
            l_clahe = clahe.apply(l_lifted).astype(np.float32)
            lab[:, :, 0] = l_lifted.astype(np.float32) * 0.65 + l_clahe * 0.35

            b_chan = lab[:, :, 2]
            median_b = float(np.median(b_chan[cabin_mask]))
            if median_b < 127.5:
                correction = np.clip((127.5 - median_b) * 0.55, 0.0, 8.0)
                lab[:, :, 2] = np.clip(b_chan + correction, 0, 255)

        return cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2BGR)

    def _compose_on_studio_canvas(self, interior_bgr: np.ndarray, studio_bg: np.ndarray) -> np.ndarray:
        h, w = interior_bgr.shape[:2]
        scale = min(CANVAS_W / float(w), CANVAS_H / float(h))
        nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
        interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LANCZOS4
        fg_resized = cv2.resize(interior_bgr, (nw, nh), interpolation=interp)

        if nw >= CANVAS_W * 0.88:
            canvas = studio_bg.copy()
            sx = (CANVAS_W - nw) // 2
            sy = (CANVAS_H - nh) // 2
            canvas[sy : sy + nh, sx : sx + nw] = fg_resized
            return canvas

        ambient = cv2.resize(interior_bgr, (CANVAS_W, CANVAS_H), interpolation=cv2.INTER_LINEAR)
        ambient = cv2.GaussianBlur(ambient, (0, 0), sigmaX=45, sigmaY=45).astype(np.float32)
        white_veil = studio_bg.astype(np.float32)
        canvas = (ambient * 0.16 + white_veil * 0.84).astype(np.uint8)

        sx = (CANVAS_W - nw) // 2
        sy = (CANVAS_H - nh) // 2

        shadow_mask = np.zeros((CANVAS_H, CANVAS_W), dtype=np.float32)
        shadow_mask[sy : sy + nh, sx : sx + nw] = 1.0
        shadow_blur = cv2.GaussianBlur(shadow_mask, (0, 0), sigmaX=18, sigmaY=18)
        canvas = np.clip(canvas.astype(np.float32) * (1.0 - shadow_blur[..., None] * 0.10), 0, 255).astype(np.uint8)

        canvas[sy : sy + nh, sx : sx + nw] = fg_resized
        return canvas

    def process_interior(self, bgr_img: np.ndarray, depth_map: np.ndarray, studio_bg: np.ndarray) -> np.ndarray:
        h, w = bgr_img.shape[:2]

        win_mask = self.extract_window_panes(bgr_img, depth_map)
        cabin_lit = self._harmonize_cabin_lighting(bgr_img, win_mask).astype(np.float32)
        glass_bg = self._synthesize_studio_window_backdrop(h, w, studio_bg)

        alpha = (win_mask.astype(np.float32) / 255.0)[..., None]
        composited = glass_bg * alpha + cabin_lit * (1.0 - alpha)

        norm = np.clip(composited, 0, 255) / 255.0
        curved = norm - 0.018 * np.sin(2.0 * np.pi * norm)
        interior_final = np.clip(curved * 255.0, 0, 255).astype(np.uint8)

        return self._compose_on_studio_canvas(interior_final, studio_bg)