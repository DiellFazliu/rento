"""ONNX license-plate detection and privacy-preserving blur."""

from __future__ import annotations

from dataclasses import dataclass
from threading import Lock
from typing import ClassVar, Protocol

import cv2
import numpy as np


class _BoundingBox(Protocol):
    x1: int
    y1: int
    x2: int
    y2: int


class _DetectionResult(Protocol):
    confidence: float
    bounding_box: _BoundingBox


class _PlateDetector(Protocol):
    def predict(self, images: np.ndarray) -> list[_DetectionResult]: ...


@dataclass(frozen=True)
class PlateDetection:
    box: np.ndarray
    confidence: float
    source: str = "detector"
    quad: np.ndarray | None = None


class PlateBrander:
    DETECTION_MODELS = (
        "yolo-v9-t-512-license-plate-end2end",
        "yolo-v9-t-384-license-plate-end2end",
    )
    PLATE_CONFIDENCE = 0.35
    MIN_DETECTOR_CONFIDENCE = 0.12
    DETECTOR_PADDING = 0.16
    NMS_IOU_THRESHOLD = 0.45
    FALLBACK_BOX_PADDING = 0.04
    FEATHER_FRACTION = 0.025
    PLATE_EDGE_INSET = 0.09
    HOLDER_HORIZONTAL_INSET = 0.05
    HOLDER_VERTICAL_INSET = 0.10

    _shared_detector: ClassVar[_PlateDetector | None] = None
    _shared_model: ClassVar[str | None] = None
    _detector_lock: ClassVar[Lock] = Lock()

    def __init__(self, detector: _PlateDetector | None = None):
        self.detector = detector if detector is not None else self._load_shared_detector()
        self.last_plate_boxes: list[np.ndarray] = []

    @classmethod
    def _load_shared_detector(cls) -> _PlateDetector:
        with cls._detector_lock:
            if cls._shared_detector is None:
                from open_image_models import create_detector

                errors: list[Exception] = []
                for model in cls.DETECTION_MODELS:
                    try:
                        detector = create_detector(
                            model,
                            conf_thresh=cls.MIN_DETECTOR_CONFIDENCE,
                        )
                    except (FileNotFoundError, OSError, RuntimeError, ValueError) as exc:
                        errors.append(exc)
                        continue
                    cls._shared_detector = detector
                    cls._shared_model = model
                    break
                else:
                    raise RuntimeError(
                        "Unable to initialize either supported ONNX plate detector"
                    ) from errors[-1]
            return cls._shared_detector

    @staticmethod
    def _vehicle_crop(alpha: np.ndarray) -> tuple[int, int, int, int] | None:
        ys, xs = np.where(alpha > 128)
        if len(xs) < 100:
            return None

        height, width = alpha.shape
        x1, x2 = int(xs.min()), int(xs.max()) + 1
        y1, y2 = int(ys.min()), int(ys.max()) + 1
        pad_x = max(2, int(round((x2 - x1) * 0.01)))
        pad_y = max(2, int(round((y2 - y1) * 0.01)))
        return (
            max(0, x1 - pad_x),
            max(0, y1 - pad_y),
            min(width, x2 + pad_x),
            min(height, y2 + pad_y),
        )

    def _detect_plate_candidates(
        self,
        bgr_img: np.ndarray,
        alpha: np.ndarray,
        view_type: str,
    ) -> list[PlateDetection]:
        vehicle_crop = self._vehicle_crop(alpha)
        if vehicle_crop is None:
            return []

        crop_x1, crop_y1, crop_x2, crop_y2 = vehicle_crop
        crop = bgr_img[crop_y1:crop_y2, crop_x1:crop_x2]
        car_x1, car_y1, car_x2, car_y2 = crop_x1, crop_y1, crop_x2, crop_y2
        car_width = max(1, car_x2 - car_x1)
        car_height = max(1, car_y2 - car_y1)
        valid = []

        for result in self.detector.predict(crop):
            confidence = float(result.confidence)
            if confidence < self.MIN_DETECTOR_CONFIDENCE:
                continue

            box = result.bounding_box
            x1 = crop_x1 + int(box.x1)
            y1 = crop_y1 + int(box.y1)
            x2 = crop_x1 + int(box.x2)
            y2 = crop_y1 + int(box.y2)
            x1, x2 = max(0, x1), min(bgr_img.shape[1], x2)
            y1, y2 = max(0, y1), min(bgr_img.shape[0], y2)
            if x2 <= x1 or y2 <= y1:
                continue

            box_width, box_height = x2 - x1, y2 - y1
            area_ratio = box_width * box_height / float(car_width * car_height)
            min_center_y = 0.36 if view_type == "front_rear" else 0.42
            if confidence < self.PLATE_CONFIDENCE:
                min_center_y = 0.56
            center_x = (x1 + x2) // 2
            center_y = (y1 + y2) // 2
            relative_x = (center_x - car_x1) / float(car_width)
            relative_y = (center_y - car_y1) / float(car_height)
            aspect = box_width / float(box_height)
            min_aspect = 1.25 if confidence >= self.PLATE_CONFIDENCE else 1.45
            min_area_ratio = 0.0005 if confidence < self.PLATE_CONFIDENCE else 0.0001
            if (
                area_ratio < min_area_ratio
                or area_ratio > 0.12
                or not min_aspect <= aspect <= 9.0
                or relative_x < 0.10
                or relative_x > 0.90
                or relative_y < min_center_y
                or relative_y > 0.99
                or alpha[center_y, center_x] <= 128
                or float(np.mean(alpha[y1:y2, x1:x2] > 128)) < 0.5
            ):
                continue
            valid.append(
                PlateDetection(
                    box=np.array([x1, y1, x2, y2], dtype=np.float32),
                    confidence=confidence,
                )
            )

        return self._non_max_suppression(valid)

    @classmethod
    def _non_max_suppression(
        cls,
        detections: list[PlateDetection],
    ) -> list[PlateDetection]:
        ordered = sorted(detections, key=lambda detection: detection.confidence, reverse=True)
        kept: list[PlateDetection] = []
        for detection in ordered:
            x1, y1, x2, y2 = detection.box
            area = max(0.0, float(x2 - x1)) * max(0.0, float(y2 - y1))
            suppress = False
            for prior in kept:
                px1, py1, px2, py2 = prior.box
                intersection_width = max(0.0, min(float(x2), float(px2)) - max(float(x1), float(px1)))
                intersection_height = max(0.0, min(float(y2), float(py2)) - max(float(y1), float(py1)))
                intersection = intersection_width * intersection_height
                prior_area = max(0.0, float(px2 - px1)) * max(0.0, float(py2 - py1))
                union = area + prior_area - intersection
                if union > 0.0 and intersection / union > cls.NMS_IOU_THRESHOLD:
                    suppress = True
                    break
            if not suppress:
                kept.append(detection)
        return kept

    @staticmethod
    def _ordered_quad(points: np.ndarray) -> np.ndarray:
        quad = np.asarray(points, dtype=np.float32).reshape(4, 2)
        sums = quad.sum(axis=1)
        differences = np.diff(quad, axis=1).ravel()
        return np.array(
            [
                quad[np.argmin(sums)],
                quad[np.argmin(differences)],
                quad[np.argmax(sums)],
                quad[np.argmax(differences)],
            ],
            dtype=np.float32,
        )

    @staticmethod
    def _quad_aspect_ratio(quad: np.ndarray) -> float:
        top = float(np.linalg.norm(quad[1] - quad[0]))
        bottom = float(np.linalg.norm(quad[2] - quad[3]))
        left = float(np.linalg.norm(quad[3] - quad[0]))
        right = float(np.linalg.norm(quad[2] - quad[1]))
        height = (left + right) / 2.0
        return ((top + bottom) / 2.0) / height if height > 0 else 0.0

    @staticmethod
    def _edge_support(edges: np.ndarray, quad: np.ndarray) -> tuple[float, float]:
        quad_local = np.asarray(quad, dtype=np.float32)
        edge_map = (edges > 0).astype(np.uint8)
        side_scores = []
        side_lengths = [
            float(np.linalg.norm(quad_local[(index + 1) % 4] - quad_local[index]))
            for index in range(4)
        ]
        thickness = max(3, int(round(min(side_lengths) * 0.05)))
        for index in range(4):
            line_mask = np.zeros_like(edge_map)
            start = tuple(np.rint(quad_local[index]).astype(int))
            end = tuple(np.rint(quad_local[(index + 1) % 4]).astype(int))
            cv2.line(line_mask, start, end, 1, thickness=thickness)
            line_pixels = int(np.count_nonzero(line_mask))
            side_scores.append(
                float(np.count_nonzero(edge_map & line_mask)) / max(line_pixels, 1)
            )
        return min(side_scores), float(np.mean(side_scores))

    @staticmethod
    def _quad_mask(shape: tuple[int, int], quad: np.ndarray) -> np.ndarray:
        mask = np.zeros(shape, dtype=np.uint8)
        cv2.fillConvexPoly(mask, np.rint(quad).astype(np.int32), 255)
        return mask

    @classmethod
    def _dark_quad_candidates(
        cls,
        gray: np.ndarray,
        detector_box: np.ndarray,
        offset: tuple[int, int],
    ) -> list[tuple[float, np.ndarray]]:
        origin = np.asarray(offset, dtype=np.float32)
        local_box = np.asarray(detector_box, dtype=np.float32).reshape(4).copy()
        local_box -= np.array(
            [origin[0], origin[1], origin[0], origin[1]],
            dtype=np.float32,
        )
        box_x1, box_y1, box_x2, box_y2 = np.rint(local_box).astype(int)
        box_width, box_height = box_x2 - box_x1, box_y2 - box_y1
        edge_low = cv2.Canny(gray, 35, 100)
        close_size = max(3, min(17, int(round(min(box_width, box_height) * 0.06)) | 1))
        closed = cv2.morphologyEx(
            edge_low,
            cv2.MORPH_CLOSE,
            cv2.getStructuringElement(cv2.MORPH_RECT, (close_size, close_size)),
        )
        contours, _ = cv2.findContours(
            closed,
            cv2.RETR_LIST,
            cv2.CHAIN_APPROX_SIMPLE,
        )

        box_area = float(box_width * box_height)
        expected_center = np.array(
            [(box_x1 + box_x2) / 2.0, (box_y1 + box_y2) / 2.0],
            dtype=np.float32,
        )
        candidates: list[tuple[float, np.ndarray]] = []
        for contour in contours:
            perimeter = cv2.arcLength(contour, True)
            if perimeter <= 0:
                continue
            for epsilon_fraction in (0.01, 0.02, 0.03, 0.05, 0.08):
                approximation = cv2.approxPolyDP(
                    contour,
                    epsilon_fraction * perimeter,
                    True,
                )
                if len(approximation) != 4 or not cv2.isContourConvex(approximation):
                    continue

                local_quad = cls._ordered_quad(approximation.reshape(4, 2))
                local_area = abs(float(cv2.contourArea(local_quad)))
                if not box_area * 0.30 <= local_area <= box_area * 2.8:
                    continue
                width = (
                    np.linalg.norm(local_quad[1] - local_quad[0])
                    + np.linalg.norm(local_quad[2] - local_quad[3])
                ) / 2.0
                height = (
                    np.linalg.norm(local_quad[3] - local_quad[0])
                    + np.linalg.norm(local_quad[2] - local_quad[1])
                ) / 2.0
                aspect = float(width / max(height, 1.0))
                center = local_quad.mean(axis=0)
                normalized_center_distance = float(
                    np.linalg.norm((center - expected_center) / [box_width, box_height])
                )
                if not 1.8 <= aspect <= 9.0 or normalized_center_distance > 0.65:
                    continue
                if (
                    np.any(local_quad[:, 0] < -box_width * cls.DETECTOR_PADDING)
                    or np.any(local_quad[:, 0] > gray.shape[1] + box_width * cls.DETECTOR_PADDING)
                    or np.any(local_quad[:, 1] < -box_height * cls.DETECTOR_PADDING)
                    or np.any(local_quad[:, 1] > gray.shape[0] + box_height * cls.DETECTOR_PADDING)
                ):
                    continue

                minimum_edge_support, mean_edge_support = cls._edge_support(
                    edge_low,
                    local_quad,
                )
                if minimum_edge_support < 0.035 or mean_edge_support < 0.075:
                    continue

                mask = cls._quad_mask(gray.shape, local_quad)
                inset_size = max(3, int(round(min(width, height) * 0.12)) | 1)
                interior = cv2.erode(
                    mask,
                    cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (inset_size, inset_size)),
                )
                if np.count_nonzero(interior) < 16:
                    continue
                interior_values = gray[interior > 0]
                internal_edge_density = float(
                    np.mean(edge_low[interior > 0] > 0)
                )
                if (
                    float(np.median(interior_values)) >= 145.0
                    or float(np.std(interior_values)) > 76.0
                    or internal_edge_density > 0.38
                ):
                    continue

                translated = local_quad + np.array(offset, dtype=np.float32)
                candidate_bounds = np.array(
                    [
                        [local_quad[:, 0].min(), local_quad[:, 1].min()],
                        [local_quad[:, 0].max(), local_quad[:, 1].max()],
                    ],
                    dtype=np.float32,
                )
                box_bounds = np.array(
                    [[box_x1, box_y1], [box_x2, box_y2]],
                    dtype=np.float32,
                )
                intersection_width = max(
                    0.0,
                    min(candidate_bounds[1, 0], box_bounds[1, 0])
                    - max(candidate_bounds[0, 0], box_bounds[0, 0]),
                )
                intersection_height = max(
                    0.0,
                    min(candidate_bounds[1, 1], box_bounds[1, 1])
                    - max(candidate_bounds[0, 1], box_bounds[0, 1]),
                )
                intersection = intersection_width * intersection_height
                union = (
                    (candidate_bounds[1, 0] - candidate_bounds[0, 0])
                    * (candidate_bounds[1, 1] - candidate_bounds[0, 1])
                    + box_width * box_height
                    - intersection
                )
                overlap = intersection / max(union, 1.0)
                score = (
                    overlap * 0.35
                    + mean_edge_support * 0.20
                    - normalized_center_distance * 0.12
                    - abs(float(np.log(max(local_area / box_area, 1e-4)))) * 0.025
                )
                candidates.append((score, translated))
                break

        return sorted(candidates, key=lambda candidate: candidate[0], reverse=True)

    @classmethod
    def _fit_inner_plate_quad(
        cls,
        bgr_img: np.ndarray,
        detection: PlateDetection,
    ) -> np.ndarray | None:
        image_height, image_width = bgr_img.shape[:2]
        box_x1, box_y1, box_x2, box_y2 = np.rint(detection.box).astype(int)
        box_width, box_height = box_x2 - box_x1, box_y2 - box_y1
        if box_width < 12 or box_height < 6:
            return None

        pad_x = max(3, int(round(box_width * cls.DETECTOR_PADDING)))
        pad_y = max(3, int(round(box_height * cls.DETECTOR_PADDING)))
        roi_x1 = max(0, box_x1 - pad_x)
        roi_y1 = max(0, box_y1 - pad_y)
        roi_x2 = min(image_width, box_x2 + pad_x)
        roi_y2 = min(image_height, box_y2 + pad_y)
        roi = bgr_img[roi_y1:roi_y2, roi_x1:roi_x2]
        gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)

        detector_roi = gray[
            box_y1 - roi_y1 : box_y2 - roi_y1,
            box_x1 - roi_x1 : box_x2 - roi_x1,
        ]
        if detector_roi.size == 0:
            return None
        otsu_threshold, _ = cv2.threshold(
            detector_roi,
            0,
            255,
            cv2.THRESH_BINARY | cv2.THRESH_OTSU,
        )
        threshold = int(np.clip(otsu_threshold, 150, 210))
        bright = cv2.threshold(gray, threshold, 255, cv2.THRESH_BINARY)[1]
        blue, green, red = cv2.split(roi)
        blue_inlay = (
            (blue.astype(np.int16) > green.astype(np.int16) * 1.15)
            & (blue.astype(np.int16) > red.astype(np.int16) * 1.35)
            & (blue > 45)
        ).astype(np.uint8) * 255
        bright = cv2.bitwise_or(bright, blue_inlay)
        search_region = np.zeros_like(bright)
        search_region[
            box_y1 - roi_y1 : box_y2 - roi_y1,
            box_x1 - roi_x1 : box_x2 - roi_x1,
        ] = 255
        bright[search_region == 0] = 0
        close_width = max(3, min(15, int(round(box_width * 0.025)) | 1))
        close_height = max(3, min(9, int(round(box_height * 0.08)) | 1))
        close_kernel = cv2.getStructuringElement(
            cv2.MORPH_RECT,
            (close_width, close_height),
        )
        bright = cv2.morphologyEx(bright, cv2.MORPH_CLOSE, close_kernel)
        contours, _ = cv2.findContours(
            bright,
            cv2.RETR_EXTERNAL,
            cv2.CHAIN_APPROX_SIMPLE,
        )

        detector_area = float(box_width * box_height)
        expected_center = np.array(
            [(box_x1 + box_x2) / 2.0, (box_y1 + box_y2) / 2.0],
            dtype=np.float32,
        )
        candidates: list[tuple[float, np.ndarray]] = []
        for contour in contours:
            area = float(cv2.contourArea(contour))
            if not detector_area * 0.18 <= area <= detector_area * 1.55:
                continue

            perimeter = cv2.arcLength(contour, True)
            for epsilon_fraction in (0.008, 0.012, 0.018, 0.025, 0.035, 0.05):
                approximation = cv2.approxPolyDP(
                    contour,
                    epsilon_fraction * perimeter,
                    True,
                )
                if len(approximation) != 4 or not cv2.isContourConvex(approximation):
                    continue

                local_quad = approximation.reshape(4, 2).astype(np.float32)
                local_quad += np.array([roi_x1, roi_y1], dtype=np.float32)
                quad = cls._ordered_quad(local_quad)
                contour_area = abs(float(cv2.contourArea(quad)))
                center = quad.mean(axis=0)
                aspect = cls._quad_aspect_ratio(quad)
                plate_mask = cls._quad_mask(
                    gray.shape,
                    quad - np.array([roi_x1, roi_y1], dtype=np.float32),
                )
                plate_pixels = (plate_mask > 0) & (search_region > 0)
                if not np.any(plate_pixels):
                    continue
                bright_coverage = float(
                    np.mean(
                        (gray[plate_pixels] >= threshold)
                        | (blue_inlay[plate_pixels] > 0)
                    )
                )
                if (
                    contour_area < detector_area * 0.18
                    or not 1.45 <= aspect <= 9.0
                    or bright_coverage < 0.55
                    or np.linalg.norm((center - expected_center) / [box_width, box_height]) > 0.22
                    or np.any(quad[:, 0] < roi_x1)
                    or np.any(quad[:, 0] >= roi_x2)
                    or np.any(quad[:, 1] < roi_y1)
                    or np.any(quad[:, 1] >= roi_y2)
                ):
                    continue
                candidates.append((contour_area, quad))
                break

        if candidates:
            _, quad = max(candidates, key=lambda candidate: candidate[0])
        else:
            dark_candidates = cls._dark_quad_candidates(
                gray,
                detection.box,
                (roi_x1, roi_y1),
            )
            if not dark_candidates:
                return None
            _, quad = dark_candidates[0]

        local_corners = (quad - np.array([roi_x1, roi_y1], dtype=np.float32)).reshape(4, 1, 2)
        criteria = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_MAX_ITER, 20, 0.01)
        refined = cv2.cornerSubPix(
            gray,
            local_corners.copy(),
            (3, 3),
            (-1, -1),
            criteria,
        ).reshape(4, 2)
        if float(np.max(np.linalg.norm(refined - local_corners.reshape(4, 2), axis=1))) <= 2.5:
            quad = cls._ordered_quad(refined + np.array([roi_x1, roi_y1], dtype=np.float32))

        contour = np.rint(quad).astype(np.int32).reshape((-1, 1, 2))
        if not cv2.isContourConvex(contour) or not 1.45 <= cls._quad_aspect_ratio(quad) <= 9.0:
            return None
        if abs(float(cv2.contourArea(contour))) < detector_area * 0.18:
            return None
        return np.ascontiguousarray(quad, dtype=np.float32)

    @staticmethod
    def _inset_holder_quad(quad: np.ndarray) -> np.ndarray:
        quad = np.asarray(quad, dtype=np.float32).reshape(4, 2)
        horizontal = PlateBrander.HOLDER_HORIZONTAL_INSET
        vertical = PlateBrander.HOLDER_VERTICAL_INSET
        return np.ascontiguousarray(
            [
                quad[0] + horizontal * (quad[1] - quad[0]) + vertical * (quad[3] - quad[0]),
                quad[1] - horizontal * (quad[1] - quad[0]) + vertical * (quad[2] - quad[1]),
                quad[2] - horizontal * (quad[2] - quad[3]) - vertical * (quad[2] - quad[1]),
                quad[3] + horizontal * (quad[2] - quad[3]) - vertical * (quad[3] - quad[0]),
            ],
            dtype=np.float32,
        )

    @classmethod
    def _find_holder_candidates(
        cls,
        bgr_img: np.ndarray,
        alpha: np.ndarray,
        view_type: str,
    ) -> list[PlateDetection]:
        car_box = cls._vehicle_crop(alpha)
        if car_box is None:
            return []
        car_x1, car_y1, car_x2, car_y2 = car_box
        car_width, car_height = car_x2 - car_x1, car_y2 - car_y1
        zone_x1 = int(car_x1 + car_width * (0.20 if view_type == "front_rear" else 0.10))
        zone_x2 = int(car_x1 + car_width * (0.80 if view_type == "front_rear" else 0.90))
        zone_y1 = int(car_y1 + car_height * 0.54)
        zone_y2 = min(car_y2, int(car_y1 + car_height * 0.99))
        if zone_x2 - zone_x1 < 24 or zone_y2 - zone_y1 < 16:
            return []

        roi = bgr_img[zone_y1:zone_y2, zone_x1:zone_x2]
        roi_alpha = alpha[zone_y1:zone_y2, zone_x1:zone_x2]
        gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
        edges = cv2.Canny(gray, 30, 95)
        edges[roi_alpha <= 128] = 0
        candidates: list[tuple[float, PlateDetection]] = []
        seen: list[np.ndarray] = []
        box_area = float(car_width * car_height)

        for kernel_size in (3, 5, 7, 11, 15, 21):
            closed = cv2.morphologyEx(
                edges,
                cv2.MORPH_CLOSE,
                cv2.getStructuringElement(
                    cv2.MORPH_RECT,
                    (kernel_size, kernel_size),
                ),
            )
            contours, _ = cv2.findContours(
                closed,
                cv2.RETR_LIST,
                cv2.CHAIN_APPROX_SIMPLE,
            )
            for contour in contours:
                perimeter = cv2.arcLength(contour, True)
                if perimeter <= 0:
                    continue
                for epsilon_fraction in (0.01, 0.02, 0.03, 0.05, 0.08):
                    approximation = cv2.approxPolyDP(
                        contour,
                        epsilon_fraction * perimeter,
                        True,
                    )
                    if len(approximation) != 4 or not cv2.isContourConvex(approximation):
                        continue
                    local_quad = cls._ordered_quad(approximation.reshape(4, 2))
                    contour_area = abs(float(cv2.contourArea(local_quad)))
                    if not box_area * 0.0008 <= contour_area <= box_area * 0.08:
                        continue

                    width = (
                        np.linalg.norm(local_quad[1] - local_quad[0])
                        + np.linalg.norm(local_quad[2] - local_quad[3])
                    ) / 2.0
                    height = (
                        np.linalg.norm(local_quad[3] - local_quad[0])
                        + np.linalg.norm(local_quad[2] - local_quad[1])
                    ) / 2.0
                    aspect = float(width / max(height, 1.0))
                    relative_width = width / float(car_width)
                    relative_height = height / float(car_height)
                    center_x, center_y = local_quad.mean(axis=0)
                    relative_center_x = (zone_x1 + center_x - car_x1) / float(car_width)
                    relative_center_y = (zone_y1 + center_y - car_y1) / float(car_height)
                    if not (
                        2.2 <= aspect <= 7.5
                        and 0.08 <= relative_width <= 0.55
                        and 0.025 <= relative_height <= 0.22
                        and 0.10 <= relative_center_x <= 0.90
                        and 0.54 <= relative_center_y <= 0.99
                    ):
                        continue

                    translated = local_quad + np.array([zone_x1, zone_y1], dtype=np.float32)
                    if any(
                        np.linalg.norm(translated.mean(axis=0) - prior.mean(axis=0))
                        < min(width, height) * 0.5
                        for prior in seen
                    ):
                        break

                    minimum_edge_support, mean_edge_support = cls._edge_support(edges, local_quad)
                    if minimum_edge_support < 0.07 or mean_edge_support < 0.12:
                        continue
                    mask = cls._quad_mask(gray.shape, local_quad)
                    inset_size = max(3, int(round(min(width, height) * 0.18)) | 1)
                    interior = cv2.erode(
                        mask,
                        cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (inset_size, inset_size)),
                    )
                    if np.count_nonzero(interior) < 16:
                        continue
                    internal_edge_density = float(np.mean(edges[interior > 0] > 0))
                    interior_std = float(np.std(gray[interior > 0]))
                    if internal_edge_density > 0.27 or interior_std > 66.0:
                        continue

                    surrounding = cv2.dilate(
                        mask,
                        cv2.getStructuringElement(
                            cv2.MORPH_ELLIPSE,
                            (max(5, kernel_size * 3), max(5, kernel_size * 3)),
                        ),
                    )
                    ring = (surrounding > 0) & (mask == 0) & (roi_alpha > 128)
                    if np.count_nonzero(ring) < 12:
                        continue
                    inside_level = float(np.median(gray[interior > 0]))
                    outside_level = float(np.median(gray[ring]))
                    if abs(inside_level - outside_level) < 9.0:
                        continue

                    global_area = contour_area
                    x1 = max(0, int(np.floor(float(np.min(translated[:, 0])))))
                    y1 = max(0, int(np.floor(float(np.min(translated[:, 1])))))
                    x2 = min(bgr_img.shape[1], int(np.ceil(float(np.max(translated[:, 0])))) + 1)
                    y2 = min(bgr_img.shape[0], int(np.ceil(float(np.max(translated[:, 1])))) + 1)
                    if x2 <= x1 or y2 <= y1:
                        continue
                    detection = PlateDetection(
                        box=np.array([x1, y1, x2, y2], dtype=np.float32),
                        confidence=0.0,
                        source="holder",
                        quad=cls._inset_holder_quad(translated),
                    )
                    score = (
                        mean_edge_support
                        - internal_edge_density * 0.35
                        + min(abs(inside_level - outside_level), 80.0) * 0.0005
                        + min(global_area / box_area, 0.05) * 0.1
                    )
                    candidates.append((score, detection))
                    seen.append(translated)
                    break

        return cls._non_max_suppression(
            [candidate for _, candidate in sorted(candidates, key=lambda item: item[0], reverse=True)]
        )

    @classmethod
    def _fallback_quad(
        cls,
        detection: PlateDetection,
        image_shape: tuple[int, int],
    ) -> np.ndarray | None:
        x1, y1, x2, y2 = np.asarray(detection.box, dtype=np.float32)
        width, height = x2 - x1, y2 - y1
        if width < 4 or height < 4:
            return None
        pad_x = max(1.0, width * cls.FALLBACK_BOX_PADDING)
        pad_y = max(1.0, height * cls.FALLBACK_BOX_PADDING)
        x1 = float(np.clip(x1 - pad_x, 0, image_shape[1] - 1))
        y1 = float(np.clip(y1 - pad_y, 0, image_shape[0] - 1))
        x2 = float(np.clip(x2 + pad_x, x1 + 1, image_shape[1]))
        y2 = float(np.clip(y2 + pad_y, y1 + 1, image_shape[0]))
        return np.array(
            [[x1, y1], [x2 - 1, y1], [x2 - 1, y2 - 1], [x1, y2 - 1]],
            dtype=np.float32,
        )

    @staticmethod
    def _inset_quad(quad: np.ndarray, inset_px: float) -> np.ndarray:
        quad = np.asarray(quad, dtype=np.float32).reshape(4, 2)
        center = quad.mean(axis=0)
        vectors = center - quad
        lengths = np.linalg.norm(vectors, axis=1, keepdims=True)
        return np.ascontiguousarray(
            quad + vectors / np.maximum(lengths, 1e-6) * inset_px,
            dtype=np.float32,
        )

    @classmethod
    def _privacy_blur(
        cls,
        bgr_img: np.ndarray,
        alpha: np.ndarray,
        plate_quad: np.ndarray,
        clip_mask: np.ndarray | None = None,
    ) -> np.ndarray:
        height, width = bgr_img.shape[:2]
        quad = cls._ordered_quad(plate_quad)
        side_lengths = [
            float(np.linalg.norm(quad[(index + 1) % 4] - quad[index]))
            for index in range(4)
        ]
        short_side = max(4.0, min(side_lengths))
        quad = cls._inset_quad(quad, max(0.75, short_side * cls.PLATE_EDGE_INSET))
        x1 = max(0, int(np.floor(np.min(quad[:, 0]))))
        y1 = max(0, int(np.floor(np.min(quad[:, 1]))))
        x2 = min(width, int(np.ceil(np.max(quad[:, 0]))) + 1)
        y2 = min(height, int(np.ceil(np.max(quad[:, 1]))) + 1)
        if x2 - x1 < 4 or y2 - y1 < 4:
            return bgr_img

        local_quad = quad - np.array([x1, y1], dtype=np.float32)
        mask = np.zeros((y2 - y1, x2 - x1), dtype=np.uint8)
        cv2.fillConvexPoly(mask, np.rint(local_quad).astype(np.int32), 255)
        mask[alpha[y1:y2, x1:x2] <= 128] = 0
        if clip_mask is not None:
            mask[clip_mask[y1:y2, x1:x2] == 0] = 0
        if np.count_nonzero(mask) < 16:
            return bgr_img

        sigma = max(8.0, short_side * 0.55)
        box_kernel = max(17, int(round(short_side * 1.10)) | 1)
        roi = bgr_img[y1:y2, x1:x2]
        gaussian = cv2.GaussianBlur(roi, (0, 0), sigmaX=sigma, sigmaY=sigma)
        boxed = cv2.blur(roi, (box_kernel, box_kernel))
        blurred = cv2.addWeighted(gaussian, 0.65, boxed, 0.35, 0.0)

        distance = cv2.distanceTransform((mask > 0).astype(np.uint8), cv2.DIST_L2, 3)
        feather = max(1.0, short_side * cls.FEATHER_FRACTION)
        opacity = np.clip(distance / feather, 0.0, 1.0)
        opacity *= mask.astype(np.float32) / 255.0
        blend = opacity[:, :, None]
        result = roi.astype(np.float32) * (1.0 - blend) + blurred.astype(np.float32) * blend

        output = bgr_img.copy()
        output[y1:y2, x1:x2] = np.clip(result, 0, 255).astype(np.uint8)
        return output

    @classmethod
    def _holder_text_quads(
        cls,
        bgr_img: np.ndarray,
        alpha: np.ndarray,
        plate_quad: np.ndarray,
        detector_box: np.ndarray,
    ) -> list[tuple[np.ndarray, np.ndarray]]:
        height, width = bgr_img.shape[:2]
        quad = cls._ordered_quad(plate_quad)
        plate_height = (
            np.linalg.norm(quad[3] - quad[0])
            + np.linalg.norm(quad[2] - quad[1])
        ) / 2.0
        x1 = max(0, int(np.floor(np.min(quad[:, 0]))))
        x2 = min(width, int(np.ceil(np.max(quad[:, 0]))) + 1)
        _, box_y1, _, box_y2 = np.rint(detector_box).astype(int)
        strip_y2 = min(
            height,
            box_y2
            + max(2, int(round((box_y2 - box_y1) * cls.DETECTOR_PADDING)))
            + max(2, int(round(plate_height * 0.18))),
            int(np.ceil(float(np.max(quad[:, 1])) + plate_height * 0.65)),
        )
        y_start = int(np.floor(np.min(quad[2:, 1]))) + 1
        if x2 - x1 < 8 or strip_y2 <= y_start:
            return []

        strip_mask = np.zeros((height, width), dtype=np.uint8)
        left, right = quad[3], quad[2]
        dx = float(right[0] - left[0])
        if abs(dx) < 1:
            return []
        for x in range(x1, x2):
            fraction = (x - float(left[0])) / dx
            if not 0.0 <= fraction <= 1.0:
                continue
            edge_y = float(left[1] + fraction * (right[1] - left[1]))
            start_y = int(np.floor(edge_y)) + 1
            if start_y < strip_y2:
                strip_mask[start_y:strip_y2, x] = 255
        strip_mask[alpha <= 128] = 0

        gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY)
        hsv = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2HSV)
        samples = gray[(strip_mask > 0) & (gray < 125)]
        if samples.size < 8:
            return []
        dark_level = float(np.median(samples))
        bright_text = gray >= max(105.0, dark_level + 32.0)
        colored_text = (
            (hsv[:, :, 1] >= 45)
            & (hsv[:, :, 2] >= max(70.0, dark_level + 18.0))
        )
        text_mask = (
            (strip_mask > 0)
            & ((bright_text & (gray > 125)) | colored_text)
        ).astype(np.uint8)
        close_width = max(3, int(round((x2 - x1) * 0.025)) | 1)
        close_height = max(3, int(round(plate_height * 0.08)) | 1)
        text_mask = cv2.morphologyEx(
            text_mask,
            cv2.MORPH_CLOSE,
            cv2.getStructuringElement(
                cv2.MORPH_RECT,
                (close_width, close_height),
            ),
        )
        count, labels, stats, _ = cv2.connectedComponentsWithStats(text_mask, 8)
        max_component_area = max(24, int(round(plate_height * (x2 - x1) * 0.12)))
        text_quads = []
        for index in range(1, count):
            component_area = int(stats[index, cv2.CC_STAT_AREA])
            component_x = int(stats[index, cv2.CC_STAT_LEFT])
            component_y = int(stats[index, cv2.CC_STAT_TOP])
            component_width = int(stats[index, cv2.CC_STAT_WIDTH])
            component_height = int(stats[index, cv2.CC_STAT_HEIGHT])
            if not (
                3 <= component_area <= max_component_area
                and component_width <= (x2 - x1) * 0.75
                and component_height <= plate_height * 0.65
                and component_height >= max(2, int(round(plate_height * 0.06)))
            ):
                continue

            pad = max(2, int(round(plate_height * 0.07)))
            rx1 = max(x1, component_x - pad)
            ry1 = max(y_start, component_y - pad)
            rx2 = min(x2, component_x + component_width + pad)
            ry2 = min(strip_y2, component_y + component_height + pad)
            local_strip = strip_mask[ry1:ry2, rx1:rx2] > 0
            local_component = labels[ry1:ry2, rx1:rx2] == index
            ring = local_strip & ~local_component
            local_gray = gray[ry1:ry2, rx1:rx2]
            dark_ring_ratio = (
                float(np.mean(local_gray[ring] < 125))
                if np.any(ring)
                else 0.0
            )
            if dark_ring_ratio < 0.35:
                continue
            text_quads.append(
                np.array(
                    [
                        [rx1, ry1],
                        [rx2 - 1, ry1],
                        [rx2 - 1, ry2 - 1],
                        [rx1, ry2 - 1],
                    ],
                    dtype=np.float32,
                )
            )
        if not text_quads:
            return []

        text_points = np.concatenate(text_quads, axis=0)
        combined_quad = np.array(
            [
                [np.min(text_points[:, 0]), np.min(text_points[:, 1])],
                [np.max(text_points[:, 0]), np.min(text_points[:, 1])],
                [np.max(text_points[:, 0]), np.max(text_points[:, 1])],
                [np.min(text_points[:, 0]), np.max(text_points[:, 1])],
            ],
            dtype=np.float32,
        )
        return [(combined_quad, strip_mask)]

    def brand_plate(
        self,
        bgr_img: np.ndarray,
        alpha: np.ndarray,
        view_type: str = "front_rear",
    ) -> tuple[np.ndarray, bool]:
        self.last_plate_boxes = []
        if view_type not in {"front_rear", "three_quarter"}:
            return bgr_img, False
        if bgr_img.ndim != 3 or bgr_img.shape[2] != 3:
            raise ValueError("Plate branding expects a three-channel BGR image")
        if alpha.shape != bgr_img.shape[:2]:
            raise ValueError("Plate branding alpha mask must match the image dimensions")

        detections = self._detect_plate_candidates(bgr_img, alpha, view_type)
        if not detections:
            detections = self._find_holder_candidates(bgr_img, alpha, view_type)
        if not detections:
            return bgr_img, False

        plate_quads = []
        holder_text_targets: list[tuple[np.ndarray, np.ndarray]] = []
        for detection in detections:
            quad = detection.quad
            if quad is None:
                quad = self._fit_inner_plate_quad(bgr_img, detection)
            if quad is None:
                quad = self._fallback_quad(detection, bgr_img.shape[:2])
            if quad is None:
                continue
            contour = np.rint(quad).astype(np.int32).reshape((-1, 1, 2))
            if not cv2.isContourConvex(contour) or abs(float(cv2.contourArea(contour))) < 16.0:
                continue
            plate_quads.append(quad)
            if detection.source == "detector":
                holder_text_targets.extend(
                    self._holder_text_quads(bgr_img, alpha, quad, detection.box)
                )

        if not plate_quads:
            return bgr_img, False

        self.last_plate_boxes = [
            np.array(
                [
                    float(np.min(quad[:, 0])),
                    float(np.min(quad[:, 1])),
                    float(np.max(quad[:, 0])),
                    float(np.max(quad[:, 1])),
                ],
                dtype=np.float32,
            )
            for quad in plate_quads
        ]
        output = bgr_img
        for quad in plate_quads:
            output = self._privacy_blur(output, alpha, quad)
        for quad, strip_mask in holder_text_targets:
            output = self._privacy_blur(output, alpha, quad, strip_mask)
        return output, True
