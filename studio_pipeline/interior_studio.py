from pathlib import Path
import cv2
import torch
import torch.nn as nn
import numpy as np
from .config import DEVICE, CANVAS_W, CANVAS_H

MODEL_PATH = Path(__file__).resolve().parent / "trained_interior_model.pt"
TRAIN_SIZE = (384, 288)


class InteriorGlassNet(nn.Module):
    """Fast CPU-optimized multi-scale depthwise-separable network matching
    train_from_pairs.py for trained_interior_model.pt."""

    def __init__(self, in_channels: int = 10):
        super().__init__()
        self.stem = nn.Sequential(
            nn.Conv2d(in_channels, 24, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(24),
            nn.ReLU(inplace=True),
        )
        self.branch1 = nn.Sequential(
            nn.Conv2d(24, 24, kernel_size=3, padding=1, groups=24, bias=False),
            nn.Conv2d(24, 20, kernel_size=1, bias=False),
            nn.BatchNorm2d(20),
            nn.ReLU(inplace=True),
        )
        self.branch2 = nn.Sequential(
            nn.Conv2d(24, 24, kernel_size=3, padding=2, dilation=2, groups=24, bias=False),
            nn.Conv2d(24, 20, kernel_size=1, bias=False),
            nn.BatchNorm2d(20),
            nn.ReLU(inplace=True),
        )
        self.head = nn.Sequential(
            nn.Conv2d(40, 20, kernel_size=1, bias=False),
            nn.BatchNorm2d(20),
            nn.ReLU(inplace=True),
            nn.Conv2d(20, 1, kernel_size=1),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.stem(x)
        multi = torch.cat([self.branch1(h), self.branch2(h)], dim=1)
        return self.head(multi)


class InteriorStudioProcessor:
    """Replace exterior scenery visible through car windows with the studio
    cyclorama using Grounding DINO + SAM 2 + trained_interior_model.pt."""

    def __init__(self, segmenter):
        self.segmenter = segmenter
        self.glass_net = None
        self._load_trained_model()

    def _load_trained_model(self) -> None:
        if not MODEL_PATH.exists():
            print(f"[Interior Model] {MODEL_PATH.name} not found; using Grounded SAM 2 fallback.")
            return
        try:
            model = InteriorGlassNet(in_channels=10).to(DEVICE)
            state_dict = torch.load(MODEL_PATH, map_location=DEVICE, weights_only=True)
            model.load_state_dict(state_dict)
            model.eval()
            self.glass_net = model
            print(f"[Interior Model] Loaded trained weights from {MODEL_PATH}")
        except Exception as exc:
            self.glass_net = None
            print(f"[Interior Model] Failed to load {MODEL_PATH.name} ({exc}); using Grounded SAM 2 fallback.")

    @staticmethod
    def _safe_depth(depth_map: np.ndarray, shape: tuple[int, int]) -> np.ndarray:
        h, w = shape
        if depth_map is None or depth_map.size == 0:
            return np.zeros((h, w), dtype=np.float32)
        depth = np.asarray(depth_map, dtype=np.float32)
        if depth.ndim == 3:
            depth = np.squeeze(depth)
        if depth.shape != (h, w):
            depth = cv2.resize(depth, (w, h), interpolation=cv2.INTER_LINEAR)
        return np.nan_to_num(depth, nan=0.0, posinf=0.0, neginf=0.0)

    def is_interior_shot(
        self,
        bgr_img: np.ndarray,
        car_alpha: np.ndarray,
        depth_map: np.ndarray,
    ) -> bool:
        h, w = bgr_img.shape[:2]
        if h < 8 or w < 8:
            return False

        gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY)
        depth = self._safe_depth(depth_map, (h, w))

        upper_band = gray[int(h * 0.12):int(h * 0.56), :]
        lower_band = gray[int(h * 0.55):int(h * 0.94), :]
        bright_window_ratio = float(np.mean(upper_band > 155)) if upper_band.size else 0.0
        dark_cabin_ratio = float(np.mean(lower_band < 140)) if lower_band.size else 0.0

        upper_depth = depth[int(h * 0.18):int(h * 0.50), :]
        lower_depth = depth[int(h * 0.65):int(h * 0.95), :]
        d_upper = float(np.percentile(upper_depth, 30)) if upper_depth.size else 0.0
        d_lower = float(np.median(lower_depth)) if lower_depth.size else 0.0

        fg_cov = float(np.mean(car_alpha > 100)) if car_alpha is not None and car_alpha.size else 0.0

        appearance_cue = bright_window_ratio > 0.05 and dark_cabin_ratio > 0.22
        depth_cue = (
            fg_cov < 0.05
            and d_lower > d_upper + 0.08
            and bright_window_ratio > 0.04
        )
        is_interior = bool(appearance_cue or depth_cue)

        print(
            "[Interior Detection] "
            f"Foreground={fg_cov:.1%}, Bright={bright_window_ratio:.1%}, "
            f"Dark={dark_cabin_ratio:.1%}, DepthUpper={d_upper:.3f}, "
            f"DepthLower={d_lower:.3f}, Interior={is_interior}"
        )
        return is_interior

    @staticmethod
    def _build_feature_tensor(
        bgr_img: np.ndarray,
        depth_map: np.ndarray,
        sam_prob: np.ndarray,
        size: tuple[int, int] = TRAIN_SIZE,
    ) -> np.ndarray:
        tw, th = size
        bgr_r = cv2.resize(bgr_img, (tw, th), interpolation=cv2.INTER_AREA)
        lab_r = cv2.cvtColor(bgr_r, cv2.COLOR_BGR2LAB).astype(np.float32) / 255.0
        rgb_f = bgr_r.astype(np.float32) / 255.0
        depth_r = cv2.resize(depth_map.astype(np.float32), (tw, th), interpolation=cv2.INTER_LINEAR)
        d_min, d_max = float(depth_r.min()), float(depth_r.max())
        depth_n = (depth_r - d_min) / max(1e-5, d_max - d_min)
        sam_r = cv2.resize(sam_prob.astype(np.float32), (tw, th), interpolation=cv2.INTER_LINEAR)

        xs = np.linspace(0.0, 1.0, tw, dtype=np.float32)[None, :].repeat(th, axis=0)
        ys = np.linspace(0.0, 1.0, th, dtype=np.float32)[:, None].repeat(tw, axis=1)

        return np.stack(
            [
                rgb_f[:, :, 0], rgb_f[:, :, 1], rgb_f[:, :, 2],
                lab_r[:, :, 0], lab_r[:, :, 1], lab_r[:, :, 2],
                depth_n, sam_r, xs, ys,
            ],
            axis=0,
        ).astype(np.float32)

    @torch.inference_mode()
    def _predict_with_trained_model(self, bgr_img: np.ndarray, depth_map: np.ndarray) -> np.ndarray:
        h, w = bgr_img.shape[:2]
        sam_prob = self.segmenter.get_interior_window_proposal(bgr_img, depth_map)
        feat = self._build_feature_tensor(bgr_img, depth_map, sam_prob, size=TRAIN_SIZE)
        x_tensor = torch.tensor(feat[None, ...], dtype=torch.float32, device=DEVICE)
        prob_low = torch.sigmoid(self.glass_net(x_tensor))[0, 0].cpu().numpy()

        # Bicubic upsampling avoids linear staircase artifacts
        prob_full = cv2.resize(prob_low, (w, h), interpolation=cv2.INTER_CUBIC)

        d_min, d_max = float(depth_map.min()), float(depth_map.max())
        depth_norm = (depth_map - d_min) / max(1e-5, d_max - d_min)
        far_enough = depth_norm < np.percentile(depth_norm, 62)

        # Sharp Edge Architecture:
        # Snap directly to SAM 2's full-resolution sub-pixel mask (sam_prob > 0.50)
        # wherever InteriorGlassNet confirms the region is window glass (prob_full > 0.32).
        if np.any(sam_prob > 0.5):
            sam_binary = (sam_prob > 0.50) & (prob_full > 0.32)
            net_core = (prob_full > 0.72) & far_enough
            confident_glass = sam_binary | net_core
        else:
            confident_glass = (prob_full > 0.62) & far_enough

        binary = confident_glass.astype(np.uint8) * 255
        binary[int(h * 0.64) :, :] = 0

        binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8), iterations=1)

        contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        pane_mask = np.zeros_like(binary)
        min_area = max(24.0, h * w * 0.0012)
        for contour in contours:
            if cv2.contourArea(contour) >= min_area:
                cv2.drawContours(pane_mask, [contour], -1, 255, thickness=cv2.FILLED)

        coverage = float(np.mean(pane_mask > 0)) * 100.0
        print(f"[Interior Glass - Grounded SAM2 + Sharp Edge] Window coverage: {coverage:.2f}%")
        cv2.imwrite("debug_window_mask.png", pane_mask)
        return self._guided_alpha_matte(bgr_img, pane_mask)

    def _guided_alpha_matte(
        self,
        bgr_img: np.ndarray,
        binary_mask: np.ndarray,
        hard_barrier: np.ndarray | None = None,
    ) -> np.ndarray:
        """Joint RGB-guided sub-pixel edge snapping for crisp pillar & trim transitions."""
        if hard_barrier is not None:
            binary = ((binary_mask > 127) & (hard_barrier == 0)).astype(np.uint8)
        else:
            binary = (binary_mask > 127).astype(np.uint8)

        if not np.any(binary):
            return np.zeros_like(binary_mask, dtype=np.uint8)

        mask_f = binary.astype(np.float32)
        gray_guide = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0

        try:
            guided = cv2.ximgproc.guidedFilter(
                guide=gray_guide, src=mask_f, radius=2, eps=1e-4
            )
        except AttributeError:
            gx = cv2.Sobel(gray_guide, cv2.CV_32F, 1, 0, ksize=3)
            gy = cv2.Sobel(gray_guide, cv2.CV_32F, 0, 1, ksize=3)
            edge_strength = np.clip(np.hypot(gx, gy) * 4.0, 0.0, 1.0)
            blurred = cv2.GaussianBlur(mask_f, (3, 3), 0.75)
            guided = mask_f * edge_strength + blurred * (1.0 - edge_strength)

        kernel = np.ones((3, 3), np.uint8)
        eroded = cv2.erode(binary, kernel, iterations=1)
        dilated = cv2.dilate(binary, kernel, iterations=1)

        alpha = np.where(eroded > 0, 1.0, np.where(dilated > 0, np.clip(guided, 0.0, 1.0), 0.0))
        if hard_barrier is not None:
            alpha[hard_barrier > 0] = 0.0
        return np.clip(alpha * 255.0, 0, 255).astype(np.uint8)

    def extract_window_panes(self, bgr_img: np.ndarray, depth_map: np.ndarray) -> np.ndarray:
        h, w = bgr_img.shape[:2]
        depth = self._safe_depth(depth_map, (h, w))

        if self.glass_net is not None:
            return self._predict_with_trained_model(bgr_img, depth)

        sam_prob = self.segmenter.get_interior_window_proposal(bgr_img, depth)
        pane_mask = (sam_prob > 0.5).astype(np.uint8) * 255
        cv2.imwrite("debug_window_mask.png", pane_mask)
        return self._guided_alpha_matte(bgr_img, pane_mask)

    def _synthesize_studio_window_backdrop(
        self,
        h: int,
        w: int,
        studio_bg: np.ndarray,
    ) -> np.ndarray:
        if studio_bg is None or studio_bg.size == 0:
            raise ValueError("studio_bg is empty; expected the background from render_cyclorama_background().")
        return cv2.resize(studio_bg, (w, h), interpolation=cv2.INTER_LANCZOS4)

    def _harmonize_cabin_lighting(self, bgr_img: np.ndarray, win_mask: np.ndarray) -> np.ndarray:
        """Lift cabin shadows and sharpen crisp micro-detail around pillars and trim."""
        cabin_mask = win_mask < 90
        lab = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2LAB).astype(np.float32)
        if np.any(cabin_mask):
            l_chan = lab[:, :, 0]
            shadow_lift = np.clip((110.0 - l_chan) * 0.18, 0.0, 14.0)
            lifted = np.clip(l_chan + shadow_lift, 0, 255).astype(np.uint8)
            clahe = cv2.createCLAHE(clipLimit=1.35, tileGridSize=(8, 8))
            enhanced = clahe.apply(lifted).astype(np.float32)
            l_out = lifted.astype(np.float32) * 0.72 + enhanced * 0.28

            blur_l = cv2.GaussianBlur(l_out, (0, 0), sigmaX=1.1, sigmaY=1.1)
            l_sharp = np.clip(l_out + 0.42 * (l_out - blur_l), 0, 255)
            lab[:, :, 0] = np.where(cabin_mask, l_sharp, l_out)

            b_chan = lab[:, :, 2]
            median_b = float(np.median(b_chan[cabin_mask]))
            if median_b < 127.5:
                correction = np.clip((127.5 - median_b) * 0.35, 0.0, 5.0)
                lab[:, :, 2] = np.clip(b_chan + correction, 0, 255)
        return cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2BGR)

    def _compose_on_studio_canvas(self, interior_bgr: np.ndarray, studio_bg: np.ndarray) -> np.ndarray:
        h, w = interior_bgr.shape[:2]
        canvas_bg = cv2.resize(studio_bg, (CANVAS_W, CANVAS_H), interpolation=cv2.INTER_LANCZOS4)
        scale = min(CANVAS_W / float(w), CANVAS_H / float(h))
        nw = max(1, int(round(w * scale)))
        nh = max(1, int(round(h * scale)))
        interpolation = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LANCZOS4
        resized = cv2.resize(interior_bgr, (nw, nh), interpolation=interpolation)

        sx = (CANVAS_W - nw) // 2
        sy = (CANVAS_H - nh) // 2
        canvas = canvas_bg.copy()
        canvas[sy:sy + nh, sx:sx + nw] = resized
        return canvas

    def process_interior(
        self,
        bgr_img: np.ndarray,
        depth_map: np.ndarray,
        studio_bg: np.ndarray,
    ) -> np.ndarray:
        if bgr_img is None or bgr_img.size == 0:
            raise ValueError("bgr_img is empty")
        h, w = bgr_img.shape[:2]
        depth = self._safe_depth(depth_map, (h, w))

        win_mask = self.extract_window_panes(bgr_img, depth)
        coverage = float(np.mean(win_mask > 100)) * 100.0
        print(f"[Interior] Pixels scheduled for studio replacement: {coverage:.2f}%")

        cabin_lit = self._harmonize_cabin_lighting(bgr_img, win_mask).astype(np.float32)
        glass_bg = self._synthesize_studio_window_backdrop(h, w, studio_bg).astype(np.float32)
        alpha = (win_mask.astype(np.float32) / 255.0)[..., None]

        composited = glass_bg * alpha + cabin_lit * (1.0 - alpha)
        result = np.clip(composited, 0, 255).astype(np.uint8)

        cv2.imwrite("debug_interior_window_mask.png", win_mask)
        cv2.imwrite("debug_interior_glass_background.png", glass_bg.astype(np.uint8))
        return self._compose_on_studio_canvas(result, studio_bg)