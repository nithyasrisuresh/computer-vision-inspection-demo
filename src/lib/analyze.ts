import { classifyColour, whiteBalance } from './color';
import { connectedComponents, segment } from './segmentation';
import { TRAY_RGB } from './scenes';
import type {
  AnalysisResult,
  ColourName,
  DetectedObject,
  GroundTruthScore,
  PixelImage,
  SampleScene,
  ShapeClass,
  SizeClass,
} from './types';
import { COLOUR_NAMES } from './color';

export function sizeClassForArea(area: number): SizeClass {
  // Calibrated to the sample-scene radii at 640x480 (small r≈11, medium
  // r≈17, large r≈25, elongated/irregular areas vary around those).
  if (area < 620) return 'small';
  if (area < 1450) return 'medium';
  return 'large';
}

export function shapeClassFor(circularity: number, aspectRatio: number): ShapeClass {
  if (aspectRatio >= 1.55 || aspectRatio <= 1 / 1.55) return 'elongated';
  // Pixel-edge perimeter overestimates diagonal boundaries, so a rasterised
  // circle scores ~0.62 here rather than the continuous 1.0; irregular
  // blobs score ~0.38. 0.52 separates the two with margin on both sides.
  if (circularity >= 0.52) return 'round';
  return 'irregular';
}

/**
 * Full inspection pipeline over raw pixel data:
 * segment (ΔE + Otsu) -> connected components -> per-object features ->
 * HSV+LAB colour fusion on the white-balanced mean colour -> size/shape
 * classes -> area-weighted purity.
 */
export function analyzeImage(
  image: PixelImage,
  targetColour: ColourName = 'amber',
): AnalysisResult {
  const started = performance.now();
  const { mask, backgroundRgb, threshold } = segment(image);
  const components = connectedComponents(mask, image.width, image.height);
  const { data } = image;

  const objects: DetectedObject[] = components.map((component, index) => {
    let r = 0;
    let g = 0;
    let b = 0;
    for (const p of component.pixels) {
      const i = p * 4;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    const meanRgb = {
      r: r / component.area,
      g: g / component.area,
      b: b / component.area,
    };
    const balanced = whiteBalance(meanRgb, backgroundRgb, TRAY_RGB);
    const classification = classifyColour(balanced);
    const circularity =
      component.perimeter === 0
        ? 0
        : (4 * Math.PI * component.area) / (component.perimeter * component.perimeter);
    const aspectRatio = component.bbox.width / Math.max(1, component.bbox.height);
    return {
      id: index + 1,
      colour: classification.colour,
      colourConfidence: classification.confidence,
      size: sizeClassForArea(component.area),
      shape: shapeClassFor(circularity, aspectRatio),
      area: component.area,
      centroid: component.centroid,
      bbox: component.bbox,
      meanRgb,
      circularity,
      aspectRatio,
    };
  });

  const totalArea = objects.reduce((sum, o) => sum + o.area, 0);
  const composition = Object.fromEntries(
    COLOUR_NAMES.map((name) => [
      name,
      totalArea === 0
        ? 0
        : objects.filter((o) => o.colour === name).reduce((s, o) => s + o.area, 0) / totalArea,
    ]),
  ) as Record<ColourName, number>;

  return {
    objects,
    mask,
    width: image.width,
    height: image.height,
    targetColour,
    purity: composition[targetColour] ?? 0,
    composition,
    processingMs: performance.now() - started,
    backgroundRgb,
    otsuThreshold: threshold,
  };
}

/** Score detections against a sample scene's known ground truth. */
export function scoreAgainstGroundTruth(
  scene: SampleScene,
  result: AnalysisResult,
): GroundTruthScore {
  const used = new Set<number>();
  let matched = 0;
  let colourCorrect = 0;
  let shapeCorrect = 0;
  let sizeCorrect = 0;

  for (const truth of scene.groundTruth) {
    let bestIndex = -1;
    let bestDistance = Infinity;
    result.objects.forEach((detected, index) => {
      if (used.has(index)) return;
      const distance = Math.hypot(
        detected.centroid.x - truth.cx,
        detected.centroid.y - truth.cy,
      );
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    if (bestIndex >= 0 && bestDistance <= 45) {
      used.add(bestIndex);
      matched++;
      const detected = result.objects[bestIndex];
      if (detected.colour === truth.colour) colourCorrect++;
      if (detected.shape === truth.shape) shapeCorrect++;
      if (detected.size === truth.size) sizeCorrect++;
    }
  }

  const ratio = (n: number) => (matched === 0 ? 0 : n / matched);
  return {
    matched,
    groundTruthCount: scene.groundTruth.length,
    detectedCount: result.objects.length,
    colourAccuracy: ratio(colourCorrect),
    shapeAccuracy: ratio(shapeCorrect),
    sizeAccuracy: ratio(sizeCorrect),
    purityErrorPoints: Math.abs(result.purity - scene.truePurity) * 100,
  };
}
