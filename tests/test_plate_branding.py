import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import cv2
import numpy as np

from studio_pipeline.plate_branding import PlateBrander, PlateDetection


class FakeDetector:
    def __init__(self, detections):
        self.detections = detections
        self.images = []

    def predict(self, images):
        self.images.append(images.copy())
        return self.detections


class PlatePrivacyBlurTests(unittest.TestCase):
    def setUp(self):
        self.alpha = np.zeros((480, 800), dtype=np.uint8)
        self.alpha[18:462, 18:782] = 255
        self.image = np.full((480, 800, 3), (38, 42, 46), dtype=np.uint8)
        self.cases = (
            (
                "front_rear",
                np.array([[240, 260], [560, 260], [560, 330], [240, 330]], dtype=np.float32),
            ),
            (
                "three_quarter",
                np.array([[190, 275], [520, 260], [545, 330], [205, 350]], dtype=np.float32),
            ),
            (
                "three_quarter",
                np.array([[260, 260], [590, 275], [575, 350], [255, 330]], dtype=np.float32),
            ),
        )

    @staticmethod
    def _render_plate(image, quad):
        frame_quad = quad.copy()
        frame_center = frame_quad.mean(axis=0)
        frame_quad += (frame_quad - frame_center) / np.maximum(
            np.linalg.norm(frame_quad - frame_center, axis=1, keepdims=True),
            1.0,
        ) * 5.0
        cv2.fillConvexPoly(image, np.rint(frame_quad).astype(np.int32), (12, 14, 16))

        plate = np.full((70, 320, 3), (232, 232, 232), dtype=np.uint8)
        plate[:, :38] = (175, 75, 25)
        cv2.putText(
            plate,
            "ABC 123",
            (76, 49),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.9,
            (18, 18, 18),
            3,
            cv2.LINE_AA,
        )
        source = np.array([[0, 0], [319, 0], [319, 69], [0, 69]], dtype=np.float32)
        transform = cv2.getPerspectiveTransform(source, quad.astype(np.float32))
        warped = cv2.warpPerspective(plate, transform, (image.shape[1], image.shape[0]))
        mask = cv2.warpPerspective(
            np.full((70, 320), 255, dtype=np.uint8),
            transform,
            (image.shape[1], image.shape[0]),
        )
        image[mask > 0] = warped[mask > 0]
        return frame_quad

    @staticmethod
    def _render_dark_insert(image, quad):
        center = quad.mean(axis=0)
        outer = quad + (quad - center) / np.maximum(
            np.linalg.norm(quad - center, axis=1, keepdims=True),
            1.0,
        ) * 6.0
        outer_points = np.rint(outer).astype(np.int32)
        inner_points = np.rint(quad).astype(np.int32)
        cv2.fillConvexPoly(image, outer_points, (105, 112, 118))
        cv2.fillConvexPoly(image, inner_points, (20, 23, 26))
        cv2.polylines(image, [inner_points], True, (182, 170, 142), 2, cv2.LINE_AA)
        cv2.putText(
            image,
            "AUTO ADI",
            (int(quad[0, 0] + 45), int(quad[0, 1] + 43)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.65,
            (218, 210, 184),
            2,
            cv2.LINE_AA,
        )
        return outer

    def _detection(self, quad, confidence=0.9):
        points = np.asarray(quad, dtype=np.float32).reshape(4, 2)
        return PlateDetection(
            box=np.array(
                [
                    np.floor(points[:, 0].min()),
                    np.floor(points[:, 1].min()),
                    np.ceil(points[:, 0].max()) + 1,
                    np.ceil(points[:, 1].max()) + 1,
                ],
                dtype=np.float32,
            ),
            confidence=confidence,
        )

    def _detector_for_detections(self, detections):
        crop_x1, crop_y1, _, _ = PlateBrander._vehicle_crop(self.alpha)
        results = []
        for detection in detections:
            relative = detection.box - np.array(
                [crop_x1, crop_y1, crop_x1, crop_y1],
                dtype=np.float32,
            )
            results.append(
                SimpleNamespace(
                    confidence=detection.confidence,
                    bounding_box=SimpleNamespace(
                        x1=int(relative[0]),
                        y1=int(relative[1]),
                        x2=int(relative[2]),
                        y2=int(relative[3]),
                    ),
                )
            )
        return FakeDetector(results)

    @staticmethod
    def _laplacian_variance(image, quad):
        quad = np.asarray(quad, dtype=np.float32)
        side_lengths = [
            float(np.linalg.norm(quad[(index + 1) % 4] - quad[index]))
            for index in range(4)
        ]
        quad = PlateBrander._inset_quad(quad, min(side_lengths) * 0.10)
        mask = np.zeros(image.shape[:2], dtype=np.uint8)
        cv2.fillConvexPoly(mask, np.rint(quad).astype(np.int32), 255)
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        laplacian = cv2.Laplacian(gray, cv2.CV_32F)
        values = laplacian[mask > 0]
        return float(np.var(values))

    def test_extracts_white_plate_corners_on_front_and_three_quarter_views(self):
        for view_type, quad in self.cases:
            with self.subTest(view_type=view_type):
                image = self.image.copy()
                self._render_plate(image, quad)
                fitted = PlateBrander._fit_inner_plate_quad(image, self._detection(quad))

                self.assertIsNotNone(fitted)
                self.assertLess(float(np.max(np.linalg.norm(fitted - quad, axis=1))), 3.0)

    def test_privacy_blurs_white_plate_without_spilling_onto_holder(self):
        view_type, quad = self.cases[0]
        image = self.image.copy()
        frame = self._render_plate(image, quad)
        detection = self._detection(quad)
        brander = PlateBrander(detector=self._detector_for_detections([detection]))

        output, applied = brander.brand_plate(image, self.alpha, view_type)

        self.assertTrue(applied)
        self.assertLess(
            self._laplacian_variance(output, quad),
            self._laplacian_variance(image, quad) * 0.25,
        )
        frame_mask = np.zeros(self.alpha.shape, dtype=np.uint8)
        cv2.fillConvexPoly(frame_mask, np.rint(frame).astype(np.int32), 255)
        changed = np.any(output != image, axis=2)
        self.assertFalse(np.any(changed & (frame_mask == 0)))

    def test_uses_a_slightly_padded_box_when_plate_edges_are_not_clean(self):
        quad = self.cases[0][1]
        image = self.image.copy()
        self._render_plate(image, quad)
        detection = self._detection(quad)
        brander = PlateBrander(detector=self._detector_for_detections([detection]))
        with patch.object(brander, "_fit_inner_plate_quad", return_value=None):
            output, applied = brander.brand_plate(image, self.alpha, "front_rear")

        self.assertTrue(applied)
        self.assertLess(
            self._laplacian_variance(output, quad),
            self._laplacian_variance(image, quad) * 0.25,
        )

    def test_privacy_blurs_a_black_showroom_insert_inside_its_frame(self):
        image = np.full((480, 800, 3), (145, 155, 165), dtype=np.uint8)
        quad = np.array(
            [[225, 300], [560, 282], [570, 350], [232, 370]],
            dtype=np.float32,
        )
        outer = self._render_dark_insert(image, quad)
        detection = self._detection(outer)
        brander = PlateBrander(detector=self._detector_for_detections([detection]))

        output, applied = brander.brand_plate(image, self.alpha, "three_quarter")

        self.assertTrue(applied)
        self.assertLess(
            self._laplacian_variance(output, quad),
            self._laplacian_variance(image, quad) * 0.25,
        )
        frame_mask = np.zeros(self.alpha.shape, dtype=np.uint8)
        cv2.fillConvexPoly(frame_mask, np.rint(outer).astype(np.int32), 255)
        changed = np.any(output != image, axis=2)
        self.assertFalse(np.any(changed & (frame_mask == 0)))

    def test_blurs_dealer_text_on_the_holder_strip_without_touching_bumper(self):
        image = np.full((480, 800, 3), (100, 110, 120), dtype=np.uint8)
        quad = self.cases[0][1]
        frame = self._render_plate(image, quad)
        cv2.rectangle(image, (240, 332), (560, 357), (16, 18, 20), -1)
        cv2.putText(
            image,
            "AUTO ADI 049 861",
            (250, 343),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.34,
            (225, 225, 225),
            1,
            cv2.LINE_AA,
        )
        cv2.putText(
            image,
            "XENI",
            (430, 343),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.32,
            (20, 20, 90),
            2,
            cv2.LINE_AA,
        )
        detection = self._detection(quad)
        brander = PlateBrander(detector=self._detector_for_detections([detection]))

        output, applied = brander.brand_plate(image, self.alpha, "front_rear")

        self.assertTrue(applied)
        original_strip = image[336:348, 245:560]
        output_strip = output[336:348, 245:560]
        self.assertGreater(int(np.count_nonzero(original_strip > 180)), 20)
        self.assertLess(
            int(np.count_nonzero(output_strip > 180)),
            int(np.count_nonzero(original_strip > 180)) // 2,
        )
        original_hsv = cv2.cvtColor(original_strip, cv2.COLOR_BGR2HSV)
        output_hsv = cv2.cvtColor(output_strip, cv2.COLOR_BGR2HSV)
        original_red = (
            ((original_hsv[:, :, 0] < 15) | (original_hsv[:, :, 0] > 165))
            & (original_hsv[:, :, 1] > 65)
            & (original_hsv[:, :, 2] > 60)
        )
        output_red = (
            ((output_hsv[:, :, 0] < 15) | (output_hsv[:, :, 0] > 165))
            & (output_hsv[:, :, 1] > 65)
            & (output_hsv[:, :, 2] > 60)
        )
        self.assertLess(
            int(np.count_nonzero(output_red)),
            int(np.count_nonzero(original_red)) // 10,
        )
        allowed = np.zeros(self.alpha.shape, dtype=np.uint8)
        cv2.fillConvexPoly(allowed, np.rint(frame).astype(np.int32), 255)
        cv2.rectangle(allowed, (240, 332), (560, 355), 255, -1)
        changed = np.any(output != image, axis=2)
        self.assertFalse(np.any(changed & (allowed == 0)))
        np.testing.assert_array_equal(output[358, 300], image[358, 300])

    def test_blurs_holder_text_below_a_perspective_skewed_plate_edge(self):
        image = np.full((480, 800, 3), (100, 110, 120), dtype=np.uint8)
        quad = self.cases[1][1]
        frame = self._render_plate(image, quad)
        strip = np.array(
            [[205, 350], [545, 330], [545, 350], [205, 370]],
            dtype=np.int32,
        )
        cv2.fillConvexPoly(image, strip, (16, 18, 20))
        cv2.putText(
            image,
            "XENI",
            (480, 348),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.32,
            (20, 20, 90),
            2,
            cv2.LINE_AA,
        )
        detection = self._detection(quad)
        brander = PlateBrander(detector=self._detector_for_detections([detection]))

        output, applied = brander.brand_plate(image, self.alpha, "three_quarter")

        self.assertTrue(applied)
        original_hsv = cv2.cvtColor(image[328:360, 465:535], cv2.COLOR_BGR2HSV)
        output_hsv = cv2.cvtColor(output[328:360, 465:535], cv2.COLOR_BGR2HSV)
        original_red = (
            ((original_hsv[:, :, 0] < 15) | (original_hsv[:, :, 0] > 165))
            & (original_hsv[:, :, 1] > 65)
            & (original_hsv[:, :, 2] > 60)
        )
        output_red = (
            ((output_hsv[:, :, 0] < 15) | (output_hsv[:, :, 0] > 165))
            & (output_hsv[:, :, 1] > 65)
            & (output_hsv[:, :, 2] > 60)
        )
        self.assertGreater(int(np.count_nonzero(original_red)), 10)
        self.assertLess(
            int(np.count_nonzero(output_red)),
            int(np.count_nonzero(original_red)) // 10,
        )
        allowed = np.zeros(self.alpha.shape, dtype=np.uint8)
        cv2.fillConvexPoly(allowed, np.rint(frame).astype(np.int32), 255)
        cv2.fillConvexPoly(allowed, strip, 255)
        changed = np.any(output != image, axis=2)
        self.assertFalse(np.any(changed & (allowed == 0)))
        np.testing.assert_array_equal(output[360, 500], image[360, 500])

    def test_blurs_all_plates_in_a_multi_plate_frame(self):
        image = self.image.copy()
        quads = (
            np.array([[70, 255], [340, 255], [340, 315], [70, 315]], dtype=np.float32),
            np.array([[430, 260], [700, 260], [700, 320], [430, 320]], dtype=np.float32),
        )
        frames = [self._render_plate(image, quad) for quad in quads]
        detections = [self._detection(frame) for frame in frames]
        detector = self._detector_for_detections(detections)
        brander = PlateBrander(detector=detector)

        output, applied = brander.brand_plate(image, self.alpha, "front_rear")

        self.assertTrue(applied)
        self.assertEqual(len(detector.images), 1)
        for quad in quads:
            self.assertLess(
                self._laplacian_variance(output, quad),
                self._laplacian_variance(image, quad) * 0.25,
            )

    def test_non_max_suppression_removes_duplicate_boxes_but_keeps_distinct_plates(self):
        first = PlateDetection(np.array([100, 100, 300, 150], dtype=np.float32), 0.9)
        duplicate = PlateDetection(np.array([105, 102, 305, 152], dtype=np.float32), 0.8)
        separate = PlateDetection(np.array([500, 300, 700, 350], dtype=np.float32), 0.7)

        kept = PlateBrander._non_max_suppression([duplicate, separate, first])

        self.assertEqual(kept, [first, separate])

    def test_finds_and_blurs_an_empty_black_holder(self):
        image = np.full((480, 800, 3), (145, 155, 165), dtype=np.uint8)
        outer = np.array(
            [[230, 315], [550, 300], [565, 380], [238, 397]],
            dtype=np.int32,
        )
        cv2.fillConvexPoly(image, outer, (24, 27, 30))
        cv2.polylines(image, [outer], True, (205, 210, 215), 4, cv2.LINE_AA)
        inner = np.rint(
            PlateBrander._inset_holder_quad(outer.astype(np.float32))
        ).astype(np.int32)
        cv2.fillConvexPoly(image, inner, (16, 18, 20))
        brander = PlateBrander(detector=FakeDetector([]))

        output, applied = brander.brand_plate(image, self.alpha, "front_rear")

        self.assertTrue(applied)
        frame_mask = np.zeros(self.alpha.shape, dtype=np.uint8)
        cv2.fillConvexPoly(frame_mask, outer, 255)
        changed = np.any(output != image, axis=2)
        self.assertTrue(np.any(changed))
        self.assertFalse(np.any(changed & (frame_mask == 0)))

    def test_returns_false_on_a_plate_free_image_and_honeycomb_grille(self):
        brander = PlateBrander(detector=FakeDetector([]))
        output, applied = brander.brand_plate(self.image, self.alpha, "front_rear")
        self.assertFalse(applied)
        self.assertIs(output, self.image)

        grille = self.image.copy()
        for y in range(300, 420, 18):
            for x in range(200, 610, 24):
                cv2.line(grille, (x, y), (x + 12, y + 7), (95, 100, 105), 2)
                cv2.line(grille, (x + 12, y + 7), (x + 24, y), (95, 100, 105), 2)
                cv2.line(grille, (x + 24, y), (x + 12, y - 7), (95, 100, 105), 2)
                cv2.line(grille, (x + 12, y - 7), (x, y), (95, 100, 105), 2)
        output, applied = brander.brand_plate(grille, self.alpha, "front_rear")
        self.assertFalse(applied)
        self.assertIs(output, grille)

    def test_rejects_detections_below_the_configured_confidence_floor(self):
        detection = self._detection(self.cases[0][1], confidence=0.08)
        brander = PlateBrander(detector=self._detector_for_detections([detection]))

        output, applied = brander.brand_plate(self.image, self.alpha, "front_rear")

        self.assertFalse(applied)
        self.assertIs(output, self.image)

    def test_uses_512_model_and_falls_back_to_384_when_unavailable(self):
        calls = []
        fallback_detector = FakeDetector([])

        def constructor(model, **kwargs):
            calls.append((model, kwargs))
            if model == PlateBrander.DETECTION_MODELS[0]:
                raise ValueError("model is not available")
            return fallback_detector

        fake_module = SimpleNamespace(create_detector=constructor)
        with patch.object(PlateBrander, "_shared_detector", None), patch.object(
            PlateBrander, "_shared_model", None
        ), patch.dict(sys.modules, {"open_image_models": fake_module}):
            first = PlateBrander()
            second = PlateBrander()
            self.assertEqual(PlateBrander._shared_model, PlateBrander.DETECTION_MODELS[1])

        self.assertIs(first.detector, fallback_detector)
        self.assertIs(second.detector, fallback_detector)
        self.assertEqual([model for model, _ in calls], list(PlateBrander.DETECTION_MODELS))
        self.assertEqual(calls[-1][1]["conf_thresh"], PlateBrander.MIN_DETECTOR_CONFIDENCE)


if __name__ == "__main__":
    unittest.main()
