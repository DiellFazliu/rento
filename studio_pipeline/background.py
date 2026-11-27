import cv2
import numpy as np
from pathlib import Path
from .config import CANVAS_W, CANVAS_H, ASSETS_DIR

COBBLE_BG_PATH = ASSETS_DIR / "cobble_studio.jpg"
TAUPE_BG_PATH = ASSETS_DIR / "taupe_studio.jpg"


def render_cyclorama_background(style: str = "oem_white") -> tuple[np.ndarray, bool]:
    """
    Loads or renders the selected studio background.
    Styles:
      - "oem_white": Ultra-clean luminous white glossy showroom (matches 1d908231 / 592367bf)
      - "taupe": Warm greige cyclorama with overhead softbox
      - "cobble": Matte European cobblestone courtyard
    Returns: (bg_image, is_glossy_floor)
    """
    yy, xx = np.mgrid[0:CANVAS_H, 0:CANVAS_W].astype(np.float32)
    x = xx / max(CANVAS_W - 1, 1)
    y = yy / max(CANVAS_H - 1, 1)

    if style == "oem_white":
        # Pure luminous white upper cyclorama (254) transitioning subtly into a
        # clean satin-white floor (248) so glossy reflections & dark contact shadows pop.
        t = np.clip((y - 0.58) / 0.34, 0.0, 1.0)
        t = t * t * (3.0 - 2.0 * t)
        luma = 254.0 - 6.0 * t

        # Subtle center-floor studio light pool directly beneath the vehicle
        center_pool = np.exp(-(((x - 0.50) / 0.38) ** 2 + ((y - 0.78) / 0.16) ** 2)) * 4.0
        luma = np.clip(luma + center_pool, 0, 255)

        bg = np.stack([luma, luma, luma], axis=-1).astype(np.uint8)
        return bg, True

    if style == "cobble":
        if not COBBLE_BG_PATH.exists():
            raise FileNotFoundError(
                f"Save preview (1).jpg to {COBBLE_BG_PATH} to use the 'cobble' background."
            )
        loaded = cv2.imread(str(COBBLE_BG_PATH), cv2.IMREAD_COLOR)
        if loaded is None:
            raise ValueError(f"Could not read image at {COBBLE_BG_PATH}")
        bg = cv2.resize(loaded, (CANVAS_W, CANVAS_H), interpolation=cv2.INTER_LANCZOS4)
        return bg, False

    if TAUPE_BG_PATH.exists():
        loaded = cv2.imread(str(TAUPE_BG_PATH), cv2.IMREAD_COLOR)
        if loaded is not None:
            return cv2.resize(loaded, (CANVAS_W, CANVAS_H), interpolation=cv2.INTER_LANCZOS4), True

    # Procedural Warm-Taupe Cyclorama
    seam_y = 0.612 + 0.036 * ((x - 0.5) * 2.0) ** 2
    wall_bgr = np.array([177.0, 185.0, 191.0], dtype=np.float32)
    side_shade = 1.0 - 0.085 * ((x - 0.5) * 2.0) ** 2.1
    center_bloom = np.exp(-(((x - 0.50) / 0.36) ** 2 + ((y - 0.36) / 0.24) ** 2)) * 8.0
    wall = wall_bgr * side_shade[..., None] + center_bloom[..., None]

    floor_bgr = np.array([189.0, 197.0, 203.0], dtype=np.float32)
    floor_depth = np.clip((y - seam_y) / np.maximum(1.0 - seam_y, 1e-4), 0.0, 1.0)
    floor_falloff = 1.0 - 0.08 * (floor_depth ** 1.2) - 0.045 * ((x - 0.5) * 2.0) ** 2
    floor = floor_bgr * floor_falloff[..., None]

    blend = np.clip((y - (seam_y - 0.008)) / 0.022, 0.0, 1.0)
    blend = blend * blend * (3.0 - 2.0 * blend)
    bg = wall * (1.0 - blend[..., None]) + floor * blend[..., None]
    bg -= (np.exp(-(((y - (seam_y - 0.004)) / 0.014) ** 2)) * 13.0)[..., None]
    return np.clip(bg, 0, 255).astype(np.uint8), True