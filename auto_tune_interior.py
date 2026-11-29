import json
import time
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

from studio_pipeline.config import INPUT_DIR
from studio_pipeline.segmentation import CarSegmenter
from studio_pipeline.geometry import GeometryAligner
from studio_pipeline.interior_studio import InteriorStudioProcessor
from studio_pipeline.background import render_cyclorama_background

BASE_DIR = Path(__file__).resolve().parent
PARAMS_PATH = BASE_DIR / "studio_pipeline" / "best_interior_params.json"
DEBUG_DIR = BASE_DIR / "tuning_runs"


class SelfTuningInteriorOptimizer:
    def __init__(self, processor: InteriorStudioProcessor):
        self.proc = processor

    def extract_base_features(self, bgr_img: np.ndarray, depth_map: np.ndarray) -> dict:
        h, w = bgr_img.shape[:2]
        depth = self.proc._safe_depth(depth_map, (h, w))
        lab = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2LAB)
        gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY)
        rgb_pil = Image.fromarray(cv2.cvtColor(bgr_img, cv2.COLOR_BGR2RGB))

        left_px, right_px = self.proc._find_pillar_x_positions(depth)
        center_strip = gray[:, int(w * 0.25):int(w * 0.75)]
        bright_rows = np.where(np.mean(center_strip > 165, axis=1) > 0.30)[0]
        win_top = int(np.clip(int(bright_rows.min()) if len(bright_rows) else int(h * 0.24), int(h * 0.16), int(h * 0.38)))
        win_bot = int(h * 0.50)
        span = max(1, win_bot - win_top)

        y_sky = int(win_top + span * 0.24)
        ws_pos = [
            [int(left_px + (right_px - left_px) * 0.24), y_sky],
            [int(left_px + (right_px - left_px) * 0.76), y_sky],
        ]
        ws_neg = [
            [int(w * 0.50), max(0, win_top - 12)],
            [int(w * 0.49), int(win_top + span * 0.36)],
            [left_px, int(win_top + span * 0.45)],
            [right_px, int(win_top + span * 0.45)],
            [int(w * 0.50), int(h * 0.53)],
        ]
        ws_raw = self.proc._run_sam2_point_pass(rgb_pil, ws_pos, ws_neg, tag="cache-ws", min_area_ratio=0.02, max_area_ratio=0.45)

        slant = int(w * 0.05)
        left_top_x = max(0, left_px - slant)
        right_top_x = min(w - 1, right_px + slant)

        left_x_mid = max(4, int(left_top_x * 0.45))
        left_raw = self.proc._run_sam2_point_pass(
            rgb_pil,
            [[left_x_mid, int(win_top + span * 0.36)]],
            [[left_px, int(win_top + span * 0.42)], [left_x_mid, int(h * 0.53)]],
            tag="cache-left",
            min_area_ratio=0.002,
            max_area_ratio=0.15,
        )

        right_x_mid = min(w - 5, int(right_top_x + (w - right_top_x) * 0.55))
        right_raw = self.proc._run_sam2_point_pass(
            rgb_pil,
            [[right_x_mid, int(win_top + span * 0.36)]],
            [[right_px, int(win_top + span * 0.42)], [right_x_mid, int(h * 0.53)]],
            tag="cache-right",
            min_area_ratio=0.002,
            max_area_ratio=0.15,
        )

        gx = cv2.Sobel(gray.astype(np.float32) / 255.0, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(gray.astype(np.float32) / 255.0, cv2.CV_32F, 0, 1, ksize=3)
        edge_mag = np.hypot(gx, gy)

        return {
            "bgr": bgr_img,
            "lab": lab,
            "gray": gray,
            "depth": depth,
            "edge_mag": edge_mag,
            "left_px": left_px,
            "right_px": right_px,
            "win_top": win_top,
            "ws_raw": ws_raw,
            "left_raw": left_raw,
            "right_raw": right_raw,
        }

    def synthesize_candidate_mask(self, feat: dict, params: dict) -> tuple[np.ndarray, np.ndarray]:
        bgr = feat["bgr"]
        lab = feat["lab"]
        depth = feat["depth"]
        h, w = bgr.shape[:2]
        l_chan, a_chan, b_chan = lab[:, :, 0], lab[:, :, 1], lab[:, :, 2]

        left_px = feat["left_px"] + int(params["left_px_shift"])
        right_px = feat["right_px"] + int(params["right_px_shift"])
        win_top = feat["win_top"]

        dash_ref = depth[int(h * 0.54):int(h * 0.61), int(w * 0.25):int(w * 0.75)]
        dash_d_thresh = float(np.percentile(dash_ref, 25))
        y_search_top = int(h * params["cowl_min_ratio"])
        y_search_bot = int(h * params["cowl_max_ratio"])
        raw_y = np.full(w, int(h * params["cowl_default_ratio"]), dtype=np.float32)

        for x in range(w):
            col_l = l_chan[y_search_top:y_search_bot, x]
            col_d = depth[y_search_top:y_search_bot, x]
            hits = np.where((col_l < params["cowl_luma_max"]) & (col_d >= dash_d_thresh - 0.04))[0]
            if len(hits) >= 3:
                raw_y[x] = float(y_search_top + hits[0])

        k_med = max(3, int(w * 0.06) | 1)
        cowl_y = cv2.medianBlur(raw_y.astype(np.uint8).reshape(1, -1), k_med).astype(np.float32).ravel()
        cowl_y = cv2.GaussianBlur(cowl_y.reshape(1, -1), (max(5, int(w * 0.09) | 1), 1), 0).ravel()
        cowl_y = np.clip(cowl_y, y_search_top, y_search_bot).astype(np.int32)
        win_bot = int(np.median(cowl_y))
        span = max(1, win_bot - win_top)

        hard_barrier = np.zeros((h, w), dtype=np.uint8)
        hard_barrier[:win_top, :] = 255
        for x in range(w):
            hard_barrier[cowl_y[x]:, x] = 255

        half_w = max(4, int(w * params["pillar_half_w_ratio"]))
        slant = int(w * params["pillar_slant_ratio"])
        l_top, l_bot = max(0, left_px - slant), min(w - 1, left_px + slant)
        r_top, r_bot = min(w - 1, right_px + slant), max(0, right_px - slant)

        left_poly = np.array([[max(0, l_top - half_w), win_top - 4], [min(w - 1, l_top + half_w), win_top - 4],
                              [min(w - 1, l_bot + half_w), win_bot + 8], [max(0, l_bot - half_w), win_bot + 8]], np.int32)
        right_poly = np.array([[max(0, r_top - half_w), win_top - 4], [min(w - 1, r_top + half_w), win_top - 4],
                               [min(w - 1, r_bot + half_w), win_bot + 8], [max(0, r_bot - half_w), win_bot + 8]], np.int32)
        cv2.fillPoly(hard_barrier, [left_poly, right_poly], 255)

        for x in range(0, l_top):
            door_top = int(win_top + (1.0 - x / max(1.0, float(l_top))) * span * 0.22)
            hard_barrier[:door_top, x] = 255
        for x in range(r_top, w):
            door_top = int(win_top + ((x - r_top) / max(1.0, float(w - 1 - r_top))) * span * 0.22)
            hard_barrier[:door_top, x] = 255

        mirror_zone = np.zeros((h, w), dtype=bool)
        mirror_zone[int(h * 0.43):int(h * 0.54), :max(1, left_px - 3)] = True
        mirror_zone[int(h * 0.43):int(h * 0.54), min(w - 1, right_px + 3):] = True
        chroma = np.hypot(a_chan.astype(np.float32) - 128.0, b_chan.astype(np.float32) - 128.0)
        colored_mirror = (chroma > params["mirror_chroma_thresh"]) & mirror_zone
        hard_barrier[cv2.dilate(colored_mirror.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0] = 255

        mx1, mx2 = int(w * 0.42), int(w * 0.57)
        my1, my2 = win_top, int(win_top + span * 0.46)
        mir_cand = cv2.morphologyEx((l_chan[my1:my2, mx1:mx2] < 155).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        hard_barrier[my1:my2, mx1:mx2][mir_cand > 0] = 255

        combined = cv2.bitwise_or(feat["ws_raw"], cv2.bitwise_or(feat["left_raw"], feat["right_raw"]))
        combined[hard_barrier > 0] = 0

        filled = combined.copy()
        for x in range(w):
            ys = np.where(filled[win_top:win_bot, x] > 128)[0]
            if len(ys) > 0:
                start_y = win_top + int(ys.min())
                for y in range(start_y, cowl_y[x]):
                    if hard_barrier[y, x] > 0:
                        if y > win_top + int(span * 0.78):
                            break
                        continue
                    filled[y, x] = 255

        contours, _ = cv2.findContours(filled, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        pane_mask = np.zeros_like(filled)
        for c in contours:
            if cv2.contourArea(c) >= h * w * 0.0008:
                cv2.drawContours(pane_mask, [c], -1, 255, thickness=cv2.FILLED)
        pane_mask[hard_barrier > 0] = 0
        return pane_mask, hard_barrier

    def score_candidate(self, feat: dict, pane_mask: np.ndarray) -> tuple[float, dict]:
        h, w = pane_mask.shape
        lab = feat["lab"]
        depth = feat["depth"]
        edge_mag = feat["edge_mag"]
        l_chan, a_chan, b_chan = lab[:, :, 0], lab[:, :, 1], lab[:, :, 2]

        glass = pane_mask > 127
        cov = float(np.mean(glass))
        if cov < 0.03 or cov > 0.38:
            return -500.0 - abs(cov - 0.18) * 1000.0, {"cov": round(cov * 100, 1), "reason": "cov_penalty"}

        left_cov = float(np.mean(glass[int(h * 0.28):int(h * 0.49), :max(1, feat["left_px"] - 6)]))
        ws_cov = float(np.mean(glass[int(h * 0.24):int(h * 0.49), feat["left_px"] + 8:feat["right_px"] - 8]))
        right_cov = float(np.mean(glass[int(h * 0.28):int(h * 0.49), min(w - 1, feat["right_px"] + 6):]))
        pane_presence = min(left_cov / 0.18, 1.0) + min(ws_cov / 0.65, 1.0) + min(right_cov / 0.18, 1.0)

        dark_trim_leak = float(np.mean((l_chan < 52) & glass))
        close_cabin_leak = float(np.mean((depth > np.percentile(depth, 68)) & glass))

        border = cv2.dilate(pane_mask, np.ones((3, 3), np.uint8)) - cv2.erode(pane_mask, np.ones((3, 3), np.uint8))
        edge_alignment = float(np.mean(edge_mag[border > 0])) if np.any(border > 0) else 0.0

        upper_zone = np.zeros_like(glass)
        upper_zone[feat["win_top"]:int(h * 0.48), :] = True
        unreplaced = upper_zone & (~glass)
        chroma = np.hypot(a_chan.astype(np.float32) - 128.0, b_chan.astype(np.float32) - 128.0)
        sky_or_car_leftover = float(np.mean((chroma > 14.0) & unreplaced))

        score = (
            pane_presence * 35.0
            + edge_alignment * 18.0
            - dark_trim_leak * 220.0
            - close_cabin_leak * 140.0
            - sky_or_car_leftover * 120.0
        )
        return score, {
            "score": round(score, 2),
            "cov": round(cov * 100, 1),
            "L/WS/R": f"{left_cov:.0%}/{ws_cov:.0%}/{right_cov:.0%}",
            "trim_leak": round(dark_trim_leak * 100, 2),
            "edge": round(edge_alignment, 3),
        }

    def save_snapshot(self, bgr_img: np.ndarray, mask: np.ndarray, barrier: np.ndarray, studio_bg: np.ndarray, filename: str):
        alpha_u8 = self.proc._guided_alpha_matte(bgr_img, mask, barrier)
        cabin_lit = self.proc._harmonize_cabin_lighting(bgr_img, alpha_u8).astype(np.float32)
        glass_bg = self.proc._synthesize_studio_window_backdrop(bgr_img.shape[0], bgr_img.shape[1], studio_bg).astype(np.float32)
        alpha_f = (alpha_u8.astype(np.float32) / 255.0)[..., None]
        final_crop = np.clip(glass_bg * alpha_f + cabin_lit * (1.0 - alpha_f), 0, 255).astype(np.uint8)
        canvas = self.proc._compose_on_studio_canvas(final_crop, studio_bg)
        Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB)).save(DEBUG_DIR / filename, format="WEBP", quality=94)

    def run_self_learning_loop(self, bgr_img: np.ndarray, depth_map: np.ndarray, studio_bg: np.ndarray, generations: int = 80):
        DEBUG_DIR.mkdir(parents=True, exist_ok=True)
        print("[Self-Trainer] Extracting cached SAM2 + Depth features...")
        feat = self.extract_base_features(bgr_img, depth_map)

        rng = np.random.default_rng(int(time.time()))
        best_params = {
            "left_px_shift": 0,
            "right_px_shift": 0,
            "cowl_min_ratio": 0.482,
            "cowl_max_ratio": 0.555,
            "cowl_default_ratio": 0.492,
            "cowl_luma_max": 68,
            "pillar_half_w_ratio": 0.020,
            "pillar_slant_ratio": 0.050,
            "mirror_chroma_thresh": 20.0,
        }

        best_mask, best_barrier = self.synthesize_candidate_mask(feat, best_params)
        best_score, best_metrics = self.score_candidate(feat, best_mask)
        print(f"  [Gen 00/{generations}] Start -> {best_metrics}")
        self.save_snapshot(bgr_img, best_mask, best_barrier, studio_bg, "gen_00_start.webp")

        for gen in range(1, generations + 1):
            cand = dict(best_params)
            # Wide exploration if score is negative, fine hill-climbing once positive
            explore = 2.5 if best_score < 0 else max(0.35, 1.0 - gen / float(generations))
            cand["left_px_shift"] = int(np.clip(cand["left_px_shift"] + rng.integers(-5, 6) * explore, -22, 22))
            cand["right_px_shift"] = int(np.clip(cand["right_px_shift"] + rng.integers(-5, 6) * explore, -22, 22))
            cand["cowl_default_ratio"] = float(np.clip(cand["cowl_default_ratio"] + rng.normal(0, 0.008 * explore), 0.475, 0.520))
            cand["cowl_luma_max"] = int(np.clip(cand["cowl_luma_max"] + rng.integers(-10, 11) * explore, 45, 90))
            cand["pillar_half_w_ratio"] = float(np.clip(cand["pillar_half_w_ratio"] + rng.normal(0, 0.004 * explore), 0.010, 0.032))
            cand["pillar_slant_ratio"] = float(np.clip(cand["pillar_slant_ratio"] + rng.normal(0, 0.006 * explore), 0.030, 0.072))
            cand["mirror_chroma_thresh"] = float(np.clip(cand["mirror_chroma_thresh"] + rng.normal(0, 4.0 * explore), 10.0, 35.0))

            mask, barrier = self.synthesize_candidate_mask(feat, cand)
            score, metrics = self.score_candidate(feat, mask)
            if score > best_score:
                best_score = score
                best_params = cand
                best_mask = mask
                best_barrier = barrier
                best_metrics = metrics
                print(f"  [Gen {gen:02d}/{generations}] NEW BEST -> {best_metrics}")
                self.save_snapshot(bgr_img, best_mask, best_barrier, studio_bg, "tuned_preview.webp")
            elif gen % 20 == 0:
                print(f"  [Gen {gen:02d}/{generations}] Testing... (current best score: {best_score:.2f})")

        PARAMS_PATH.write_text(json.dumps(best_params, indent=2), encoding="utf-8")
        self.save_snapshot(bgr_img, best_mask, best_barrier, studio_bg, "tuned_preview.webp")

        overlay = bgr_img.copy()
        overlay[best_mask > 0] = (overlay[best_mask > 0] * 0.45 + np.array([0, 220, 0]) * 0.55).astype(np.uint8)
        cv2.imwrite(str(DEBUG_DIR / "tuned_debug_overlay.png"), overlay)
        print(f"\n[Self-Trainer] Finished 80 generations! Best metrics: {best_metrics}")
        print(f"[Self-Trainer] Saved learned config -> {PARAMS_PATH}")
        print(f"[Self-Trainer] Compare {DEBUG_DIR / 'gen_00_start.webp'} vs {DEBUG_DIR / 'tuned_preview.webp'}")


if __name__ == "__main__":
    t0 = time.time()
    images = sorted(f for f in INPUT_DIR.iterdir() if f.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"})
    if not images:
        raise SystemExit(f"No images in {INPUT_DIR}")

    bgr = cv2.imread(str(images[0]), cv2.IMREAD_COLOR)
    segmenter = CarSegmenter()
    aligner = GeometryAligner()
    processor = InteriorStudioProcessor(segmenter)
    studio_bg, _ = render_cyclorama_background(style="oem_white")

    depth = aligner.estimate_depth(bgr)
    optimizer = SelfTuningInteriorOptimizer(processor)
    optimizer.run_self_learning_loop(bgr, depth, studio_bg, generations=80)
    print(f"Total self-training time: {time.time() - t0:.2f}s")