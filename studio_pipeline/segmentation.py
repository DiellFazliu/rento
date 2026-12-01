import cv2
import torch
import numpy as np
from PIL import Image
from torchvision import transforms
from transformers import (
    AutoModelForImageSegmentation,
    # [KOMENTUAR - INTERIOR] Aktivizo kur të duash detektimin e dritareve për interior:
    # AutoModelForZeroShotObjectDetection,
    # AutoProcessor,
    VitMatteForImageMatting,
    VitMatteImageProcessor,
    Sam2Processor,
    Sam2Model,
)
from .config import (
    DEVICE,
    DTYPE,
    BIREFNET_MODEL_ID,
    BIREFNET_INPUT_SIZE,
    VITMATTE_MODEL_ID,
    SAM2_MODEL_ID,
)


class CarSegmenter:
    def __init__(self, enable_interior: bool = False):
        print(f"[Stage 1 & 2] Loading {BIREFNET_MODEL_ID} ({BIREFNET_INPUT_SIZE}px) on {DEVICE}...")
        self.birefnet = AutoModelForImageSegmentation.from_pretrained(
            BIREFNET_MODEL_ID, trust_remote_code=True
        ).to(DEVICE, dtype=DTYPE).eval()

        self.biref_transform = transforms.Compose([
            transforms.Resize((BIREFNET_INPUT_SIZE, BIREFNET_INPUT_SIZE)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ])

        self.use_vitmatte = DEVICE == "cuda"
        if self.use_vitmatte:
            self.matte_processor = VitMatteImageProcessor.from_pretrained(VITMATTE_MODEL_ID)
            self.vitmatte = VitMatteForImageMatting.from_pretrained(
                VITMATTE_MODEL_ID
            ).to(DEVICE, dtype=DTYPE).eval()

        try:
            self.sam2_processor = Sam2Processor.from_pretrained(SAM2_MODEL_ID)
            self.sam2 = Sam2Model.from_pretrained(SAM2_MODEL_ID).to(DEVICE, dtype=DTYPE).eval()
            self.has_sam2 = True
        except Exception as e:
            print(f"   Warning: SAM 2 unavailable ({e}), skipping glass mask.")
            self.has_sam2 = False

        # [KOMENTUAR - INTERIOR] Grounding DINO përdoret vetëm për dritaret e interiorit
        # dhe ngarkimi i tij në CPU merrte shumë kohë + RAM shtesë:
        self.has_gdino = False
        # if enable_interior:
        #     self.gdino_id = "IDEA-Research/grounding-dino-base"
        #     try:
        #         self.gdino_processor = AutoProcessor.from_pretrained(self.gdino_id)
        #         self.gdino = AutoModelForZeroShotObjectDetection.from_pretrained(self.gdino_id).to(DEVICE).eval()
        #         self.has_gdino = True
        #     except Exception as e:
        #         print(f"   Warning: Grounding DINO unavailable ({e}), using depth-zone seeds.")
        #         self.has_gdino = False

    @torch.inference_mode()
    def get_car_alpha(self, bgr_img: np.ndarray) -> np.ndarray:
        """Returns high-precision [0..255] uint8 alpha matte."""
        h, w = bgr_img.shape[:2]

        max_dim = max(h, w)
        if max_dim > 1920:
            scale = 1920.0 / max_dim
            inf_bgr = cv2.resize(bgr_img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
        else:
            inf_bgr = bgr_img

        rgb_pil = Image.fromarray(cv2.cvtColor(inf_bgr, cv2.COLOR_BGR2RGB))

        inp = self.biref_transform(rgb_pil).unsqueeze(0).to(DEVICE, dtype=DTYPE)
        preds = self.birefnet(inp)[-1].sigmoid().cpu().float()
        soft_mask = preds[0].squeeze().numpy()
        soft_resized = cv2.resize(soft_mask, (w, h), interpolation=cv2.INTER_LINEAR)

        binary = (soft_resized > 0.5).astype(np.uint8)
        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
        if num_labels > 1:
            largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
            component_mask = (labels == largest).astype(np.uint8)
        else:
            component_mask = binary

        if not np.any(component_mask):
            return np.zeros((h, w), dtype=np.uint8)

        keep_zone = cv2.dilate(component_mask, np.ones((11, 11), np.uint8), iterations=1)
        clean_soft = soft_resized * keep_zone.astype(np.float32)

        if self.use_vitmatte:
            k_erode = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
            k_dilate = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
            fg = cv2.erode(component_mask, k_erode, iterations=1)
            bg = 1 - cv2.dilate(component_mask, k_dilate, iterations=1)
            trimap = np.full((h, w), 128, dtype=np.uint8)
            trimap[fg == 1] = 255
            trimap[bg == 1] = 0

            ys, xs = np.where(component_mask > 0)
            pad = 24
            x1, y1 = max(0, xs.min() - pad), max(0, ys.min() - pad)
            x2, y2 = min(w, xs.max() + pad), min(h, ys.max() + pad)

            full_rgb = Image.fromarray(cv2.cvtColor(bgr_img, cv2.COLOR_BGR2RGB))
            crop_rgb = full_rgb.crop((x1, y1, x2, y2))
            crop_tri = Image.fromarray(trimap[y1:y2, x1:x2])

            inputs = self.matte_processor(images=crop_rgb, trimaps=crop_tri, return_tensors="pt").to(
                DEVICE, dtype=DTYPE
            )
            alpha_crop = self.vitmatte(**inputs).alphas[0, 0].cpu().float().numpy()
            alpha_crop = cv2.resize(alpha_crop, (x2 - x1, y2 - y1), interpolation=cv2.INTER_LINEAR)

            full_alpha = np.zeros((h, w), dtype=np.float32)
            full_alpha[y1:y2, x1:x2] = np.clip(alpha_crop, 0.0, 1.0)
            return (full_alpha * 255.0).astype(np.uint8)

        refined = np.clip((clean_soft - 0.15) / 0.75, 0.0, 1.0)
        refined = cv2.GaussianBlur(refined, (0, 0), 0.9)
        return (np.clip(refined, 0.0, 1.0) * 255.0).astype(np.uint8)

    @torch.inference_mode()
    def get_window_mask(self, bgr_img: np.ndarray, car_alpha: np.ndarray) -> np.ndarray:
        """Segments windshield and side windows on exterior shots using SAM 2."""
        h, w = bgr_img.shape[:2]
        ys, xs = np.where(car_alpha > 128)
        if len(xs) == 0 or not self.has_sam2:
            return np.zeros((h, w), dtype=np.uint8)

        x1, y1, x2, y2 = xs.min(), ys.min(), xs.max(), ys.max()
        car_w, car_h = x2 - x1, y2 - y1

        crop_bgr = bgr_img[y1:y2, x1:x2]
        rgb_crop = Image.fromarray(cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2RGB))

        sample_pts = [
            [int(car_w * 0.42), int(car_h * 0.26)],
            [int(car_w * 0.58), int(car_h * 0.26)],
            [int(car_w * 0.50), int(car_h * 0.32)],
        ]
        inputs = self.sam2_processor(
            images=rgb_crop,
            input_points=[[sample_pts]],
            input_labels=[[[1, 1, 1]]],
            return_tensors="pt",
        ).to(DEVICE)

        outputs = self.sam2(**inputs)
        masks = self.sam2_processor.post_process_masks(
            outputs.pred_masks.cpu(),
            inputs["original_sizes"].cpu(),
        )[0]

        win_crop = masks[0, 1].numpy().astype(np.uint8) * 255
        full_win = np.zeros((h, w), dtype=np.uint8)
        full_win[y1:y2, x1:x2] = win_crop

        full_win = cv2.bitwise_and(full_win, (car_alpha > 200).astype(np.uint8) * 255)
        full_win[int(y1 + car_h * 0.52) :, :] = 0
        return cv2.GaussianBlur(full_win, (0, 0), 2.0)

    # [KOMENTUAR - INTERIOR] Kjo metodë përdoret vetëm për dritaret e fotove të brendshme (interior):
    # @torch.inference_mode()
    # def get_interior_window_proposal(self, bgr_img: np.ndarray, depth_map: np.ndarray) -> np.ndarray:
    #     """Zero-shot Grounding DINO window detection -> full-res SAM 2 probability map.
    #     Finds windshields and dark/shaded side windows without brightness heuristics."""
    #     h, w = bgr_img.shape[:2]
    #     if not getattr(self, "has_sam2", False):
    #         return np.zeros((h, w), dtype=np.float32)
    #
    #     rgb_pil = Image.fromarray(cv2.cvtColor(bgr_img, cv2.COLOR_BGR2RGB))
    #     valid_boxes = []
    #
    #     if getattr(self, "has_gdino", False):
    #         prompt = "car windshield . side window . rear window ."
    #         gd_inputs = self.gdino_processor(images=rgb_pil, text=prompt, return_tensors="pt").to(DEVICE)
    #         gd_out = self.gdino(**gd_inputs)
    #         results = self.gdino_processor.post_process_grounded_object_detection(
    #             gd_out,
    #             gd_inputs.input_ids,
    #             threshold=0.25,
    #             text_threshold=0.24,
    #             target_sizes=[(h, w)],
    #         )[0]
    #
    #         for box in results["boxes"].cpu().numpy():
    #             x1, y1, x2, y2 = [float(v) for v in box]
    #             area_ratio = ((x2 - x1) * (y2 - y1)) / float(h * w)
    #             if 0.003 <= area_ratio <= 0.65 and y1 < h * 0.62:
    #                 valid_boxes.append([x1, y1, x2, y2])
    #
    #     prob_accum = np.zeros((h, w), dtype=np.float32)
    #
    #     # Primary: SAM 2 segmented from Grounding DINO semantic window boxes
    #     if valid_boxes:
    #         sam_inputs = self.sam2_processor(
    #             images=rgb_pil,
    #             input_boxes=[valid_boxes],
    #             return_tensors="pt",
    #         ).to(DEVICE)
    #         sam_out = self.sam2(**sam_inputs)
    #         masks = self.sam2_processor.post_process_masks(
    #             sam_out.pred_masks, sam_inputs["original_sizes"].cpu()
    #         )[0]
    #         arr = masks.detach().float().cpu().numpy()
    #         for box_masks in arr:
    #             logits = box_masks[0]
    #             if logits.shape != (h, w):
    #                 logits = cv2.resize(logits, (w, h), interpolation=cv2.INTER_CUBIC)
    #             prob = 1.0 / (1.0 + np.exp(-np.clip(logits, -12.0, 12.0)))
    #             if 0.003 <= float(np.mean(prob > 0.5)) <= 0.50:
    #                 prob_accum = np.maximum(prob_accum, prob)
    #
    #     # Fallback: depth-guided multi-zone seeds if Grounding DINO found 0 boxes
    #     if float(np.max(prob_accum)) < 0.5:
    #         gray = cv2.cvtColor(bgr_img, cv2.COLOR_BGR2GRAY)
    #         depth_thresh = float(np.percentile(depth_map, 60))
    #         seeds = []
    #         for zx in [0.06, 0.12, 0.35, 0.50, 0.65, 0.88, 0.94]:
    #             best_pt, best_score = None, -1e9
    #             for zy in [0.28, 0.38, 0.45]:
    #                 px, py = int(w * zx), int(h * zy)
    #                 if depth_map[py, px] < depth_thresh and gray[py, px] > 75:
    #                     score = float(gray[py, px]) - float(depth_map[py, px]) * 120.0
    #                     if score > best_score:
    #                         best_score, best_pt = score, [px, py]
    #             if best_pt is not None:
    #                 seeds.append(best_pt)
    #
    #         if seeds:
    #             neg_pts = [
    #                 [int(w * 0.50), int(h * 0.08)],
    #                 [int(w * 0.20), int(h * 0.78)],
    #                 [int(w * 0.50), int(h * 0.78)],
    #                 [int(w * 0.80), int(h * 0.78)],
    #             ]
    #             sam_inputs = self.sam2_processor(
    #                 images=rgb_pil,
    #                 input_points=[[[pt] + neg_pts for pt in seeds]],
    #                 input_labels=[[[1] + [0] * len(neg_pts) for _ in seeds]],
    #                 return_tensors="pt",
    #             ).to(DEVICE)
    #             sam_out = self.sam2(**sam_inputs)
    #             masks = self.sam2_processor.post_process_masks(
    #                 sam_out.pred_masks, sam_inputs["original_sizes"].cpu()
    #             )[0]
    #             arr = masks.detach().float().cpu().numpy()
    #             arr = arr.reshape(-1, arr.shape[-2], arr.shape[-1])
    #             for logits in arr:
    #                 if logits.shape != (h, w):
    #                     logits = cv2.resize(logits, (w, h), interpolation=cv2.INTER_CUBIC)
    #                 prob = 1.0 / (1.0 + np.exp(-np.clip(logits, -12.0, 12.0)))
    #                 if 0.003 <= float(np.mean(prob > 0.5)) <= 0.45:
    #                     prob_accum = np.maximum(prob_accum, prob)
    #
    #     return prob_accum

    def decontaminate_edges(self, bgr_img: np.ndarray, alpha: np.ndarray) -> np.ndarray:
        img_f = bgr_img.astype(np.float32)
        eroded = cv2.erode(alpha, np.ones((5, 5), np.uint8), iterations=1)
        edge_band = (alpha > 10) & (eroded < 240)
        if not np.any(edge_band):
            return bgr_img

        solid_mask = (eroded >= 240).astype(np.uint8) * 255
        inpainted = cv2.inpaint(bgr_img, 255 - solid_mask, inpaintRadius=2, flags=cv2.INPAINT_TELEA)
        img_f[edge_band] = inpainted.astype(np.float32)[edge_band]
        return np.clip(img_f, 0, 255).astype(np.uint8)