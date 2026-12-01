# Rento — AI Automotive Studio & Rental Marketplace

**Rento** është një platformë e integruar që kombinon një **AI Automotive Photography Studio** (në Python) me një **Marketplace modern për vetura me qira** (në Next.js). Projekti automatizon të gjithë zinxhirin e përpunimit të fotografive të veturave—nga segmentimi i karrocerisë dhe xhamave, ribrandimi/mbrojtja e targave, harmonizimi i ndriçimit dhe gjenerimi i hijeve fizike, deri te publikimi direkt në katalogun web me krahasim interaktiv **Para / Pas (1:1)**.

---

## Stack-u Teknologjik & Libraritë Kryesore

### 1. Computer Vision & Deep Learning Pipeline (Python)
Pipeline-i kryesor (`run_pipeline.py` & `studio_pipeline/`) është ndërtuar mbi ekosistemin **PyTorch** dhe kombinon disa modele të specializuara të inteligjencës artificiale për të arritur cilësi showroom-i:

| Moduli / Funksioni | Libraritë & Modelet e Përdorura | Roli Teknik në Pipeline |
| :--- | :--- | :--- |
| **Segmentimi i Eksterierit & Xhamave** | `PyTorch`, `Transformers`, **BiRefNet Lite**, **SAM 2** (Segment Anything Model 2), **ViTMatte** | **BiRefNet Lite** izolon siluetën e veturës nga sfondi i rrugës; **SAM 2** segmenton xhamat dhe pasqyrat; **ViTMatte** (kur disponohet CUDA) kryen *alpha matting* në nivel sub-piksel për skaje të pastra pa mbetje sfondi. |
| **Gjeometria & Orientimi 3D** | `OpenCV`, `NumPy`, `SciPy` | Klasifikon këndin e fotografisë (`front`, `rear`, `side`, `three-quarter`), llogarit pjerrësinë e horizontit dhe nivelon perspektivën e kamerës para kompozimit. |
| **Plate Rebranding & Privatësia** | `ONNX Runtime` (`open-image-models[onnx]`), `OpenCV` | Detekton automatikisht koordinatat e targës dhe mbajtëses së saj; projekton mbishkrimin/maskën e ribrandimit ose turbullimin e privatësisë sipas këndit të parakolpit dhe eksporton `plate_box_norm`. |
| **Relighting & Harmonizimi** | `OpenCV`, `NumPy`, `Pillow` | Balancon ekspozimin, temperaturën e ngjyrave, kontrastin e karrocerisë dhe tejdukshmërinë e xhamave që vetura të përshtatet natyrshëm me dritën e studios. |
| **Background Replacement & Hije** | `Pillow`, `OpenCV`, `NumPy` | Zëvendëson sfondin origjinal me kanavaca studioje 1600×1000 (`oem_white`, `concrete`, `obsidian`, `taupe`, `cobble`), gjeneron **Contact Shadows** (Ambient Occlusion nën goma) dhe pasqyrim të butë në dysheme. |
| **Interieri & Xhamat (Eksperimentale)** | `PyTorch` (**InteriorGlassNet**), `OpenCV` | Rrjet neuronal i dedikuar (`train_from_pairs.py`, `auto_tune_interior.py`) që trajnohet mbi çifte fotografish të brendshme për të pastruar pamjen jashtë xhamave të kabinës. |

### 2. Frontend & API Orchestration (`marketplace-ui/`)
* **Framework:** Next.js (App Router), React, TypeScript
* **Stilizimi & UI:** Tailwind CSS (dizajn minimalist i fokusuar te prezantimi vizual dhe krahasimet 1:1)
* **Procesimi Asinkron:** Next.js API Routes (`POST /api/studio/process`) që ekzekutojnë `run_pipeline.py` përmes `child_process`, gjenerojnë parapamje në kohë reale dhe sinkronizojnë koordinatat gjeometrike (`before_align`) për slider-in e krahasimit.

---

## Arkitektura e Pipeline-it të Imazheve (`studio_pipeline/`)

```text
Fotoja Burimore (.jpg / .png / .webp)
       │
       ├──► 1. segmentation.py   ──► BiRefNet Lite + SAM 2 + ViTMatte (Maska e karrocerisë & xhamave)
       ├──► 2. geometry.py       ──► Detektimi i këndit & nivelimi i horizontit
       ├──► 3. plate_branding.py ──► Detektimi ONNX i targës + ribrandim / anonimizim
       ├──► 4. relighting.py     ──► Korrigjimi i dritës, reflektimeve dhe tonit të xhamave
       ├──► 5. background.py     ──► Vendosja në kanavacën 1600×1000 (OEM White, Concrete, Obsidian, etj.)
       └──► 6. shadows.py        ──► Gjenerimi i hijes së kontaktit & reflektimit në dysheme
                  │
                  ▼
     Rezultati Studio (.webp) + pipeline_report.json (metadatat 1:1 për Showcase)
```

### Përputhja Gjeometrike 1:1 (`pipeline_report.json`)
Për çdo fotografi të përpunuar, pipeline-i gjeneron një raport JSON që garanton që në faqen `/showcase`, fotoja origjinale dhe ajo e studios të puthiten në të njëjtën shkallë dhe pozicion:
* **`before_align`:** Përmban `scale`, `translateX`, `translateY` dhe `rotate` për të sinkronizuar kornizën burimore me kanavacën `16:10`.
* **`plate_box_norm`:** Koordinatat e normalizuara të targës së zbuluar, të cilat përdoren nga komponenti i **Zoom 3x** për të fokusuar automatikisht te targa, xhamat dhe rrotat.

---

## Struktura e Projektit

```text
rento/
├── run_pipeline.py                  # Pika hyrëse (CLI) e pipeline-it Python
├── requirements.txt                 # Varësitë Python (PyTorch, Transformers, OpenCV, ONNX)
├── train_from_pairs.py              # Trajnimi i InteriorGlassNet për pamjet e brendshme
├── auto_tune_interior.py            # Optimizimi automatik i parametrave të xhamave
├── studio_pipeline/                 # Modulet kryesore të Computer Vision
│   ├── segmentation.py
│   ├── geometry.py
│   ├── plate_branding.py
│   ├── relighting.py
│   ├── background.py
│   └── shadows.py
├── tests/                           # Unit tests për gjeometrinë, targat dhe hijet
└── marketplace-ui/                  # Aplikacioni Web (Next.js + TypeScript)
    ├── app/
    │   ├── page.tsx                 # Katalogu kryesor i veturave
    │   ├── cars/[id]/               # Detajet e veturës & Checkout
    │   ├── showcase/                # Krahasimi interaktiv Para/Pas + Zoom 3x
    │   ├── studio/upload/           # Ngarkimi, gjenerimi AI dhe publikimi në katalog
    │   ├── compare/                 # Krahasimi krah për krah i specifikave
    │   └── map/                     # Harta interaktive e lokacioneve
    └── public/cars/                 # Katalogu i publikuar (car.json, studio & before/)
```

---

## Instalimi dhe Ekzekutimi Lokal

### Kërkesat Paraprake
* **Python 3.10+** me **PyTorch** (rekomandohet NVIDIA GPU me **CUDA** për ekzekutim të shpejtë të BiRefNet, SAM 2 dhe ViTMatte; funksionon edhe në CPU).
* **Node.js 20.9+** dhe **npm**.

### 1. Konfigurimi i Mjedisit Python (AI Studio)
Nga folderi rrënjë i repository-t:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

### 2. Nisja e Aplikacionit Web (`marketplace-ui`)
```powershell
Set-Location marketplace-ui
npm ci
$env:PYTHON_BIN = (Resolve-Path ..\.venv\Scripts\python.exe).Path
npm run dev
```
Aplikacioni hapet në **[http://localhost:3000](http://localhost:3000)**. Variabla `PYTHON_BIN` siguron që API-ja e Next.js të thërrasë saktësisht virtual environment-in ku janë instaluar libraritë e ML.

---

## Përdorimi i Pipeline-it nga Terminali (CLI)

Për të përpunuar fotografi në masë direkt me Python (pa ndërfaqen web):

```powershell
python run_pipeline.py --input-dir input --output-dir output --bg-style oem_white
```

**Parametrat kryesorë:**
* `--input-dir`: Direktoria me imazhet origjinale (`.jpg`, `.jpeg`, `.png`, `.webp`).
* `--output-dir`: Direktoria ku ruhen imazhet e studios dhe `pipeline_report.json`.
* `--bg-style`: Stili i sfondit (`oem_white`, `concrete`, `obsidian`, `taupe`, `cobble`).
* `--skip-catalog`: Gjeneron vetëm imazhet e përpunuara dhe raportin JSON pa krijuar hyrje në katalogun e UI-së.

### Trajnimi i Modelit të Interierit (Eksperimentale)
```powershell
python train_from_pairs.py --epochs 30 --previews
python auto_tune_interior.py
```
Përdor çiftet e fotografive në `training_pairs/` për të trajnuar `InteriorGlassNet` dhe ruan peshat e modelit në `studio_pipeline/trained_interior_model.pt`.

---

## Testimi dhe Validimi

```powershell
# Testet e pipeline-it Python (segmentimi, gjeometria, targat, hijet)
python -m unittest discover -s tests -v

# Kontrollet e tipave dhe build-it në Next.js
Set-Location marketplace-ui
npx tsc --noEmit
npm run lint
npm run build
```