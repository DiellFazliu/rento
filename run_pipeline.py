import cv2
import hashlib
import json
import time
import unicodedata
from pathlib import Path
import numpy as np
from PIL import Image

from studio_pipeline.config import (
    INPUT_DIR,
    CANVAS_W,
    CANVAS_H,
    FLOOR_LINE_RATIO,
)
from studio_pipeline.segmentation import CarSegmenter
from studio_pipeline.geometry import GeometryAligner
from studio_pipeline.relighting import StudioRelighter
from studio_pipeline.interior_studio import InteriorStudioProcessor
from studio_pipeline.background import render_cyclorama_background
from studio_pipeline.shadows import composite_reflection_and_shadows

BASE_DIR = Path(__file__).resolve().parent
CARS_OUT_DIR = BASE_DIR / "marketplace-ui" / "public" / "cars"
CATALOG_JSON_PATH = CARS_OUT_DIR / "catalog.json"
REPORT_JSON_PATH = CARS_OUT_DIR / "pipeline_report.json"

SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp"}

MOCK_CARS = [
    {
        "name": "Renault Megane GT",
        "price": 85,
        "horsepower": "205 HP",
        "transmission": "Automatik",
        "fuel": "Benzinë",
        "description": "Performancë sportive me paketën GT, sedilje anatomike dhe komoditet maksimal për udhëtime në qytet dhe jashtë tij.",
    },
    {
        "name": "Volkswagen Golf 7",
        "price": 65,
        "horsepower": "150 HP",
        "transmission": "Automatik",
        "fuel": "Diesel",
        "description": "Kompakte, ekonomike dhe shumë praktike për qytet dhe udhëtime të gjata në Kosovë e rajon.",
    },
    {
        "name": "Volkswagen Touran",
        "price": 80,
        "horsepower": "150 HP",
        "transmission": "Automatik",
        "fuel": "Diesel",
        "description": "Ideale për familje dhe udhëtime në grup me hapësirë maksimale dhe komoditet të lartë.",
    },
    {
        "name": "Škoda Octavia",
        "price": 75,
        "horsepower": "150 HP",
        "transmission": "Automatik",
        "fuel": "Diesel",
        "description": "Komoditet i lartë, hapësirë e bollshme dhe ekonomi perfekte për udhëtime familjare apo biznesi.",
    },
    {
        "name": "BMW 320d Touring",
        "price": 90,
        "horsepower": "190 HP",
        "transmission": "Automatik",
        "fuel": "Diesel",
        "description": "Komoditet dhe ekonomi e lartë për udhëtime të gjata apo ditore.",
    },
    {
        "name": "Mercedes-Benz C220d",
        "price": 95,
        "horsepower": "194 HP",
        "transmission": "Automatik",
        "fuel": "Diesel",
        "description": "Elegancë dhe rehati superiore me interier luksoz dhe transmision automatik 9G-TRONIC.",
    },
]


def compute_file_hash(file_path: Path) -> str:
    h = hashlib.sha1()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()[:16]


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    clean = "".join(ch.lower() if ch.isalnum() else "-" for ch in norm)
    while "--" in clean:
        clean = clean.replace("--", "-")
    return clean.strip("-") or "car"


def clean_foreground_mask(alpha: np.ndarray) -> np.ndarray:
    """Remove stray background islands while keeping full tire contact patches
    un-eroded and preserving ViTMatte sub-pixel edge precision."""
    binary = (alpha > 140).astype(np.uint8)
    ys, xs = np.where(binary > 0)
    if len(xs) < 100:
        return alpha

    y_min, y_max = int(ys.min()), int(ys.max())
    car_h = max(1, y_max - y_min)

    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
    if num_labels > 1:
        largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        main_mask = (labels == largest).astype(np.uint8)
    else:
        main_mask = binary

    k_open = max(13, int(round(car_h * 0.025)) | 1)
    core = cv2.morphologyEx(main_mask, cv2.MORPH_OPEN, np.ones((k_open, k_open), np.uint8), iterations=1)
    n_core, core_labels, core_stats, _ = cv2.connectedComponentsWithStats(core, connectivity=8)
    if n_core > 1:
        best_core = 1 + int(np.argmax(core_stats[1:, cv2.CC_STAT_AREA]))
        core_main = (core_labels == best_core).astype(np.uint8)
        k_dil = k_open + 6
        allowed_zone = cv2.dilate(core_main, np.ones((k_dil, k_dil), np.uint8), iterations=1)
        main_mask = main_mask & allowed_zone

    keep_zone = cv2.dilate(main_mask, np.ones((7, 7), np.uint8), iterations=1)
    tire_cutoff_y = y_max - max(6, int(round(car_h * 0.12)))
    keep_zone[tire_cutoff_y : min(alpha.shape[0], y_max + 4), :] |= cv2.dilate(
        main_mask[tire_cutoff_y : min(alpha.shape[0], y_max + 4), :],
        np.ones((5, 5), np.uint8),
        iterations=1,
    )

    return (alpha.astype(np.float32) * keep_zone.astype(np.float32)).astype(np.uint8)


def is_valid_mask(alpha: np.ndarray, min_cov: float = 0.03, max_cov: float = 0.94) -> tuple[bool, float]:
    if alpha is None or alpha.size == 0:
        return False, 0.0
    coverage = float(np.mean(alpha > 100))
    return (min_cov <= coverage <= max_cov), coverage


def crop_and_scale(car_img: np.ndarray, alpha: np.ndarray, view_type: str):
    ys, xs = np.where(alpha > 40)
    if len(xs) == 0:
        return None, None
    pad = 8
    x1, y1 = max(0, xs.min() - pad), max(0, ys.min() - pad)
    x2, y2 = min(car_img.shape[1], xs.max() + pad), min(car_img.shape[0], ys.max() + pad)

    crop_img = car_img[y1:y2, x1:x2]
    crop_alpha = alpha[y1:y2, x1:x2]
    ch, cw = crop_img.shape[:2]

    if view_type == "front_rear":
        target_w_ratio, target_h_ratio = 0.56, 0.62
    elif view_type == "side_profile":
        target_w_ratio, target_h_ratio = 0.76, 0.56
    else:
        target_w_ratio, target_h_ratio = 0.72, 0.62

    raw_scale = min(
        (CANVAS_W * target_w_ratio) / max(cw, 1),
        (CANVAS_H * target_h_ratio) / max(ch, 1),
    )
    scale = min(raw_scale, 2.2)
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))

    interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LANCZOS4
    return (
        cv2.resize(crop_img, (nw, nh), interpolation=interp),
        cv2.resize(crop_alpha, (nw, nh), interpolation=cv2.INTER_LINEAR),
    )


def save_flat_webp(bgr_final: np.ndarray, out_dir: Path, filename: str) -> str:
    out_dir.mkdir(parents=True, exist_ok=True)
    rgb = cv2.cvtColor(bgr_final, cv2.COLOR_BGR2RGB)
    pil_img = Image.fromarray(rgb)
    pil_img.save(out_dir / filename, format="WEBP", quality=92, method=6)
    return filename


def load_existing_entries(out_dir: Path) -> tuple[list[dict], set[str], set[str]]:
    entries: list[dict] = []
    processed_files: set[str] = set()
    processed_hashes: set[str] = set()

    for json_file in sorted(out_dir.glob("*.json")):
        if json_file.name in {"catalog.json", "pipeline_report.json"}:
            continue
        try:
            data = json.loads(json_file.read_text(encoding="utf-8"))
            img_rel = (data.get("images") or [None])[0]
            if img_rel and (out_dir / Path(img_rel).name).exists():
                entries.append(data)
                if data.get("source_file"):
                    processed_files.add(data["source_file"])
                if data.get("source_hash"):
                    processed_hashes.add(data["source_hash"])
        except Exception as e:
            print(f"[WARN] Could not read {json_file}: {e}")

    return entries, processed_files, processed_hashes


def main():
    CARS_OUT_DIR.mkdir(parents=True, exist_ok=True)
    all_files = sorted(
        f for f in INPUT_DIR.iterdir()
        if f.is_file() and f.suffix.lower() in SUPPORTED_EXTS
    )
    if not all_files:
        print(f"No input photos found in {INPUT_DIR}")
        return

    existing_entries, processed_files, processed_hashes = load_existing_entries(CARS_OUT_DIR)

    new_files = []
    skipped_count = 0
    for f in all_files:
        f_hash = compute_file_hash(f)
        if f.name in processed_files or f_hash in processed_hashes:
            skipped_count += 1
            print(f"[SKIP] Already generated -> {f.name}")
        else:
            new_files.append((f, f_hash))

    if not new_files:
        print(f"\nAll {skipped_count} photo(s) are already generated in {CARS_OUT_DIR}. Nothing new to process!")
        catalog_clean = [
            {k: v for k, v in item.items() if k not in {"source_file", "source_hash"}}
            for item in existing_entries
        ]
        CATALOG_JSON_PATH.write_text(json.dumps(catalog_clean, indent=2, ensure_ascii=False), encoding="utf-8")
        return

    print(f"\nSkipped {skipped_count} already-processed photo(s). Processing {len(new_files)} new photo(s)...")

    segmenter = CarSegmenter()
    aligner = GeometryAligner()
    relighter = StudioRelighter()
    interior_studio = InteriorStudioProcessor(segmenter)
    base_studio, is_glossy = render_cyclorama_background(style="oem_white")

    next_index = len(existing_entries) + 1
    report = []

    for idx, (img_path, f_hash) in enumerate(new_files, start=1):
        t0 = time.time()
        print(f"[{idx}/{len(new_files)}] Processing {img_path.name}...")
        bgr = cv2.imread(str(img_path), cv2.IMREAD_COLOR)
        if bgr is None:
            continue

        alpha_raw = segmenter.get_car_alpha(bgr)
        depth_map = aligner.estimate_depth(bgr)

        if interior_studio.is_interior_shot(bgr, alpha_raw, depth_map):
            print("  -> Detected INTERIOR shot; running full studio cabin & window pipeline...")
            final_img = interior_studio.process_interior(bgr, depth_map, base_studio)
            view_type = "interior"
        else:
            alpha = clean_foreground_mask(alpha_raw)
            valid, coverage = is_valid_mask(alpha)
            if not valid:
                print(f"  [SKIP] Invalid mask ({coverage:.1%}) -> {img_path.name}")
                continue

            bgr_clean = segmenter.decontaminate_edges(bgr, alpha)
            win_mask = segmenter.get_window_mask(bgr_clean, alpha)
            bgr_lvl, alpha_lvl, win_lvl, depth_lvl, view_type = aligner.normalize_orientation_and_tilt(
                bgr_clean, alpha, win_mask, depth_map, force_face_left=False
            )
            bgr_lit = relighter.relight_vehicle(bgr_lvl, alpha_lvl, depth_lvl, win_lvl)

            car_scaled, alpha_scaled = crop_and_scale(bgr_lit, alpha_lvl, view_type)
            if car_scaled is None:
                continue

            ch, cw = car_scaled.shape[:2]
            sx = (CANVAS_W - cw) // 2
            sy = max(0, int(CANVAS_H * FLOOR_LINE_RATIO) - ch)

            final_img = composite_reflection_and_shadows(
                base_studio.copy(),
                car_scaled,
                alpha_scaled,
                sx,
                sy,
                glossy_floor=is_glossy,
            )

        mock = MOCK_CARS[(next_index - 1) % len(MOCK_CARS)]
        car_id = f"{next_index:02d}-{slugify(mock['name'])}"
        next_index += 1

        webp_name = save_flat_webp(final_img, CARS_OUT_DIR, f"{car_id}.webp")
        url = f"/cars/{webp_name}"

        card_entry = {
            "id": car_id,
            "name": mock["name"],
            "price": mock["price"],
            "specs": f"{mock['horsepower']} • {mock['transmission']} • {mock['fuel']}",
            "horsepower": mock["horsepower"],
            "transmission": mock["transmission"],
            "fuel": mock["fuel"],
            "seats": 5,
            "location": "Aeroporti i Prishtinës",
            "rating": 4.98,
            "reviewsCount": 124,
            "available": True,
            "description": mock["description"],
            "images": [url],
            "source_file": img_path.name,
            "source_hash": f_hash,
        }

        (CARS_OUT_DIR / f"{car_id}.json").write_text(
            json.dumps(card_entry, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        existing_entries.append(card_entry)

        report.append({
            "car_id": car_id,
            "file": img_path.name,
            "output": url,
            "view_type": view_type,
            "status": "OK",
        })
        print(f"  -> Saved {webp_name} & {car_id}.json ({view_type}) in {time.time() - t0:.2f}s")

    catalog_clean = [
        {k: v for k, v in item.items() if k not in {"source_file", "source_hash"}}
        for item in existing_entries
    ]
    CATALOG_JSON_PATH.write_text(json.dumps(catalog_clean, indent=2, ensure_ascii=False), encoding="utf-8")
    REPORT_JSON_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    print(f"\nFinished! Total cards in catalog: {len(catalog_clean)} (Skipped: {skipped_count}, Newly processed: {len(report)})")


if __name__ == "__main__":
    main()