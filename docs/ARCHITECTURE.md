# Architecture notes

## Purpose

A stable, showable recreation of a Raspberry Pi material-inspection system.
The design goal is that a reviewer can run it in 30 seconds, see real
analysis (not canned results), and inspect the pipeline as clean, tested
modules.

## Original system vs this demo

| Concern | Original edge system | This repo |
|---|---|---|
| Capture | Raspberry Pi + Sony IMX477 camera | Generated sample scenes / uploaded image |
| Pipeline | Python + OpenCV | TypeScript over canvas pixel arrays (`src/lib/`) |
| Streaming | Flask MJPEG backend | Not needed; analysis is in-browser |
| UI | React dashboard | React + Vite (this app) |
| Logging | PostgreSQL | `localStorage` inspection history |
| Data | Client material | Fictional generated scenes; user uploads stay local |

## Pipeline design

All pipeline code is pure functions over a `PixelImage`
(`{ width, height, data: Uint8ClampedArray }`), with no DOM access. The UI
is a thin shell that feeds images in and renders results. This separation is
what allows the same code to be unit-tested in Node with synthetic pixel
arrays and generated scenes.

Stages (`src/lib/analyze.ts` orchestrates):

1. `segmentation.ts` — tray colour estimated from corners; per-pixel ΔE in
   LAB space; Otsu threshold with a floor; 4-connected component labelling
   with area/centroid/bbox/perimeter per component.
2. `color.ts` — RGB↔HSV, RGB→LAB (D65), CIE76 ΔE, tray white-balance, and
   HSV+LAB fusion classification against a fixed material palette.
3. `analyze.ts` — per-object features, size/shape classes, area-weighted
   purity and composition, ground-truth scoring by centroid matching.
4. `lighting.ts` — illuminant simulation (per-channel gains) and the
   robustness sweep.
5. `scenes.ts` — deterministic (seeded PRNG) scene generator. Objects are
   drawn pixel-by-pixel on a jittered grid so they never overlap; ground
   truth records exact drawn area per object, making purity comparisons
   exact rather than approximate.

## Key decisions

- **ΔE + Otsu segmentation** instead of a brightness threshold: works across
  the lighting sweep without retuning, and the mask view makes failures
  visible.
- **White-balance before classification**: scaling by the observed tray
  colour cancels most illuminant shift before the classifier sees the colour.
- **Fusion over single-signal classification**: hue is intuitive but
  unstable at low saturation; LAB ΔE is perceptually uniform. Combined
  scoring with an agreement-based confidence is steadier than either.
- **Calibrated circularity threshold**: pixel-edge perimeter overestimates
  diagonal boundaries, so rasterised circles score ≈0.62. The round/
  irregular threshold (0.52) is set from measured values, with the reasoning
  documented in code.
- **Deterministic scenes**: seeded generation means tests, README numbers
  and the demo all agree, every run.

## Production mapping

To turn this back into a deployed inspection service:

- Replace scene generation/upload with a camera capture service (the Pi
  original) publishing frames to the pipeline.
- Move `src/lib/` pipeline behind an API (e.g. FastAPI + OpenCV, or the same
  TypeScript in a Node service) so multiple lines/clients share it.
- Replace `localStorage` history with a Postgres `inspections` table
  (timestamp, source, object count, purity, gate, verdict, processing ms,
  per-object rows in a child table).
- Add watershed separation for touching objects, a learned colour classifier
  trained on labelled material photos, and drift monitoring on purity and
  confidence distributions.

## Testing

Vitest, Node environment, 16 tests across three files:

- `color.test.ts` — conversion round-trips, LAB extremes, ΔE, fusion
  classification of the palette, white-balance stability under scaling.
- `segmentation.test.ts` — Otsu on bimodal data, two-object segmentation,
  uniform-image empty mask, component labelling + speck filtering.
- `analyze.test.ts` — scene generation/ground truth, end-to-end accuracy
  vs ground truth on all scenes, shape/size accuracy, class boundaries,
  lighting transform and purity stability across conditions.
