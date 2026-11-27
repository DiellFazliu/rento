import cv2
import numpy as np


class StudioRelighter:
    def apply_window_studio_tint(self, bgr_img: np.ndarray, win_mask: np.ndarray) -> np.ndarray:
        """
        Gently tones down harsh outdoor sky/tree reflections in glass on exterior shots
        while keeping the interior natural and crisp.
        """
        if win_mask is None or win_mask.max() == 0:
            return bgr_img

        img_f = bgr_img.astype(np.float32)
        w_alpha = (win_mask.astype(np.float32) / 255.0)[..., None]

        gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY).astype(np.float32)[..., None]
        desat = img_f * 0.65 + gray * 0.35

        out = img_f * (1.0 - w_alpha * 0.45) + desat * (w_alpha * 0.45)
        return np.clip(out, 0, 255).astype(np.uint8)

    def relight_vehicle(
        self,
        bgr_img: np.ndarray,
        alpha: np.ndarray,
        depth_map: np.ndarray,
        win_mask: np.ndarray,
    ) -> np.ndarray:
        img = self.apply_window_studio_tint(bgr_img, win_mask)

        lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
        fg = alpha > 128
        if np.any(fg):
            median_l = float(np.median(lab[:, :, 0][fg]))
            if median_l < 118.0:
                shift = np.clip((118.0 - median_l) * 0.30, 0.0, 14.0)
                lab[:, :, 0] = np.clip(lab[:, :, 0] + shift, 0, 255)

        lit = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
        norm = lit / 255.0
        curved = norm - 0.03 * np.sin(2.0 * np.pi * norm)
        return np.clip(curved * 255.0, 0, 255).astype(np.uint8)