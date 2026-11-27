import cv2
import numpy as np
from .config import CANVAS_W, CANVAS_H


def composite_reflection_and_shadows(
    bg: np.ndarray,
    car_img: np.ndarray,
    car_alpha: np.ndarray,
    sx: int,
    sy: int,
    glossy_floor: bool = True,
) -> np.ndarray:
    car_h, car_w = car_img.shape[:2]
    binary = (car_alpha > 140).astype(np.uint8)

    valid_cols = []
    bottom_ys = []
    for col in range(car_w):
        ys = np.where(binary[:, col] > 0)[0]
        if len(ys) > 0:
            valid_cols.append(col)
            bottom_ys.append(int(ys.max()))

    if len(valid_cols) < 15:
        return bg

    bottom_ys_arr = np.array(bottom_ys, dtype=np.float32)
    bottom_ys_smooth = cv2.GaussianBlur(bottom_ys_arr.reshape(1, -1), (1, 9), 0).flatten()

    # 1. GLOSSY SHOWROOM FLOOR REFLECTION (mirrors tires, wheels & lower bumper)
    if glossy_floor:
        refl_depth = int(car_h * 0.28)
        refl_layer = np.zeros((CANVAS_H, CANVAS_W, 3), dtype=np.float32)
        refl_weight = np.zeros((CANVAS_H, CANVAS_W), dtype=np.float32)

        for col, by in zip(valid_cols, bottom_ys_smooth):
            gx = sx + col
            by_int = int(round(by))
            if not (0 <= gx < CANVAS_W):
                continue
            max_d = min(refl_depth, by_int, CANVAS_H - (sy + by_int) - 1)
            if max_d <= 2:
                continue

            src_strip = car_img[by_int - max_d : by_int, col][::-1].astype(np.float32)
            src_alpha = (car_alpha[by_int - max_d : by_int, col][::-1].astype(np.float32)) / 255.0

            # Smooth exponential-style fade from 26% right under the tires down to 0%
            falloff = (np.linspace(1.0, 0.0, max_d, dtype=np.float32) ** 2.3) * 0.26 * src_alpha
            dst_y1 = sy + by_int
            dst_y2 = dst_y1 + max_d
            refl_layer[dst_y1:dst_y2, gx] = src_strip
            refl_weight[dst_y1:dst_y2, gx] = falloff

        # Light vertical gloss blur so wheel spokes & bumper lines remain recognizable
        refl_layer = cv2.GaussianBlur(refl_layer, (0, 0), sigmaX=2.2, sigmaY=4.2)
        refl_weight = cv2.GaussianBlur(refl_weight, (0, 0), sigmaX=2.2, sigmaY=4.2)[..., None]
        bg = (bg.astype(np.float32) * (1.0 - refl_weight) + refl_layer * refl_weight).clip(0, 255).astype(np.uint8)

    # 2. TIGHT UNDER-CHASSIS FOOTPRINT & CRISP CONTACT SHADOWS
    bottom_pts = []
    top_chassis_pts = []
    chassis_thickness = max(14, int(car_h * 0.085))
    span = max(valid_cols[-1] - valid_cols[0], 1)

    for col, by in zip(valid_cols, bottom_ys_smooth):
        gx = sx + col
        gy = sy + int(round(by))
        bottom_pts.append([gx, gy + 2])
        t = min(1.0, max(0.0, (col - valid_cols[0]) / float(span)))
        edge_taper = max(0.0, float(np.sin(np.pi * t)))
        local_thick = int(round(chassis_thickness * (0.32 + 0.68 * (edge_taper ** 0.5))))
        top_chassis_pts.append([gx, gy - local_thick])

    footprint_poly = np.array(bottom_pts + top_chassis_pts[::-1], dtype=np.int32)

    # Layer A: Razor-tight pitch-black tire & bumper contact umbra
    umbra_mask = np.zeros((CANVAS_H, CANVAS_W), dtype=np.float32)
    for col, by in zip(valid_cols, bottom_ys_smooth):
        gx = sx + col
        gy = sy + int(round(by))
        if 0 <= gx < CANVAS_W:
            umbra_mask[max(0, gy - 2) : min(CANVAS_H, gy + 4), gx] = 1.0

    umbra_blur = cv2.GaussianBlur(umbra_mask, (0, 0), sigmaX=9.0, sigmaY=2.4)
    umbra_alpha = np.clip(umbra_blur * 0.94, 0.0, 0.96)

    # Layer B: Dense under-chassis shadow directly beneath the vehicle floorpan
    chassis_mask = np.zeros((CANVAS_H, CANVAS_W), dtype=np.uint8)
    cv2.fillPoly(chassis_mask, [footprint_poly], 255)
    chassis_blur = cv2.GaussianBlur(chassis_mask.astype(np.float32) / 255.0, (0, 0), sigmaX=18.0, sigmaY=7.0)
    chassis_blur = cv2.warpAffine(chassis_blur, np.float32([[1, 0, 0], [0, 1, 4]]), (CANVAS_W, CANVAS_H))
    chassis_alpha = np.clip(chassis_blur * 0.84, 0.0, 0.86)

    # Layer C: Compact soft penumbra (keeps white floor bright & clean around the car)
    ambient_blur = cv2.GaussianBlur(chassis_mask.astype(np.float32) / 255.0, (0, 0), sigmaX=38.0, sigmaY=12.0)
    ambient_blur = cv2.warpAffine(ambient_blur, np.float32([[1, 0, 0], [0, 1, 7]]), (CANVAS_W, CANVAS_H))
    ambient_alpha = np.clip(ambient_blur * 0.34, 0.0, 0.36)

    combined_shadow = 1.0 - (1.0 - umbra_alpha) * (1.0 - chassis_alpha) * (1.0 - ambient_alpha)
    combined_shadow = np.clip(combined_shadow, 0.0, 0.95)[..., None]

    bg = (bg.astype(np.float32) * (1.0 - combined_shadow)).clip(0, 255).astype(np.uint8)

    # 3. CRISP ALPHA COMPOSITE OF THE VEHICLE
    alpha_norm = car_alpha.astype(np.float32) / 255.0
    alpha_clean = np.clip((alpha_norm - 0.22) / 0.73, 0.0, 1.0)[..., None]

    roi = bg[sy : sy + car_h, sx : sx + car_w].astype(np.float32)
    blended = car_img.astype(np.float32) * alpha_clean + roi * (1.0 - alpha_clean)
    bg[sy : sy + car_h, sx : sx + car_w] = np.clip(blended, 0, 255).astype(np.uint8)
    return bg