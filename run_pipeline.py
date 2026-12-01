import argparse
import cv2
import hashlib
import json
import math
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
from studio_pipeline.plate_branding import PlateBrander
# [KOMENTUAR - INTERIOR] Aktivizoje kur të duash trajtimin e fotove të brendshme:
# from studio_pipeline.interior_studio import InteriorStudioProcessor
from studio_pipeline.background import render_cyclorama_background
from studio_pipeline.shadows import composite_reflection_and_shadows

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_CARS_OUT_DIR = BASE_DIR / "marketplace-ui" / "public" / "cars"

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


def crop_and_scale(
    car_img: np.ndarray,
    alpha: np.ndarray,
    view_type: str,
) -> tuple[np.ndarray | None, np.ndarray | None, tuple[int, int, int, int] | None]:
    ys, xs = np.where(alpha > 40)
    if len(xs) == 0:
        return None, None, None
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
        (int(x1), int(y1), int(x2), int(y2)),
    )


def compute_before_css_alignment(
    orig_w: int,
    orig_h: int,
    crop_box: tuple[int, int, int, int],
    dst_box: tuple[int, int, int, int],
    canvas_w: int,
    canvas_h: int,
    rotation_deg: float = 0.0,
) -> dict[str, float]:
    """Map the source image's CSS-contain rendering onto the processed car crop.

    ``rotation_deg`` is the positive OpenCV angle used by ``GeometryAligner``.
    The returned ``rotate`` value is the equivalent CSS angle.
    """
    if min(orig_w, orig_h, canvas_w, canvas_h) <= 0:
        raise ValueError("Image and canvas dimensions must be positive")

    cx1, cy1, cx2, cy2 = crop_box
    dx, dy, dw, dh = dst_box
    crop_w, crop_h = cx2 - cx1, cy2 - cy1
    if crop_w <= 0 or crop_h <= 0 or dw <= 0 or dh <= 0:
        raise ValueError("Crop and destination boxes must have positive dimensions")

    pipeline_scale = dw / float(crop_w)
    contain_scale = min(canvas_w / float(orig_w), canvas_h / float(orig_h))
    rendered_w = orig_w * contain_scale
    rendered_h = orig_h * contain_scale
    offset_x = (canvas_w - rendered_w) / 2.0
    offset_y = (canvas_h - rendered_h) / 2.0

    # crop_box is measured after GeometryAligner's rotation. Invert that rotation
    # to recover the corresponding source point before applying the CSS rotation.
    post_cx = (cx1 + cx2) / 2.0
    post_cy = (cy1 + cy2) / 2.0
    theta = math.radians(rotation_deg)
    cos_theta, sin_theta = math.cos(theta), math.sin(theta)
    image_cx, image_cy = orig_w / 2.0, orig_h / 2.0
    rel_x, rel_y = post_cx - image_cx, post_cy - image_cy
    source_cx = image_cx + cos_theta * rel_x - sin_theta * rel_y
    source_cy = image_cy + sin_theta * rel_x + cos_theta * rel_y

    orig_car_cx = offset_x + source_cx * contain_scale
    orig_car_cy = offset_y + source_cy * contain_scale
    dst_car_cx = dx + dw / 2.0
    dst_car_cy = dy + dh / 2.0

    css_scale = pipeline_scale / contain_scale
    css_rotation = -rotation_deg
    css_theta = math.radians(css_rotation)
    scaled_x = (orig_car_cx - canvas_w / 2.0) * css_scale
    scaled_y = (orig_car_cy - canvas_h / 2.0) * css_scale
    aligned_car_cx = (
        canvas_w / 2.0
        + math.cos(css_theta) * scaled_x
        - math.sin(css_theta) * scaled_y
    )
    aligned_car_cy = (
        canvas_h / 2.0
        + math.sin(css_theta) * scaled_x
        + math.cos(css_theta) * scaled_y
    )

    return {
        "scale": round(css_scale, 8),
        "translateX": round((dst_car_cx - aligned_car_cx) / canvas_w * 100.0, 6),
        "translateY": round((dst_car_cy - aligned_car_cy) / canvas_h * 100.0, 6),
        "rotate": round(css_rotation, 6),
    }


def compute_plate_focus_norm(
    plate_boxes: list[np.ndarray],
    crop_box: tuple[int, int, int, int],
    dst_box: tuple[int, int, int, int],
    canvas_w: int,
    canvas_h: int,
) -> list[float] | None:
    if not plate_boxes:
        return None

    cx1, cy1, cx2, cy2 = crop_box
    dx, dy, dw, dh = dst_box
    crop_w, crop_h = cx2 - cx1, cy2 - cy1
    if min(crop_w, crop_h, dw, dh, canvas_w, canvas_h) <= 0:
        return None

    plate_box = max(
        plate_boxes,
        key=lambda box: max(0.0, float(box[2] - box[0]))
        * max(0.0, float(box[3] - box[1])),
    )
    center_x = (float(plate_box[0]) + float(plate_box[2])) / 2.0
    center_y = (float(plate_box[1]) + float(plate_box[3])) / 2.0
    canvas_x = dx + (center_x - cx1) * dw / float(crop_w)
    canvas_y = dy + (center_y - cy1) * dh / float(crop_h)
    return [
        round(float(np.clip(canvas_x / canvas_w, 0.0, 1.0)), 6),
        round(float(np.clip(canvas_y / canvas_h, 0.0, 1.0)), 6),
    ]


def batch_relative_path(file_path: Path, output_dir: Path, fallback_dir: str) -> str:
    batch_root = output_dir.parent.resolve()
    try:
        return file_path.resolve().relative_to(batch_root).as_posix()
    except ValueError:
        return f"{fallback_dir}/{file_path.name}"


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


def resolve_studio_background(bg_style: str):
    """Load the requested background style, falling back cleanly to oem_white
    until additional background presets are implemented in background.py."""
    try:
        return render_cyclorama_background(style=bg_style)
    except Exception as e:
        print(f"[INFO] Background style '{bg_style}' not implemented yet ({e}); using 'oem_white'.")
        return render_cyclorama_background(style="oem_white")


def main():
    parser = argparse.ArgumentParser(description="Car Studio Image Pipeline")
    parser.add_argument("--input-dir", type=str, default=str(INPUT_DIR), help="Folder containing raw car images")
    parser.add_argument("--output-dir", type=str, default=str(DEFAULT_CARS_OUT_DIR), help="Output folder for studio images")
    parser.add_argument("--bg-style", type=str, default="oem_white", help="Selected studio background preset")
    parser.add_argument("--skip-catalog", action="store_true", help="Only render studio images without writing catalog JSONs")
    args, _ = parser.parse_known_args()

    in_dir = Path(args.input_dir)
    out_dir = Path(args.output_dir)
    catalog_json_path = out_dir / "catalog.json"
    report_json_path = out_dir / "pipeline_report.json"

    out_dir.mkdir(parents=True, exist_ok=True)
    if not in_dir.exists():
        print(f"Input directory does not exist: {in_dir}")
        return

    all_files = sorted(
        f for f in in_dir.iterdir()
        if f.is_file() and f.suffix.lower() in SUPPORTED_EXTS
    )
    if not all_files:
        print(f"No input photos found in {in_dir}")
        return

    existing_entries, processed_files, processed_hashes = (
        ([], set(), set()) if args.skip_catalog else load_existing_entries(out_dir)
    )

    new_files = []
    skipped_count = 0
    for f in all_files:
        f_hash = compute_file_hash(f)
        if not args.skip_catalog and (f.name in processed_files or f_hash in processed_hashes):
            skipped_count += 1
            print(f"[SKIP] Already generated -> {f.name}")
        else:
            new_files.append((f, f_hash))

    if not new_files:
        print(f"\nAll {skipped_count} photo(s) are already generated in {out_dir}. Nothing new to process!")
        if not args.skip_catalog:
            catalog_clean = [
                {k: v for k, v in item.items() if k not in {"source_file", "source_hash"}}
                for item in existing_entries
            ]
            catalog_json_path.write_text(json.dumps(catalog_clean, indent=2, ensure_ascii=False), encoding="utf-8")
        return

    print(
        f"\nSkipped {skipped_count} already-processed photo(s). "
        f"Processing {len(new_files)} new photo(s) [bg_style={args.bg_style}]..."
    )

    segmenter = CarSegmenter()
    aligner = GeometryAligner()
    relighter = StudioRelighter()
    plate_brander = PlateBrander()
    # [KOMENTUAR - INTERIOR] Ngarkimi i modelit të interiorit është çaktivizuar për shpejtësi:
    # interior_studio = InteriorStudioProcessor(segmenter)
    base_studio, is_glossy = resolve_studio_background(args.bg_style)

    next_index = len(existing_entries) + 1
    report = []

    for idx, (img_path, f_hash) in enumerate(new_files, start=1):
        t0 = time.time()
        print(f"[{idx}/{len(new_files)}] Processing {img_path.name}...")
        bgr = cv2.imread(str(img_path), cv2.IMREAD_COLOR)
        if bgr is None:
            continue
        orig_h, orig_w = bgr.shape[:2]

        alpha_raw = segmenter.get_car_alpha(bgr)

        # [KOMENTUAR - INTERIOR] Për momentin po ekzekutohet vetëm pipeline-i i jashtëm (Exterior),
        # sepse detektimi i interiorit po ngatërronte fotot e jashtme dhe po vononte procesimin:
        # depth_map = aligner.estimate_depth(bgr)
        # if interior_studio.is_interior_shot(bgr, alpha_raw, depth_map):
        #     print("  -> Detected INTERIOR shot; running full studio cabin & window pipeline...")
        #     final_img = interior_studio.process_interior(bgr, depth_map, base_studio)
        #     view_type = "interior"
        # else:

        alpha = clean_foreground_mask(alpha_raw)
        valid, coverage = is_valid_mask(alpha)
        if not valid:
            print(f"  [SKIP] Invalid mask ({coverage:.1%}) -> {img_path.name}")
            report.append({
                "file": img_path.name,
                "status": "SKIPPED",
                "reason": f"Invalid mask coverage ({coverage:.1%})",
            })
            continue

        # Depth map boshe për exterior (nuk përdoret nga relighter, kursen kohë në CPU)
        depth_map = np.zeros(alpha.shape, dtype=np.float32)

        bgr_clean = segmenter.decontaminate_edges(bgr, alpha)
        win_mask = segmenter.get_window_mask(bgr_clean, alpha)
        bgr_lvl, alpha_lvl, win_lvl, depth_lvl, view_type = aligner.normalize_orientation_and_tilt(
            bgr_clean, alpha, win_mask, depth_map, force_face_left=False
        )
        bgr_lit = relighter.relight_vehicle(bgr_lvl, alpha_lvl, depth_lvl, win_lvl)

        plate_branding_status = "not_applicable"
        if view_type in {"front_rear", "three_quarter"}:
            bgr_lit, plate_applied = plate_brander.brand_plate(bgr_lit, alpha_lvl, view_type)
            plate_branding_status = "applied" if plate_applied else "not_detected"
            if not plate_applied:
                print(f"  [WARN] No plate found to brand -> {img_path.name}")

        car_scaled, alpha_scaled, crop_box = crop_and_scale(bgr_lit, alpha_lvl, view_type)
        if car_scaled is None or alpha_scaled is None or crop_box is None:
            continue

        ch, cw = car_scaled.shape[:2]
        sx = (CANVAS_W - cw) // 2
        sy = max(0, int(CANVAS_H * FLOOR_LINE_RATIO) - ch)
        dst_box = (sx, sy, cw, ch)
        before_align = compute_before_css_alignment(
            orig_w,
            orig_h,
            crop_box,
            dst_box,
            CANVAS_W,
            CANVAS_H,
            rotation_deg=aligner.last_rotation_deg,
        )
        plate_box_norm = compute_plate_focus_norm(
            (
                plate_brander.last_plate_boxes
                if plate_branding_status == "applied"
                else []
            ),
            crop_box,
            dst_box,
            CANVAS_W,
            CANVAS_H,
        )
        report_metadata = {
            "input_rel": batch_relative_path(img_path, out_dir, "input"),
            "orig_w": orig_w,
            "orig_h": orig_h,
            "crop_box": list(crop_box),
            "crop_box_space": "geometry_aligned",
            "dst_box": list(dst_box),
            "canvas_w": CANVAS_W,
            "canvas_h": CANVAS_H,
            "before_align": before_align,
        }
        if plate_box_norm is not None:
            report_metadata["plate_box_norm"] = plate_box_norm

        final_img = composite_reflection_and_shadows(
            base_studio.copy(),
            car_scaled,
            alpha_scaled,
            sx,
            sy,
            glossy_floor=is_glossy,
        )

        if args.skip_catalog:
            webp_name = save_flat_webp(final_img, out_dir, f"{idx:02d}-{slugify(img_path.stem)}.webp")
            report_metadata["output_rel"] = batch_relative_path(
                out_dir / webp_name,
                out_dir,
                "output",
            )
            report.append({
                "file": img_path.name,
                "output": webp_name,
                "view_type": view_type,
                "angle": view_type,
                "bg_style": args.bg_style,
                "plate_branding": plate_branding_status,
                "status": "OK",
                **report_metadata,
            })
            print(f"  -> Saved {webp_name} ({view_type}) in {time.time() - t0:.2f}s")
            continue

        mock = MOCK_CARS[(next_index - 1) % len(MOCK_CARS)]
        car_id = f"{next_index:02d}-{slugify(mock['name'])}"
        next_index += 1

        webp_name = save_flat_webp(final_img, out_dir, f"{car_id}.webp")
        report_metadata["output_rel"] = batch_relative_path(
            out_dir / webp_name,
            out_dir,
            "output",
        )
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

        (out_dir / f"{car_id}.json").write_text(
            json.dumps(card_entry, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        existing_entries.append(card_entry)

        report.append({
            "car_id": car_id,
            "file": img_path.name,
            "output": url,
            "view_type": view_type,
            "angle": view_type,
            "bg_style": args.bg_style,
            "plate_branding": plate_branding_status,
            "status": "OK",
            **report_metadata,
        })
        print(f"  -> Saved {webp_name} & {car_id}.json ({view_type}) in {time.time() - t0:.2f}s")

    if not args.skip_catalog:
        catalog_clean = [
            {k: v for k, v in item.items() if k not in {"source_file", "source_hash"}}
            for item in existing_entries
        ]
        catalog_json_path.write_text(json.dumps(catalog_clean, indent=2, ensure_ascii=False), encoding="utf-8")
        report_json_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"\nFinished! Total cards in catalog: {len(catalog_clean)} (Skipped: {skipped_count}, Newly processed: {len(report)})")
    else:
        report_json_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"\nFinished preview batch! Generated {len(report)} photo(s) in {out_dir}")


if __name__ == "__main__":
    main()