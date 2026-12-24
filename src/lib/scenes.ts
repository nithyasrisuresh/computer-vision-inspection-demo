import { PALETTE } from './color';
import type {
  ColourName,
  GroundTruthObject,
  SampleScene,
  ShapeClass,
  SizeClass,
} from './types';

export const SCENE_WIDTH = 640;
export const SCENE_HEIGHT = 480;
export const TRAY_RGB = { r: 233, g: 231, b: 225 };

/** Deterministic PRNG so sample scenes are identical on every run. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SceneSpec {
  id: string;
  name: string;
  description: string;
  seed: number;
  objectCount: number;
  /** Fraction of objects that are the target colour (amber). */
  targetFraction: number;
  variedShapesAndSizes: boolean;
}

const SPECS: SceneSpec[] = [
  {
    id: 'mostly-pure',
    name: 'Mostly pure batch',
    description: 'A good batch: about 90% amber material with a few contaminants.',
    seed: 1101,
    objectCount: 40,
    targetFraction: 0.9,
    variedShapesAndSizes: false,
  },
  {
    id: 'mixed',
    name: 'Mixed batch',
    description: 'A mixed tray: roughly 60% amber, the rest spread across other colours.',
    seed: 2202,
    objectCount: 48,
    targetFraction: 0.6,
    variedShapesAndSizes: false,
  },
  {
    id: 'contaminated',
    name: 'Contaminated batch',
    description: 'A failing batch: under half amber, so purity should trip the pass gate.',
    seed: 3303,
    objectCount: 44,
    targetFraction: 0.45,
    variedShapesAndSizes: false,
  },
  {
    id: 'varied',
    name: 'Varied shapes & sizes',
    description: 'Round, elongated and irregular pieces across small/medium/large sizes.',
    seed: 4404,
    objectCount: 36,
    targetFraction: 0.75,
    variedShapesAndSizes: true,
  },
];

const CONTAMINANTS: ColourName[] = ['teal', 'crimson', 'blue', 'green', 'violet'];
const SIZES: SizeClass[] = ['small', 'medium', 'large'];
const SHAPES: ShapeClass[] = ['round', 'elongated', 'irregular'];

function baseRadius(size: SizeClass): number {
  return size === 'small' ? 11 : size === 'medium' ? 17 : 25;
}

function isInsideShape(
  dx: number,
  dy: number,
  radius: number,
  shape: ShapeClass,
  phase: number,
): boolean {
  if (shape === 'round') {
    return dx * dx + dy * dy <= radius * radius;
  }
  if (shape === 'elongated') {
    const a = radius * 1.55;
    const b = radius * 0.72;
    return (dx * dx) / (a * a) + (dy * dy) / (b * b) <= 1;
  }
  // Irregular: radius modulated by angle, giving a blobby outline.
  const angle = Math.atan2(dy, dx);
  const modulated =
    radius * (1 + 0.32 * Math.sin(3 * angle + phase) + 0.18 * Math.sin(5 * angle + phase * 2));
  return dx * dx + dy * dy <= modulated * modulated;
}

function buildScene(spec: SceneSpec): SampleScene {
  const rand = mulberry32(spec.seed);
  const width = SCENE_WIDTH;
  const height = SCENE_HEIGHT;
  const data = new Uint8ClampedArray(width * height * 4);

  // Tray background with a gentle vertical gradient and light noise.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const shade = -6 + (y / height) * 10 + (rand() - 0.5) * 5;
      data[i] = TRAY_RGB.r + shade;
      data[i + 1] = TRAY_RGB.g + shade;
      data[i + 2] = TRAY_RGB.b + shade;
      data[i + 3] = 255;
    }
  }

  // Place objects on a jittered grid so they never overlap or touch.
  const cols = Math.ceil(Math.sqrt((spec.objectCount * width) / height));
  const rows = Math.ceil(spec.objectCount / cols);
  const cellW = width / cols;
  const cellH = height / rows;
  const cells: Array<[number, number]> = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) cells.push([col, row]);
  }
  // Shuffle cells deterministically.
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  const targetCount = Math.round(spec.objectCount * spec.targetFraction);
  const groundTruth: GroundTruthObject[] = [];

  for (let n = 0; n < spec.objectCount; n++) {
    const [col, row] = cells[n];
    const colour: ColourName =
      n < targetCount
        ? 'amber'
        : CONTAMINANTS[Math.floor(rand() * CONTAMINANTS.length)];
    const size: SizeClass = spec.variedShapesAndSizes
      ? SIZES[n % SIZES.length]
      : rand() < 0.3
        ? 'small'
        : rand() < 0.75
          ? 'medium'
          : 'large';
    const shape: ShapeClass = spec.variedShapesAndSizes
      ? SHAPES[n % SHAPES.length]
      : rand() < 0.6
        ? 'round'
        : rand() < 0.5
          ? 'elongated'
          : 'irregular';
    const radius = baseRadius(size) * (0.92 + rand() * 0.16);
    const maxExtent = radius * 1.6;
    const cx = Math.max(
      maxExtent + 4,
      Math.min(width - maxExtent - 4, (col + 0.5) * cellW + (rand() - 0.5) * cellW * 0.24),
    );
    const cy = Math.max(
      maxExtent + 4,
      Math.min(height - maxExtent - 4, (row + 0.5) * cellH + (rand() - 0.5) * cellH * 0.24),
    );
    const phase = rand() * Math.PI * 2;
    const base = PALETTE[colour];
    // Slight per-object brightness variation, like real material.
    const brightness = 0.94 + rand() * 0.12;
    let area = 0;
    const x0 = Math.max(0, Math.floor(cx - maxExtent - 2));
    const x1 = Math.min(width - 1, Math.ceil(cx + maxExtent + 2));
    const y0 = Math.max(0, Math.floor(cy - maxExtent - 2));
    const y1 = Math.min(height - 1, Math.ceil(cy + maxExtent + 2));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!isInsideShape(x - cx, y - cy, radius, shape, phase)) continue;
        const i = (y * width + x) * 4;
        const noise = (rand() - 0.5) * 7;
        data[i] = base.r * brightness + noise;
        data[i + 1] = base.g * brightness + noise;
        data[i + 2] = base.b * brightness + noise;
        data[i + 3] = 255;
        area++;
      }
    }
    groundTruth.push({ id: n + 1, colour, size, shape, cx, cy, area });
  }

  const totalArea = groundTruth.reduce((sum, o) => sum + o.area, 0);
  const targetArea = groundTruth
    .filter((o) => o.colour === 'amber')
    .reduce((sum, o) => sum + o.area, 0);

  return {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    image: { width, height, data },
    groundTruth,
    targetColour: 'amber',
    truePurity: totalArea === 0 ? 0 : targetArea / totalArea,
  };
}

let cache: SampleScene[] | null = null;

export function getSampleScenes(): SampleScene[] {
  if (!cache) cache = SPECS.map(buildScene);
  return cache;
}
