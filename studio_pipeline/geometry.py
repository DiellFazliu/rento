import cv2
import torch
import numpy as np
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForDepthEstimation
from .config import DEVICE, DTYPE, DEPTH_MODEL_ID


class GeometryAligner:
    def __init__(self):
        self.processor = None
        self.model = None
        self.last_rotation_deg = 0.0

    def _ensure_depth_model(self):
        if self.model is None:
            print(f"[Stage 3] Loading {DEPTH_MODEL_ID} on {DEVICE}...")
            self.processor = AutoImageProcessor.from_pretrained(DEPTH_MODEL_ID)
            self.model = AutoModelForDepthEstimation.from_pretrained(
                DEPTH_MODEL_ID
            ).to(DEVICE, dtype=DTYPE).eval()

    @torch.inference_mode()
    def estimate_depth(self, bgr_img: np.ndarray) -> np.ndarray:
        h, w = bgr_img.shape[:2]
        scale = 518.0 / max(h, w)
        small_bgr = cv2.resize(
            bgr_img, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA
        )
        rgb_pil = Image.fromarray(cv2.cvtColor(small_bgr, cv2.COLOR_BGR2RGB))

        inputs = self.processor(images=rgb_pil, return_tensors="pt").to(DEVICE, dtype=DTYPE)
        depth = self.model(**inputs).predicted_depth
        depth = torch.nn.functional.interpolate(
            depth.unsqueeze(1), size=(h, w), mode="bicubic", align_corners=False
        ).squeeze().cpu().float().numpy()
        d_min, d_max = depth.min(), depth.max()
        return (depth - d_min) / max(d_max - d_min, 1e-6)

    @staticmethod
    def _rotate_all(bgr_img, alpha, win_mask, depth_map, angle_deg: float):
        if abs(angle_deg) < 0.25:
            return bgr_img, alpha, win_mask, depth_map
        h, w = bgr_img.shape[:2]
        center = (w * 0.5, h * 0.5)
        M = cv2.getRotationMatrix2D(center, angle_deg, 1.0)
        bgr_rot = cv2.warpAffine(
            bgr_img, M, (w, h), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE
        )
        alpha_rot = cv2.warpAffine(alpha, M, (w, h), flags=cv2.INTER_LINEAR, borderValue=0)
        win_rot = cv2.warpAffine(win_mask, M, (w, h), flags=cv2.INTER_LINEAR, borderValue=0)
        depth_rot = cv2.warpAffine(depth_map, M, (w, h), flags=cv2.INTER_LINEAR, borderValue=0)
        return bgr_rot, alpha_rot, win_rot, depth_rot

    @staticmethod
    def _find_tire_contact_points(alpha: np.ndarray):
        ys, xs = np.where(alpha > 140)
        if len(xs) < 100:
            return None

        x1, x2 = int(xs.min()), int(xs.max())
        car_w = max(1, x2 - x1)

        bottom_profile = np.full(car_w + 1, -1.0, dtype=np.float32)
        for x, y in zip(xs, ys):
            idx = x - x1
            if y > bottom_profile[idx]:
                bottom_profile[idx] = float(y)

        valid = bottom_profile > 0
        if np.sum(valid) < 20:
            return None
        indices = np.arange(car_w + 1)
        bottom_profile = np.interp(indices, indices[valid], bottom_profile[valid])
        bottom_smooth = cv2.GaussianBlur(bottom_profile.reshape(1, -1), (1, 15), 0).flatten()

        l_start, l_end = int(car_w * 0.16), int(car_w * 0.46)
        r_start, r_end = int(car_w * 0.54), int(car_w * 0.88)

        if l_end <= l_start or r_end <= r_start:
            return None

        l_idx = l_start + int(np.argmax(bottom_smooth[l_start:l_end]))
        r_idx = r_start + int(np.argmax(bottom_smooth[r_start:r_end]))

        pt_left = (float(x1 + l_idx), float(bottom_smooth[l_idx]))
        pt_right = (float(x1 + r_idx), float(bottom_smooth[r_idx]))
        return pt_left, pt_right

    def normalize_orientation_and_tilt(
        self,
        bgr_img: np.ndarray,
        alpha: np.ndarray,
        win_mask: np.ndarray,
        depth_map: np.ndarray,
        force_face_left: bool = True,
    ):
        """
        1. Classifies camera angle (front_rear, side_profile, three_quarter).
        2. Flips right-facing side & 3/4 cars horizontally so all catalog cars face left.
        3. Levels camera roll on narrower front/rear & steep 3/4 rear/front shots
           (aspect < 1.65, such as the Renault Megane), while keeping wide 3/4 & side
           shots (aspect >= 1.65, such as the Mercedes) in their natural level stance.
        """
        self.last_rotation_deg = 0.0
        ys, xs = np.where(alpha > 128)
        if len(xs) < 100:
            return bgr_img, alpha, win_mask, depth_map, "unknown"

        x1, y1, x2, y2 = xs.min(), ys.min(), xs.max(), ys.max()
        car_w = max(1, x2 - x1)
        car_h = max(1, y2 - y1)
        aspect = car_w / float(car_h)

        if aspect < 1.65:
            view_type = "front_rear"
        elif aspect > 2.25:
            view_type = "side_profile"
        else:
            view_type = "three_quarter"

        # --- STEP 1: AUTO-FLIP RIGHT-FACING CARS TO FACE LEFT ---
        should_flip = False
        if force_face_left and view_type in ("side_profile", "three_quarter"):
            left_quarter = (xs >= x1) & (xs < x1 + car_w * 0.28)
            right_quarter = (xs > x2 - car_w * 0.28) & (xs <= x2)

            if np.any(left_quarter) and np.any(right_quarter):
                top_y_left = float(np.percentile(ys[left_quarter], 10))
                top_y_right = float(np.percentile(ys[right_quarter], 10))
                d_left = float(np.median(depth_map[ys[left_quarter], xs[left_quarter]]))
                d_right = float(np.median(depth_map[ys[right_quarter], xs[right_quarter]]))

                if view_type == "side_profile":
                    if top_y_right > top_y_left + car_h * 0.07:
                        should_flip = True
                else:
                    if (top_y_right > top_y_left + car_h * 0.06) and (d_right >= d_left - 0.03):
                        should_flip = True

        if should_flip:
            bgr_img = cv2.flip(bgr_img, 1)
            alpha = cv2.flip(alpha, 1)
            win_mask = cv2.flip(win_mask, 1)
            depth_map = cv2.flip(depth_map, 1)

        # --- STEP 2: LEVEL CAMERA ROLL ONLY ON FRONT/REAR-DOMINANT SHOTS ---
        # Wide 3/4 shots (aspect >= 1.65) keep their natural perspective without upward tilt.
        if view_type == "front_rear":
            contacts = self._find_tire_contact_points(alpha)
            if contacts is not None:
                (lx, ly), (rx, ry) = contacts
                dx = max(rx - lx, 1.0)
                slope_deg = float(np.degrees(np.arctan2(ry - ly, dx)))
                if abs(slope_deg) > 1.2:
                    correction_deg = float(np.clip(slope_deg, -6.5, 6.5))
                    bgr_img, alpha, win_mask, depth_map = self._rotate_all(
                        bgr_img, alpha, win_mask, depth_map, correction_deg
                    )
                    self.last_rotation_deg = correction_deg

        return bgr_img, alpha, win_mask, depth_map, view_type