export interface PixelImage {
  width: number;
  height: number;
  /** RGBA pixel data, row-major, length = width * height * 4. */
  data: Uint8ClampedArray;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export type ColourName = 'amber' | 'teal' | 'crimson' | 'blue' | 'green' | 'violet';
export type SizeClass = 'small' | 'medium' | 'large';
export type ShapeClass = 'round' | 'elongated' | 'irregular';

export interface GroundTruthObject {
  id: number;
  colour: ColourName;
  size: SizeClass;
  shape: ShapeClass;
  cx: number;
  cy: number;
  /** Exact number of pixels drawn for this object. */
  area: number;
}

export interface SampleScene {
  id: string;
  name: string;
  description: string;
  image: PixelImage;
  groundTruth: GroundTruthObject[];
  targetColour: ColourName;
  /** Area-weighted share of the target colour, 0..1, from ground truth. */
  truePurity: number;
}

export interface DetectedObject {
  id: number;
  colour: ColourName;
  /** 0..1, from agreement/margin of the HSV and LAB classifiers. */
  colourConfidence: number;
  size: SizeClass;
  shape: ShapeClass;
  area: number;
  centroid: { x: number; y: number };
  bbox: { x: number; y: number; width: number; height: number };
  meanRgb: Rgb;
  circularity: number;
  aspectRatio: number;
}

export interface AnalysisResult {
  objects: DetectedObject[];
  /** Foreground mask, 1 = object pixel, 0 = background. */
  mask: Uint8Array;
  width: number;
  height: number;
  targetColour: ColourName;
  /** Area-weighted share of the target colour, 0..1. */
  purity: number;
  composition: Record<ColourName, number>;
  processingMs: number;
  backgroundRgb: Rgb;
  otsuThreshold: number;
}

export interface GroundTruthScore {
  matched: number;
  groundTruthCount: number;
  detectedCount: number;
  colourAccuracy: number;
  shapeAccuracy: number;
  sizeAccuracy: number;
  purityErrorPoints: number;
}

export interface InspectionRecord {
  id: string;
  timestamp: string;
  source: string;
  objectCount: number;
  purity: number;
  passGate: number;
  verdict: 'PASS' | 'FAIL';
  processingMs: number;
  demoSeed?: boolean;
}
