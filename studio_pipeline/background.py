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
      - "oem_white": Ultra-clean luminous white glossy showroom
      - "concrete": Minimalist architectural light-gray gallery cyclorama
      - "obsidian": Dark graphite executive showroom with overhead softbox
      - "taupe": Warm greige cyclorama with overhead softbox
      - "cobble": Matte European cobblestone courtyard (if assets/cobble_studio.jpg exists)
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

        center_pool = np.exp(-(((x - 0.50) / 0.38) ** 2 + ((y - 0.78) / 0.16) ** 2)) * 4.0
        luma = np.clip(luma + center_pool, 0, 255)

        bg = np.stack([luma, luma, luma], axis=-1).astype(np.uint8)
        return bg, True

    if style == "concrete":
        # Minimalist Architectural Light-Gray Gallery (zinc/stone tone — ideal for white/silver cars)
        seam_y = 0.635
        wall_base = 228.0 - 14.0 * (((x - 0.5) * 2.0) ** 2)
        overhead_softbox = np.exp(-(((x - 0.50) / 0.34) ** 2 + ((y - 0.24) / 0.22) ** 2)) * 12.0
        wall = wall_base + overhead_softbox

        floor_depth = np.clip((y - seam_y) / max(1.0 - seam_y, 1e-4), 0.0, 1.0)
        floor = 216.0 - 12.0 * (floor_depth ** 1.15) - 8.0 * (((x - 0.5) * 2.0) ** 2)
        floor_pool = np.exp(-(((x - 0.50) / 0.36) ** 2 + ((y - 0.79) / 0.15) ** 2)) * 9.0
        floor = floor + floor_pool

        blend = np.clip((y - (seam_y - 0.015)) / 0.035, 0.0, 1.0)
        blend = blend * blend * (3.0 - 2.0 * blend)
        luma = wall * (1.0 - blend) + floor * blend

        # Subtle horizon ambient crease
        luma -= np.exp(-(((y - seam_y) / 0.012) ** 2)) * 5.0
        luma = np.clip(luma, 0, 255)
        bg = np.stack([luma, luma, luma], axis=-1).astype(np.uint8)
        return bg, True

    if style == "obsidian":
        # Dark Graphite / Obsidian Executive Showroom with dramatic softbox pool
        seam_y = 0.635
        wall_base = 42.0 - 14.0 * (((x - 0.5) * 2.0) ** 2)
        overhead_glow = np.exp(-(((x - 0.50) / 0.32) ** 2 + ((y - 0.28) / 0.24) ** 2)) * 26.0
        wall = wall_base + overhead_glow

        floor_depth = np.clip((y - seam_y) / max(1.0 - seam_y, 1e-4), 0.0, 1.0)
        floor = 26.0 - 8.0 * (floor_depth ** 1.2) - 6.0 * (((x - 0.5) * 2.0) ** 2)
        floor_pool = np.exp(-(((x - 0.50) / 0.35) ** 2 + ((y - 0.78) / 0.15) ** 2)) * 18.0
        floor = floor + floor_pool

        blend = np.clip((y - (seam_y - 0.014)) / 0.032, 0.0, 1.0)
        blend = blend * blend * (3.0 - 2.0 * blend)
        luma = wall * (1.0 - blend) + floor * blend
        luma -= np.exp(-(((y - seam_y) / 0.010) ** 2)) * 4.0

        # Cool neutral slate tint (BGR)
        b = np.clip(luma * 1.04, 0, 255)
        g = np.clip(luma * 1.01, 0, 255)
        r = np.clip(luma * 0.98, 0, 255)
        bg = np.stack([b, g, r], axis=-1).astype(np.uint8)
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

    if style == "taupe" and TAUPE_BG_PATH.exists():
        loaded = cv2.imread(str(TAUPE_BG_PATH), cv2.IMREAD_COLOR)
        if loaded is not None:
            return cv2.resize(loaded, (CANVAS_W, CANVAS_H), interpolation=cv2.INTER_LANCZOS4), True

    # Procedural Warm-Taupe Cyclorama ("taupe")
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