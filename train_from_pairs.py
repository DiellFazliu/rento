import argparse
import hashlib
import os
import time
from pathlib import Path
import cv2
import numpy as np
import torch
import torch.nn as nn

BASE_DIR = Path(__file__).resolve().parent
PAIRS_DIR = BASE_DIR / "training_pairs"
CACHE_DIR = BASE_DIR / "training_cache"
MODEL_OUT = BASE_DIR / "studio_pipeline" / "trained_interior_model.pt"
PREVIEW_DIR = BASE_DIR / "training_previews"
TRAIN_SIZE = (384, 288)


class InteriorGlassNet(nn.Module):
    """Fast CPU-optimized multi-scale depthwise-separable network for sharp
    interior glass segmentation across landscape and portrait cabin shots."""

    def __init__(self, in_channels: int = 10):
        super().__init__()
        self.stem = nn.Sequential(
            nn.Conv2d(in_channels, 24, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(24),
            nn.ReLU(inplace=True),
        )
        self.branch1 = nn.Sequential(
            nn.Conv2d(24, 24, kernel_size=3, padding=1, groups=24, bias=False),
            nn.Conv2d(24, 20, kernel_size=1, bias=False),
            nn.BatchNorm2d(20),
            nn.ReLU(inplace=True),
        )
        self.branch2 = nn.Sequential(
            nn.Conv2d(24, 24, kernel_size=3, padding=2, dilation=2, groups=24, bias=False),
            nn.Conv2d(24, 20, kernel_size=1, bias=False),
            nn.BatchNorm2d(20),
            nn.ReLU(inplace=True),
        )
        self.head = nn.Sequential(
            nn.Conv2d(40, 20, kernel_size=1, bias=False),
            nn.BatchNorm2d(20),
            nn.ReLU(inplace=True),
            nn.Conv2d(20, 1, kernel_size=1),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.stem(x)
        multi = torch.cat([self.branch1(h), self.branch2(h)], dim=1)
        return self.head(multi)


def resize_max_side(img: np.ndarray, max_side: int = 768) -> np.ndarray:
    h, w = img.shape[:2]
    longest = max(h, w)
    if longest <= max_side:
        return img
    scale = max_side / float(longest)
    return cv2.resize(img, (int(round(w * scale)), int(round(h * scale))), interpolation=cv2.INTER_AREA)


def pair_cache_key(before_p: Path, after_p: Path) -> str:
    h = hashlib.sha1()
    for p in (before_p, after_p):
        st = p.stat()
        h.update(f"{p.name}:{st.st_size}:{int(st.st_mtime)}".encode())
    return h.hexdigest()[:16]


def find_before_after_pairs(pairs_dir: Path) -> list[tuple[Path, Path]]:
    supported_exts = {".webp", ".jpg", ".jpeg", ".png"}
    pairs = []

    for f in sorted(pairs_dir.iterdir()):
        if not f.is_file() or f.suffix.lower() not in supported_exts or "(" in f.stem:
            continue

        stem = f.stem.strip()
        candidate_stems = [
            f"{stem} (1)",
            f"{stem} ({stem})",
        ]

        matched_after = None
        for cand_stem in candidate_stems:
            for ext in [f.suffix, *supported_exts]:
                cand_path = pairs_dir / f"{cand_stem}{ext}"
                if cand_path.exists():
                    matched_after = cand_path
                    break
            if matched_after is not None:
                break

        if matched_after is not None:
            pairs.append((f, matched_after))
        else:
            print(f"[WARN] No matching after photo found for {f.name}")

    return pairs


def extract_ground_truth_mask(before_bgr: np.ndarray, after_path: Path) -> np.ndarray:
    """Extract exact window glass mask from either:
    1) Explicit RGBA transparent cutout After images,
    2) Pure-black cutout After images (e.g., transparent saved onto RGB 0,0,0), OR
    3) Neutral studio-grey filled After images.
    """
    after_raw = cv2.imread(str(after_path), cv2.IMREAD_UNCHANGED)
    if after_raw is None:
        raise ValueError(f"Could not read {after_path}")

    h, w = before_bgr.shape[:2]

    # Case A: Image has an explicit alpha channel (RGBA PNG/WEBP)
    if after_raw.ndim == 3 and after_raw.shape[2] == 4:
        alpha = after_raw[:, :, 3]
        if alpha.shape != (h, w):
            alpha = cv2.resize(alpha, (w, h), interpolation=cv2.INTER_NEAREST)
        if np.mean(alpha < 128) > 0.005:
            raw_mask = (alpha < 128).astype(np.uint8) * 255
            raw_mask[int(h * 0.66) :, :] = 0
            return raw_mask

    after_bgr = after_raw[:, :, :3] if (after_raw.ndim == 3 and after_raw.shape[2] == 4) else after_raw
    if after_bgr.shape != before_bgr.shape:
        after_bgr = cv2.resize(after_bgr, (w, h))

    diff = np.linalg.norm(before_bgr.astype(np.float32) - after_bgr.astype(np.float32), axis=2)
    after_lab = cv2.cvtColor(after_bgr, cv2.COLOR_BGR2LAB)
    after_l = after_lab[:, :, 0]
    after_chroma = np.hypot(
        after_lab[:, :, 1].astype(np.float32) - 128.0,
        after_lab[:, :, 2].astype(np.float32) - 128.0,
    )

    blur_l = cv2.GaussianBlur(after_l.astype(np.float32), (5, 5), 0)
    local_texture = np.abs(after_l.astype(np.float32) - blur_l)

    # Case B: Pure-black cutout (transparent WebP/PNG flattened onto black RGB)
    black_cutout = (diff > 18.0) & (after_l <= 10) & (after_chroma < 8.0) & (local_texture < 3.0)

    # Case C: Light studio-grey filled backdrop
    grey_studio = (diff > 14.0) & (after_l > 152) & (after_chroma < 14.0) & (local_texture < 6.0)

    raw_mask = (black_cutout | grey_studio).astype(np.uint8) * 255
    raw_mask[int(h * 0.66) :, :] = 0

    cleaned = cv2.morphologyEx(raw_mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8), iterations=1)
    cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8), iterations=1)

    contours, _ = cv2.findContours(cleaned, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    gt = np.zeros_like(cleaned)
    min_area = h * w * 0.0025
    for c in contours:
        if cv2.contourArea(c) >= min_area:
            cv2.drawContours(gt, [c], -1, 255, thickness=cv2.FILLED)
    return gt


def build_feature_tensor(bgr_img: np.ndarray, depth_map: np.ndarray, sam_prob: np.ndarray, size=TRAIN_SIZE) -> np.ndarray:
    tw, th = size
    bgr_r = cv2.resize(bgr_img, (tw, th), interpolation=cv2.INTER_AREA)
    lab_r = cv2.cvtColor(bgr_r, cv2.COLOR_BGR2LAB).astype(np.float32) / 255.0
    rgb_f = bgr_r.astype(np.float32) / 255.0
    depth_r = cv2.resize(depth_map.astype(np.float32), (tw, th), interpolation=cv2.INTER_LINEAR)
    d_min, d_max = float(depth_r.min()), float(depth_r.max())
    depth_n = (depth_r - d_min) / max(1e-5, d_max - d_min)
    sam_r = cv2.resize(sam_prob.astype(np.float32), (tw, th), interpolation=cv2.INTER_LINEAR)

    xs = np.linspace(0.0, 1.0, tw, dtype=np.float32)[None, :].repeat(th, axis=0)
    ys = np.linspace(0.0, 1.0, th, dtype=np.float32)[:, None].repeat(tw, axis=1)

    return np.stack(
        [
            rgb_f[:, :, 0], rgb_f[:, :, 1], rgb_f[:, :, 2],
            lab_r[:, :, 0], lab_r[:, :, 1], lab_r[:, :, 2],
            depth_n, sam_r, xs, ys,
        ],
        axis=0,
    ).astype(np.float32)


def augment_batch(x_b: torch.Tensor, y_b: torch.Tensor, epoch: int) -> tuple[torch.Tensor, torch.Tensor]:
    """Simulate portrait crops, vertical shifts, and lighting jitter so the
    model never relies on fixed Y coordinates or eats bright grey headliners."""
    if epoch % 2 == 0:
        x_b = torch.flip(x_b, dims=[3])
        y_b = torch.flip(y_b, dims=[3])

    if epoch % 3 == 0:
        _, _, h, w = x_b.shape
        crop_w = int(w * 0.68)
        x0 = int(torch.randint(0, w - crop_w + 1, (1,)).item())
        x_crop = x_b[:, :, :, x0 : x0 + crop_w]
        y_crop = y_b[:, :, :, x0 : x0 + crop_w]
        x_b = torch.nn.functional.interpolate(x_crop, size=(h, w), mode="bilinear", align_corners=False)
        y_b = torch.nn.functional.interpolate(y_crop, size=(h, w), mode="nearest")

    if epoch % 4 == 0:
        scale = 0.88 + 0.24 * float(torch.rand(1).item())
        x_b = x_b.clone()
        x_b[:, :4] = torch.clamp(x_b[:, :4] * scale, 0.0, 1.0)

    return x_b, y_b


def train():
    parser = argparse.ArgumentParser(description="Modular InteriorGlassNet Trainer")
    parser.add_argument("--extract-only", action="store_true", help="Only extract & cache new pairs without training")
    parser.add_argument("--finetune", action="store_true", help="Fast incremental fine-tune from existing trained_interior_model.pt")
    parser.add_argument("--limit", type=int, default=0, help="Max new pairs to extract in this run (0 = all)")
    parser.add_argument("--refresh", nargs="*", default=[], help="Specific pair stems to re-extract (e.g., --refresh 25 26)")
    parser.add_argument("--no-cool", action="store_true", help="Disable 50%% CPU thread cap & cooldown pauses")
    parser.add_argument("--epochs", type=int, default=0, help="Override epoch count (default: 80 for --finetune, 200 for full)")
    parser.add_argument("--previews", type=int, default=25, help="Max preview images to write (default: 25, 0 = none)")
    args = parser.parse_args()

    cool_mode = not args.no_cool
    from studio_pipeline.config import DEVICE
    from studio_pipeline.segmentation import CarSegmenter
    from studio_pipeline.geometry import GeometryAligner

    if cool_mode:
        safe_threads = max(2, (os.cpu_count() or 4) // 2)
        torch.set_num_threads(safe_threads)
        print(f"[Thermal Mode] Capped PyTorch CPU threads to {safe_threads} to keep laptop cool.")

    t0 = time.time()
    PAIRS_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)

    pairs = find_before_after_pairs(PAIRS_DIR)
    if not pairs:
        raise SystemExit(f"No Before/After pairs found in {PAIRS_DIR}.")

    refresh_set = set(args.refresh)
    for bp, ap in pairs:
        if bp.stem in refresh_set:
            cf = CACHE_DIR / f"{pair_cache_key(bp, ap)}.npz"
            if cf.exists():
                cf.unlink()
                print(f"[Refresh] Cleared stale cache for {bp.name}")

    uncached = [
        (bp, ap) for bp, ap in pairs
        if not (CACHE_DIR / f"{pair_cache_key(bp, ap)}.npz").exists()
    ]
    print(f"Found {len(pairs)} pairs ({len(pairs) - len(uncached)} cached, {len(uncached)} new).")

    if uncached:
        to_extract = uncached[: args.limit] if args.limit > 0 else uncached
        print(f"Extracting {len(to_extract)} new pair(s) into {CACHE_DIR.name}/...")
        segmenter = CarSegmenter()
        aligner = GeometryAligner()

        for idx, (before_p, after_p) in enumerate(to_extract, start=1):
            t_item = time.time()
            key = pair_cache_key(before_p, after_p)
            cache_file = CACHE_DIR / f"{key}.npz"

            before_bgr = resize_max_side(cv2.imread(str(before_p), cv2.IMREAD_COLOR), max_side=768)
            gt_mask = extract_ground_truth_mask(before_bgr, after_p)
            depth = aligner.estimate_depth(before_bgr)
            sam_prob = segmenter.get_interior_window_proposal(before_bgr, depth)

            feat = build_feature_tensor(before_bgr, depth, sam_prob, size=TRAIN_SIZE)
            gt_r = cv2.resize((gt_mask > 127).astype(np.float32), TRAIN_SIZE, interpolation=cv2.INTER_NEAREST)
            cov_pct = float(np.mean(gt_r > 0.5)) * 100.0
            if cov_pct < 0.5:
                print(f"  [{idx}/{len(to_extract)}] {before_p.name} SKIPPED (GT glass = {cov_pct:.1f}% — check if exterior or swapped)")
                continue

            np.savez_compressed(cache_file, feat=feat, gt_r=gt_r)
            print(f"  [{idx}/{len(to_extract)}] {before_p.name} cached in {time.time() - t_item:.1f}s | GT glass = {cov_pct:.1f}%")
            if cool_mode and idx < len(to_extract):
                time.sleep(1.2)

        del segmenter, aligner

    if args.extract_only:
        remaining = sum(1 for bp, ap in pairs if not (CACHE_DIR / f"{pair_cache_key(bp, ap)}.npz").exists())
        print(f"\nExtraction batch complete in {time.time() - t0:.1f}s! Remaining uncached pairs: {remaining}")
        return

    tw, th = TRAIN_SIZE
    X_list, Y_list, meta = [], [], []
    for before_p, after_p in pairs:
        cache_file = CACHE_DIR / f"{pair_cache_key(before_p, after_p)}.npz"
        if not cache_file.exists():
            continue
        data = np.load(cache_file)
        feat = data["feat"]
        gt_r = data["gt_r"]
        if feat.shape[1:] != (th, tw):
            feat = np.stack(
                [cv2.resize(c, (tw, th), interpolation=cv2.INTER_CUBIC) for c in feat],
                axis=0,
            )
            gt_r = cv2.resize(gt_r, (tw, th), interpolation=cv2.INTER_NEAREST)
        X_list.append(feat)
        Y_list.append(gt_r[None, ...])
        meta.append((before_p.stem, before_p, gt_r))

    if not X_list:
        raise SystemExit("No valid cached pairs available for training.")

    X = torch.tensor(np.stack(X_list), dtype=torch.float32, device=DEVICE).to(memory_format=torch.channels_last)
    Y = torch.tensor(np.stack(Y_list), dtype=torch.float32, device=DEVICE)

    model = InteriorGlassNet(in_channels=10).to(DEVICE).to(memory_format=torch.channels_last)
    resumed = False
    if args.finetune and MODEL_OUT.exists():
        try:
            model.load_state_dict(torch.load(MODEL_OUT, map_location=DEVICE, weights_only=True))
            resumed = True
            print(f"[Incremental Fine-Tune] Loaded existing {MODEL_OUT.name} weights.")
        except Exception:
            pass

    epochs = args.epochs if args.epochs > 0 else (80 if resumed else 200)
    lr = 1.8e-3 if resumed else 4e-3
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=2e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=1.5e-4)
    bce = nn.BCEWithLogitsLoss(pos_weight=torch.tensor([1.35], device=DEVICE))

    batch_size = min(16, len(X))
    t_train = time.time()
    best_iou = 0.0
    print(f"\nTraining InteriorGlassNet on {len(X)} pairs ({tw}x{th}, batch={batch_size}, {epochs} epochs)...")

    for epoch in range(1, epochs + 1):
        model.train()
        perm = torch.randperm(len(X), device=DEVICE)
        epoch_loss = 0.0
        steps = 0

        for start in range(0, len(X), batch_size):
            idx_b = perm[start : start + batch_size]
            x_in, y_in = augment_batch(X[idx_b], Y[idx_b], epoch)

            optimizer.zero_grad(set_to_none=True)
            logits = model(x_in)
            probs = torch.sigmoid(logits)

            inter = (probs * y_in).sum(dim=(1, 2, 3))
            union = (probs + y_in - probs * y_in).sum(dim=(1, 2, 3)) + 1e-5
            dice_loss = 1.0 - (inter / union).mean()
            loss = bce(logits, y_in) + 1.5 * dice_loss

            loss.backward()
            optimizer.step()
            epoch_loss += loss.item()
            steps += 1

        scheduler.step()

        if epoch % 20 == 0 or epoch == 1 or epoch == epochs:
            model.eval()
            with torch.no_grad():
                pred = (torch.sigmoid(model(X)) > 0.52).float()
                per_img_iou = (pred * Y).sum(dim=(1, 2, 3)) / ((pred + Y - pred * Y).sum(dim=(1, 2, 3)) + 1e-5)
                mean_iou = per_img_iou.mean().item()
                if mean_iou >= best_iou:
                    best_iou = mean_iou
                    torch.save(model.state_dict(), MODEL_OUT)
            print(f"  Epoch {epoch:03d}/{epochs} | Loss: {epoch_loss / max(1, steps):.4f} | Mean IoU: {mean_iou:.1%} (Best: {best_iou:.1%}) [{time.time() - t_train:.1f}s]")

    model.load_state_dict(torch.load(MODEL_OUT, map_location=DEVICE, weights_only=True))
    model.eval()
    with torch.no_grad():
        probs_np = torch.sigmoid(model(X)).cpu().numpy()[:, 0]

    preview_items = meta[-args.previews :] if args.previews > 0 else []
    for idx_offset, (stem, before_p, gt_r) in enumerate(preview_items):
        idx = len(meta) - len(preview_items) + idx_offset
        before_bgr = resize_max_side(cv2.imread(str(before_p), cv2.IMREAD_COLOR), max_side=768)
        h, w = before_bgr.shape[:2]
        # Bicubic probability upsampling before thresholding eliminates long pixel staircases
        prob_full = cv2.resize(probs_np[idx], (w, h), interpolation=cv2.INTER_CUBIC)
        pred_full = (prob_full > 0.52).astype(np.uint8) * 255
        gt_full = cv2.resize((gt_r * 255).astype(np.uint8), (w, h), interpolation=cv2.INTER_NEAREST)

        vis = before_bgr.copy()
        vis[pred_full > 127] = (vis[pred_full > 127] * 0.4 + np.array([0, 220, 0]) * 0.6).astype(np.uint8)
        gt_contours, _ = cv2.findContours(gt_full, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(vis, gt_contours, -1, (255, 80, 0), 2)
        cv2.imwrite(str(PREVIEW_DIR / f"{stem}_learned_mask.png"), vis)

    print(f"\nFinished in {time.time() - t0:.1f}s total! Best IoU: {best_iou:.1%} -> {MODEL_OUT}")


if __name__ == "__main__":
    train()