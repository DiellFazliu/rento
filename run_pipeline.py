import cv2
import json
import time
import numpy as np
from studio_pipeline.config import (
    INPUT_DIR,
    OUT_DIR,
    JSON_PATH,
    PLATE_LOGO_PATH,
    CANVAS_W,
    CANVAS_H,
    FLOOR_LINE_RATIO,
)
from studio_pipeline.segmentation import CarSegmenter
from studio_pipeline.geometry import GeometryAligner
from studio_pipeline.relighting import StudioRelighter
from studio_pipeline.plate_branding import PlateBrander
from studio_pipeline.background import render_cyclorama_background
from studio_pipeline.shadows import composite_reflection_and_shadows

MOCK_CARS = [
    {"name": "BMW 320d Touring", "price": 85, "specs": "190 HP • Automatic • Diesel"},
    {"name": "Mercedes-Benz C220d", "price": 95, "specs": "194 HP • Automatic • Diesel"},
    {"name": "BMW 520d xDrive", "price": 110, "specs": "190 HP • Automatic • Diesel"},
    {"name": "BMW 118i M Sport", "price": 75, "specs": "140 HP • Automatic • Petrol"},
]


def clean_foreground_mask(alpha: np.ndarray, depth_map: np.ndarray) -> np.ndarray:
    """
    1. Keeps the primary vehicle component.
    2. Severs thin background protrusions (roof bumps, rear bars, antennas/poles) via
       scale-aware morphological opening without ever touching A-pillars or windshields.
    3. Trims semi-transparent sky/road fringe for crisp edges against white studio walls.
    """
    binary = (alpha > 155).astype(np.uint8)
    ys, xs = np.where(binary > 0)
    if len(xs) < 100:
        return alpha

    car_h = max(1, int(ys.max() - ys.min()))

    # 1. Keep largest connected component
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
    if num_labels > 1:
        largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        main_mask = (labels == largest).astype(np.uint8)
    else:
        main_mask = binary

    # 2. Scale-aware morphological opening (~2.5% of car height) severs thin background bars/bumps
    # while leaving thick A-pillars, mirrors, and bodywork 100% intact.
    k_open = max(13, int(round(car_h * 0.025)) | 1)
    core = cv2.morphologyEx(main_mask, cv2.MORPH_OPEN, np.ones((k_open, k_open), np.uint8), iterations=1)
    n_core, core_labels, core_stats, _ = cv2.connectedComponentsWithStats(core, connectivity=8)
    if n_core > 1:
        best_core = 1 + int(np.argmax(core_stats[1:, cv2.CC_STAT_AREA]))
        core_main = (core_labels == best_core).astype(np.uint8)
        # Re-expand slightly more than k_open to restore side mirrors & sharp corners
        k_dil = k_open + 4
        allowed_zone = cv2.dilate(core_main, np.ones((k_dil, k_dil), np.uint8), iterations=1)
        main_mask = main_mask & allowed_zone

    # 3. Crisp 2px edge trim to eliminate dark/colored background halos on white studio walls
    tight_clip = cv2.erode(main_mask, np.ones((5, 5), np.uint8), iterations=1).astype(np.float32)
    cleaned = (alpha.astype(np.float32) * tight_clip).astype(np.uint8)
    return cv2.GaussianBlur(cleaned, (0, 0), 0.6)

def crop_and_scale(car_img: np.ndarray, alpha: np.ndarray, view_type: str):
    ys, xs = np.where(alpha > 40)
    if len(xs) == 0:
        return None, None
    pad = 8
    x1, y1 = max(0, xs.min() - pad), max(0, ys.min() - pad)
    x2, y2 = min(car_img.shape[1], xs.max() + pad), min(car_img.shape[0], ys.max() + pad)

    crop_img = car_img[y1:y2, x1:x2]
    crop_alpha = alpha[y1:y2, x1:x2]
    ch, cw = crop_img.shape[:2]

    if view_type == "front_rear":
        target_w_ratio, target_h_ratio = 0.56, 0.62
    elif view_type == "side_profile":
        target_w_ratio, target_h_ratio = 0.76, 0.56
    else:  # three_quarter
        target_w_ratio, target_h_ratio = 0.72, 0.62

    raw_scale = min(
        (CANVAS_W * target_w_ratio) / max(cw, 1),
        (CANVAS_H * target_h_ratio) / max(ch, 1),
    )
    scale = min(raw_scale, 2.2)
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))

    interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LANCZOS4
    return (
        cv2.resize(crop_img, (nw, nh), interpolation=interp),
        cv2.resize(crop_alpha, (nw, nh), interpolation=cv2.INTER_LINEAR),
    )


def main():
    supported = {".jpg", ".jpeg", ".png", ".webp"}
    files = sorted(f for f in INPUT_DIR.iterdir() if f.is_file() and f.suffix.lower() in supported)
    if not files:
        print(f"No input photos found in {INPUT_DIR}")
        return

    segmenter = CarSegmenter()
    aligner = GeometryAligner()
    relighter = StudioRelighter()
    brander = PlateBrander(PLATE_LOGO_PATH)
    base_studio, is_glossy = render_cyclorama_background(style="oem_white")

    version = int(time.time())
    catalog = []

    for idx, img_path in enumerate(files):
        t0 = time.time()
        print(f"\n[{idx + 1}/{len(files)}] Processing {img_path.name}...")
        bgr = cv2.imread(str(img_path), cv2.IMREAD_COLOR)
        if bgr is None:
            continue

        # Stage 1 & 2: BiRefNet_lite + Foreground Cleanup + SAM 2 Windows
        alpha_raw = segmenter.get_car_alpha(bgr)
        depth_map = aligner.estimate_depth(bgr)
        alpha = clean_foreground_mask(alpha_raw, depth_map)
        win_mask = segmenter.get_window_mask(bgr, alpha)

        # Stage 3: Auto-Flip Left + Selective Horizon Leveling (only where needed)
        bgr_lvl, alpha_lvl, win_lvl, depth_lvl, view_type = aligner.normalize_orientation_and_tilt(
            bgr, alpha, win_mask, depth_map, force_face_left=True
        )

        # Stage 4: Clean Window Tinting & Showroom Exposure Balance
        bgr_lit = relighter.relight_vehicle(bgr_lvl, alpha_lvl, depth_lvl, win_lvl)

        # Stage 6: Optional Dealer License Plate Branding
        # bgr_lit = brander.brand_plate(bgr_lit, alpha_lvl)

        # Uniform Angle-Aware Zoom & Stage 5 Composite
        car_scaled, alpha_scaled = crop_and_scale(bgr_lit, alpha_lvl, view_type)
        if car_scaled is None:
            continue

        ch, cw = car_scaled.shape[:2]
        sx = (CANVAS_W - cw) // 2
        sy = max(0, int(CANVAS_H * FLOOR_LINE_RATIO) - ch)

        final_img = composite_reflection_and_shadows(
            base_studio.copy(),
            car_scaled,
            alpha_scaled,
            sx,
            sy,
            glossy_floor=is_glossy,
        )

        out_name = f"studio_car_{idx}_v{version}.jpg"
        out_path = OUT_DIR / out_name
        cv2.imwrite(str(out_path), final_img, [int(cv2.IMWRITE_JPEG_QUALITY), 98])

        details = MOCK_CARS[idx % len(MOCK_CARS)]
        catalog.append({
            "id": idx,
            "name": details["name"],
            "price": details["price"],
            "specs": details["specs"],
            "image": f"/cars/{out_name}",
        })
        print(f"   [{view_type}] Completed in {time.time() - t0:.2f}s -> {out_name}")

    with open(JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2, ensure_ascii=False)
    print(f"\nFinished! Generated {len(catalog)} studio renders.")


if __name__ == "__main__":
    main()