from pathlib import Path
import os
import torch

CPU_THREADS = max(1, (os.cpu_count() or 4) - 1)
torch.set_num_threads(CPU_THREADS)

ROOT_DIR = Path(__file__).resolve().parent.parent
INPUT_DIR = ROOT_DIR / "input"
ASSETS_DIR = ROOT_DIR / "assets"
OUT_DIR = ROOT_DIR / "marketplace-ui" / "public" / "cars"
JSON_PATH = ROOT_DIR / "marketplace-ui" / "public" / "catalog.json"
PLATE_LOGO_PATH = ASSETS_DIR / "rento_plate.png"

for d in (INPUT_DIR, ASSETS_DIR, OUT_DIR):
    d.mkdir(parents=True, exist_ok=True)

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
DTYPE = torch.float16 if DEVICE == "cuda" else torch.float32

# High-Key OEM Studio Canvas
CANVAS_W = 1600
CANVAS_H = 1000
FLOOR_LINE_RATIO = 0.80  # Ground contact baseline

# Models
BIREFNET_MODEL_ID = "ZhengPeng7/BiRefNet_lite"
BIREFNET_INPUT_SIZE = 768 if DEVICE == "cpu" else 1024
SAM2_MODEL_ID = "facebook/sam2.1-hiera-tiny"
VITMATTE_MODEL_ID = "hustvl/vitmatte-small-composition-1k"
DEPTH_MODEL_ID = "depth-anything/Depth-Anything-V2-Small-hf"