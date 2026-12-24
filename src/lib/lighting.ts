import { analyzeImage, scoreAgainstGroundTruth } from './analyze';
import type { PixelImage, SampleScene } from './types';

export interface LightingCondition {
  id: string;
  label: string;
  /** Per-channel multipliers applied to every pixel. */
  gains: { r: number; g: number; b: number };
}

export const LIGHTING_CONDITIONS: LightingCondition[] = [
  { id: 'dim-55', label: 'Dim · 55%', gains: { r: 0.55, g: 0.55, b: 0.55 } },
  { id: 'dim-75', label: 'Dim · 75%', gains: { r: 0.75, g: 0.75, b: 0.75 } },
  { id: 'reference', label: 'Reference · 100%', gains: { r: 1, g: 1, b: 1 } },
  { id: 'bright-125', label: 'Bright · 125%', gains: { r: 1.25, g: 1.25, b: 1.25 } },
  { id: 'over-150', label: 'Overexposed · 150%', gains: { r: 1.5, g: 1.5, b: 1.5 } },
  { id: 'warm', label: 'Warm cast', gains: { r: 1.18, g: 1.0, b: 0.78 } },
  { id: 'cool', label: 'Cool cast', gains: { r: 0.82, g: 0.98, b: 1.2 } },
];

/** Apply a simulated illuminant change to a copy of the image. */
export function applyLighting(image: PixelImage, condition: LightingCondition): PixelImage {
  const data = new Uint8ClampedArray(image.data.length);
  for (let i = 0; i < image.data.length; i += 4) {
    data[i] = image.data[i] * condition.gains.r;
    data[i + 1] = image.data[i + 1] * condition.gains.g;
    data[i + 2] = image.data[i + 2] * condition.gains.b;
    data[i + 3] = 255;
  }
  return { width: image.width, height: image.height, data };
}

export interface LightingResult {
  condition: LightingCondition;
  detectedPurity: number;
  truePurity: number;
  colourAccuracy: number;
  objectsFound: number;
  groundTruthCount: number;
}

/** Re-run the full pipeline on a scene under each lighting condition. */
export function runLightingTest(scene: SampleScene): LightingResult[] {
  return LIGHTING_CONDITIONS.map((condition) => {
    const lit = applyLighting(scene.image, condition);
    const result = analyzeImage(lit, scene.targetColour);
    const score = scoreAgainstGroundTruth(scene, result);
    return {
      condition,
      detectedPurity: result.purity,
      truePurity: scene.truePurity,
      colourAccuracy: score.colourAccuracy,
      objectsFound: score.matched,
      groundTruthCount: score.groundTruthCount,
    };
  });
}
