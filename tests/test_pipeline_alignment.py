import math
import unittest

import numpy as np

from run_pipeline import compute_before_css_alignment, compute_plate_focus_norm


class BeforeCssAlignmentTests(unittest.TestCase):
    def test_alignment_maps_crop_corners_to_the_destination_box(self):
        orig_w, orig_h = 1200, 800
        crop_box = (200, 150, 800, 550)
        dst_box = (560, 240, 480, 320)
        canvas_w, canvas_h = 1600, 1000

        alignment = compute_before_css_alignment(
            orig_w,
            orig_h,
            crop_box,
            dst_box,
            canvas_w,
            canvas_h,
        )

        contain_scale = min(canvas_w / orig_w, canvas_h / orig_h)
        offset_x = (canvas_w - orig_w * contain_scale) / 2.0
        offset_y = (canvas_h - orig_h * contain_scale) / 2.0
        center = np.array([canvas_w / 2.0, canvas_h / 2.0])
        translation = np.array(
            [
                alignment["translateX"] * canvas_w / 100.0,
                alignment["translateY"] * canvas_h / 100.0,
            ]
        )
        crop_x1, crop_y1, crop_x2, crop_y2 = crop_box
        dst_x, dst_y, dst_w, dst_h = dst_box
        source_corners = (
            (crop_x1, crop_y1),
            (crop_x2, crop_y1),
            (crop_x2, crop_y2),
            (crop_x1, crop_y2),
        )
        expected_corners = (
            (dst_x, dst_y),
            (dst_x + dst_w, dst_y),
            (dst_x + dst_w, dst_y + dst_h),
            (dst_x, dst_y + dst_h),
        )

        for source, expected in zip(source_corners, expected_corners):
            point = np.array(
                [
                    offset_x + source[0] * contain_scale,
                    offset_y + source[1] * contain_scale,
                ]
            )
            point = center + (point - center) * alignment["scale"] + translation
            np.testing.assert_allclose(point, expected, atol=1e-5)
        self.assertEqual(alignment["rotate"], 0.0)

    def test_rotation_alignment_maps_the_crop_center_to_its_destination(self):
        orig_w, orig_h = 1200, 800
        crop_box = (250, 170, 850, 570)
        dst_box = (560, 240, 480, 320)
        canvas_w, canvas_h = 1600, 1000
        rotation_deg = 4.0

        alignment = compute_before_css_alignment(
            orig_w,
            orig_h,
            crop_box,
            dst_box,
            canvas_w,
            canvas_h,
            rotation_deg=rotation_deg,
        )

        # The crop center is measured after OpenCV's rotation; recover its
        # source coordinate before applying the equivalent CSS rotation.
        theta = math.radians(rotation_deg)
        image_center = np.array([orig_w / 2.0, orig_h / 2.0])
        post_center = np.array(
            [
                (crop_box[0] + crop_box[2]) / 2.0,
                (crop_box[1] + crop_box[3]) / 2.0,
            ]
        )
        relative = post_center - image_center
        source_center = image_center + np.array(
            [
                math.cos(theta) * relative[0] - math.sin(theta) * relative[1],
                math.sin(theta) * relative[0] + math.cos(theta) * relative[1],
            ]
        )

        contain_scale = min(canvas_w / orig_w, canvas_h / orig_h)
        offset = np.array(
            [
                (canvas_w - orig_w * contain_scale) / 2.0,
                (canvas_h - orig_h * contain_scale) / 2.0,
            ]
        )
        point = offset + source_center * contain_scale
        canvas_center = np.array([canvas_w / 2.0, canvas_h / 2.0])
        point = canvas_center + (point - canvas_center) * alignment["scale"]
        css_theta = math.radians(alignment["rotate"])
        relative = point - canvas_center
        point = canvas_center + np.array(
            [
                math.cos(css_theta) * relative[0] - math.sin(css_theta) * relative[1],
                math.sin(css_theta) * relative[0] + math.cos(css_theta) * relative[1],
            ]
        )
        point += np.array(
            [
                alignment["translateX"] * canvas_w / 100.0,
                alignment["translateY"] * canvas_h / 100.0,
            ]
        )
        np.testing.assert_allclose(
            point,
            [dst_box[0] + dst_box[2] / 2.0, dst_box[1] + dst_box[3] / 2.0],
            atol=1e-5,
        )

    def test_plate_focus_is_normalized_in_the_final_canvas(self):
        boxes = [
            np.array([250, 225, 270, 245], dtype=np.float32),
            np.array([100, 110, 120, 130], dtype=np.float32),
        ]

        focus = compute_plate_focus_norm(
            boxes,
            (100, 100, 500, 300),
            (560, 240, 480, 240),
            1600,
            1000,
        )

        self.assertEqual(focus, [0.47, 0.402])
        self.assertIsNone(
            compute_plate_focus_norm([], (100, 100, 500, 300), (560, 240, 480, 240), 1600, 1000)
        )


if __name__ == "__main__":
    unittest.main()
