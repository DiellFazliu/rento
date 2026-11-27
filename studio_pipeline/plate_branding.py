import cv2
import numpy as np
from pathlib import Path


class PlateBrander:
    def __init__(self, logo_path: Path):
        self.plate_img = self._load_or_create_plate(logo_path)

    def _load_or_create_plate(self, logo_path: Path) -> np.ndarray:
        if logo_path.exists():
            img = cv2.imread(str(logo_path), cv2.IMREAD_COLOR)
            if img is not None:
                return img

        # Generate a crisp EU-style Rento dealer plate (520x110)
        plate = np.full((110, 520, 3), 245, dtype=np.uint8)
        # Dark charcoal border
        cv2.rectangle(plate, (2, 2), (517, 107), (30, 30, 30), 4)
        # Left EU/RKS blue strip
        cv2.rectangle(plate, (4, 4), (48, 105), (175, 75, 25), -1)
        cv2.putText(plate, "RKS", (10, 88), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 2, cv2.LINE_AA)
        # Rento brand text
        cv2.putText(plate, "RENTO", (145, 75), cv2.FONT_HERSHEY_DUPLEX, 1.9, (25, 25, 25), 4, cv2.LINE_AA)
        cv2.imwrite(str(logo_path), plate)
        return plate

    def brand_plate(self, bgr_img: np.ndarray, alpha: np.ndarray) -> np.ndarray:
        """
        Finds the license plate rectangle on the front/rear bumper and warps
        the Rento dealer plate cleanly into place.
        """
        ys, xs = np.where(alpha > 128)
        if len(xs) < 100:
            return bgr_img

        x1, y1, x2, y2 = xs.min(), ys.min(), xs.max(), ys.max()
        car_w, car_h = x2 - x1, y2 - y1

        # Search lower-middle bumper region (45% to 88% height, 20% to 80% width)
        rx1, ry1 = int(x1 + car_w * 0.20), int(y1 + car_h * 0.45)
        rx2, ry2 = int(x1 + car_w * 0.80), int(y1 + car_h * 0.88)
        roi = bgr_img[ry1:ry2, rx1:rx2]
        if roi.size == 0:
            return bgr_img

        gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
        grad_x = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
        grad_x = cv2.convertScaleAbs(grad_x)
        _, thresh = cv2.threshold(grad_x, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (21, 5))
        closed = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel)
        contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        best_quad = None
        best_area = 0
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if area < (car_w * car_h) * 0.004 or area > (car_w * car_h) * 0.045:
                continue
            rect = cv2.minAreaRect(cnt)
            (rw, rh) = rect[1]
            if rw == 0 or rh == 0:
                continue
            aspect = max(rw, rh) / min(rw, rh)
            if 2.6 <= aspect <= 5.8 and area > best_area:
                best_area = area
                box = cv2.boxPoints(rect)
                box[:, 0] += rx1
                box[:, 1] += ry1
                best_quad = self._order_points(box.astype(np.float32))

        if best_quad is None:
            return bgr_img

        ph, pw = self.plate_img.shape[:2]
        src_pts = np.array([[0, 0], [pw - 1, 0], [pw - 1, ph - 1], [0, ph - 1]], dtype=np.float32)
        M = cv2.getPerspectiveTransform(src_pts, best_quad)
        warped = cv2.warpPerspective(self.plate_img, M, (bgr_img.shape[1], bgr_img.shape[0]), flags=cv2.INTER_LINEAR)

        mask = np.zeros(bgr_img.shape[:2], dtype=np.uint8)
        cv2.fillConvexPoly(mask, best_quad.astype(np.int32), 255)
        mask = cv2.GaussianBlur(mask, (0, 0), 1.2)
        m_alpha = (mask.astype(np.float32) / 255.0)[..., None]

        out = warped.astype(np.float32) * m_alpha + bgr_img.astype(np.float32) * (1.0 - m_alpha)
        return np.clip(out, 0, 255).astype(np.uint8)

    @staticmethod
    def _order_points(pts: np.ndarray) -> np.ndarray:
        rect = np.zeros((4, 2), dtype=np.float32)
        s = pts.sum(axis=1)
        rect[0] = pts[np.argmin(s)]
        rect[2] = pts[np.argmax(s)]
        diff = np.diff(pts, axis=1)
        rect[1] = pts[np.argmin(diff)]
        rect[3] = pts[np.argmax(diff)]
        return rect