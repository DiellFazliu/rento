import unittest

import numpy as np

from studio_pipeline.config import CANVAS_H, CANVAS_W
from studio_pipeline.shadows import composite_reflection_and_shadows


class FloorReflectionTests(unittest.TestCase):
    def test_reflection_fades_quickly_below_vehicle(self) -> None:
        background = np.full((CANVAS_H, CANVAS_W, 3), 245, dtype=np.uint8)
        car = np.zeros((200, 160, 3), dtype=np.uint8)
        alpha = np.full((200, 160), 255, dtype=np.uint8)
        baseline = composite_reflection_and_shadows(
            background.copy(),
            car,
            alpha,
            720,
            600,
            glossy_floor=False,
        )
        reflected = composite_reflection_and_shadows(
            background.copy(),
            car,
            alpha,
            720,
            600,
            glossy_floor=True,
        )
        difference = np.max(
            np.abs(reflected.astype(np.int16) - baseline.astype(np.int16)),
            axis=2,
        )

        self.assertLessEqual(int(difference[800:806, 720:880].max()), 16)
        self.assertLessEqual(int(difference[820:826, 720:880].max()), 5)
        self.assertLessEqual(int(difference[845:, 720:880].max()), 1)


if __name__ == "__main__":
    unittest.main()
