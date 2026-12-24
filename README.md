# Computer Vision Inspection Demo

A browser-based material-inspection demo: it segments objects on a tray, classifies each one by **colour, size and shape**, computes batch **purity** against an adjustable pass gate, and tests how stable the result is under **changing lighting**.

It is a public, anonymised recreation of an edge-inspection system I built as a Forward Deployed Engineer Intern — a Raspberry Pi (Sony IMX477 camera) classifying materials by colour/size/shape/purity with an HSV+LAB colour-fusion algorithm, a Flask MJPEG backend, a React dashboard and PostgreSQL logging.

> **Demo-data disclaimer:** this app runs entirely in the browser on generated sample scenes or images you upload. No camera or Raspberry Pi is connected, no client data is used, and nothing is uploaded to a server. Results on arbitrary photos are estimates: the pipeline assumes objects on a fairly uniform tray background. Sample-scene accuracy below is measured against generated ground truth, not real material.

<!-- TODO: add screenshots here, e.g. docs/screenshots/inspect.png and docs/screenshots/lighting.png -->

## Features

- **4 generated sample scenes** (mostly pure, mixed, contaminated, varied shapes & sizes) rendered pixel-by-pixel in code, each with known ground truth: object counts, colour composition and true purity.
- **Real in-browser analysis** on canvas pixel data — no hard-coded results:
  - Segmentation by per-pixel ΔE (LAB colour distance) from the estimated tray colour, thresholded with Otsu's method.
  - 4-connected component labelling with bounding boxes and numbered overlays.
  - **HSV+LAB colour fusion**: tray white-balance, then palette scoring on hue distance + perceptual ΔE.
  - Size class from pixel area; shape class from aspect ratio + circularity (4πA/P²).
  - Area-weighted purity vs an adjustable pass gate, colour composition, per-object table.
  - Detected-vs-ground-truth scoring for sample scenes.
- **Upload your own image** (drag & drop or picker) with type/size validation and automatic downscaling for performance.
- **Lighting-robustness test**: re-runs the pipeline under dim/bright/overexposed and warm/cool illuminant shifts and charts detected purity vs truth.
- **Inspection history** persisted in `localStorage` (seeded demo rows are labelled), with pass-rate / purity / processing-time stats and reset.
- **Pipeline & mask view**, plus an in-app About/Architecture page with a 60-second demo script.

## Measured results (generated scenes)

| Scene | Objects found | Colour | Shape | Size | Detected purity | True purity |
|---|---|---|---|---|---|---|
| Mostly pure | 40/40 | 100% | 100% | 100% | 90.4% | 90.4% |
| Mixed | 48/48 | 100% | 100% | 100% | 62.9% | 62.9% |
| Contaminated | 44/44 | 100% | 100% | 100% | 52.9% | 52.9% |
| Varied shapes & sizes | 36/36 | 100% | 100% | 100% | 75.6% | 75.6% |

Lighting test on the mostly-pure scene: detected purity held at **90.4%** (true 90.4%) across 55% dim, 75% dim, reference, 125% bright, 150% overexposed, warm cast and cool cast, with 100% colour accuracy and 40/40 objects found in every condition.

These numbers are on synthetic scenes with hard edges and a uniform tray — they validate the pipeline logic, not real-world material performance.

## Architecture

```mermaid
flowchart LR
  A[Sample scene generator<br/>or uploaded image] --> B[Segmentation<br/>ΔE from tray + Otsu]
  B --> C[Connected components]
  C --> D[Per-object features<br/>mean colour, area, circularity]
  D --> E[HSV+LAB colour fusion<br/>+ tray white-balance]
  E --> F[Size / shape classes]
  F --> G[Purity + pass/fail verdict]
  G --> H[React UI overlays]
  G --> I[localStorage history]
```

The original edge system maps onto this as: Pi camera → generated/uploaded image; Python/OpenCV → TypeScript canvas pipeline in `src/lib/`; Flask MJPEG → not needed in-browser; React dashboard → this UI; PostgreSQL log → `localStorage` history. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it locally

```bash
npm install
npm run dev      # start the dev server
npm test         # 16 unit tests (colour, segmentation, pipeline, lighting)
npm run build    # type-check + production build
npm run preview  # preview the production build
```

Requires Node 20+ (developed on Node 24).

## Project structure

```
src/
  App.tsx                 UI: inspect view, controls, upload, overlays
  components/
    About.tsx             architecture, algorithm, demo script
    Panels.tsx            lighting test + history panels
  lib/
    types.ts              shared types
    color.ts              RGB<->HSV, RGB->LAB, ΔE, HSV+LAB fusion, white-balance
    segmentation.ts       tray estimation, Otsu threshold, connected components
    scenes.ts             deterministic sample-scene generator + ground truth
    analyze.ts            pipeline orchestration + ground-truth scoring
    lighting.ts           illuminant simulation + robustness test
    history.ts            localStorage inspection log + stats
    *.test.ts             Vitest unit tests
docs/
  ARCHITECTURE.md         design notes and production mapping
```

The pipeline modules under `src/lib/` are pure functions over pixel arrays — no DOM access — which is what makes them unit-testable in Node.

## The algorithm, briefly

1. **Segment:** estimate tray colour from the image corners; each pixel's ΔE from it is thresholded with Otsu's method, so there is no hand-tuned brightness cutoff.
2. **Label:** 4-connected components; specks below a minimum area are discarded.
3. **Classify colour:** white-balance the object's mean colour against the tray, then score palette colours on normalised hue distance (HSV) and ΔE (LAB). Hue alone is unstable at low saturation; LAB alone can confuse similarly-lit colours. The fusion is steadier than either — the lighting test is the evidence.
4. **Size/shape:** area bands for size; aspect ratio for elongated, circularity for round vs irregular. (Pixel-edge perimeter overestimates diagonals, so a rasterised circle scores circularity ≈0.62, not 1.0 — the threshold is calibrated for that.)
5. **Purity:** area-weighted target-colour share vs the pass gate.

## 60-second demo script

1. Mostly-pure scene: overlays, purity verdict, ground-truth score.
2. Contaminated scene: purity drops, verdict flips to FAIL.
3. Toggle mask view to show segmentation.
4. Lighting tab: purity holds from dim to overexposed and under colour casts.
5. Upload a photo of objects on a plain surface; finish on History (the browser equivalent of the PostgreSQL log).

## What I learned

<!-- Edit this into your own words before sharing. -->

Building the edge version taught me that the algorithm is only half the system: a client judges the overlay, the verdict and the log together. Recreating it in the browser forced me to separate the pipeline into pure, testable modules — colour conversion, segmentation, labelling, classification — instead of one script tied to camera hardware. The HSV+LAB fusion came from watching hue-only classification wobble under lighting changes; adding tray white-balance and a perceptual LAB check made the purity number boringly stable, which is exactly what you want from an inspection system. Generating scenes with known ground truth also changed how I think about "accuracy": without ground truth, a demo can only look right.

## Limitations & roadmap

- Touching/overlapping objects merge into one component (watershed separation is the classic fix).
- Fixed colour palette, not a learned classifier; busy backgrounds break the tray assumption.
- Next: real deployment with screenshots, a Python/OpenCV service version behind an API, and evaluation on photographed material with hand-labelled ground truth.

## Licence

MIT — see [LICENSE](LICENSE).
