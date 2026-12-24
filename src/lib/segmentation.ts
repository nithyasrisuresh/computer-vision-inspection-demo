import { deltaE, rgbToLab } from './color';
import type { PixelImage, Rgb } from './types';

/** Estimate the tray/background colour from the four image corners. */
export function estimateBackground(image: PixelImage): Rgb {
  const { width, height, data } = image;
  const patch = Math.max(4, Math.floor(Math.min(width, height) * 0.04));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  const corners: Array<[number, number]> = [
    [0, 0],
    [width - patch, 0],
    [0, height - patch],
    [width - patch, height - patch],
  ];
  for (const [x0, y0] of corners) {
    for (let y = y0; y < y0 + patch; y++) {
      for (let x = x0; x < x0 + patch; x++) {
        const i = (y * width + x) * 4;
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        n++;
      }
    }
  }
  return { r: r / n, g: g / n, b: b / n };
}

/**
 * Otsu's threshold over a histogram of ΔE distances from the background.
 * Returns the ΔE value that best separates tray pixels from object pixels.
 */
export function otsuThreshold(distances: Float32Array, bins = 128, maxDistance = 128): number {
  const hist = new Array<number>(bins).fill(0);
  for (let i = 0; i < distances.length; i++) {
    const bin = Math.min(bins - 1, Math.floor((distances[i] / maxDistance) * bins));
    hist[bin]++;
  }
  const total = distances.length;
  let sumAll = 0;
  for (let i = 0; i < bins; i++) sumAll += i * hist[i];

  let sumBackground = 0;
  let weightBackground = 0;
  let bestVariance = -1;
  let bestBin = 0;
  for (let i = 0; i < bins; i++) {
    weightBackground += hist[i];
    if (weightBackground === 0) continue;
    const weightForeground = total - weightBackground;
    if (weightForeground === 0) break;
    sumBackground += i * hist[i];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sumAll - sumBackground) / weightForeground;
    const variance =
      weightBackground * weightForeground * (meanBackground - meanForeground) ** 2;
    if (variance > bestVariance) {
      bestVariance = variance;
      bestBin = i;
    }
  }
  return ((bestBin + 0.5) / bins) * maxDistance;
}

export interface SegmentationResult {
  mask: Uint8Array;
  backgroundRgb: Rgb;
  threshold: number;
}

/**
 * Segment objects from the tray: per-pixel ΔE from the estimated background,
 * thresholded with Otsu (with a floor so near-uniform images do not produce
 * noise masks).
 */
export function segment(image: PixelImage, minThreshold = 14): SegmentationResult {
  const { width, height, data } = image;
  const backgroundRgb = estimateBackground(image);
  const backgroundLab = rgbToLab(backgroundRgb);
  const distances = new Float32Array(width * height);
  // Cache LAB conversions for repeated colours (sample scenes reuse few).
  const cache = new Map<number, number>();
  for (let p = 0; p < width * height; p++) {
    const i = p * 4;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    let d = cache.get(key);
    if (d === undefined) {
      d = deltaE(rgbToLab({ r: data[i], g: data[i + 1], b: data[i + 2] }), backgroundLab);
      cache.set(key, d);
    }
    distances[p] = d;
  }
  const threshold = Math.max(minThreshold, otsuThreshold(distances));
  const mask = new Uint8Array(width * height);
  for (let p = 0; p < distances.length; p++) {
    mask[p] = distances[p] > threshold ? 1 : 0;
  }
  return { mask, backgroundRgb, threshold };
}

export interface Component {
  pixels: number[];
  area: number;
  centroid: { x: number; y: number };
  bbox: { x: number; y: number; width: number; height: number };
  perimeter: number;
}

/** 4-connected component labelling over a binary mask. */
export function connectedComponents(
  mask: Uint8Array,
  width: number,
  height: number,
  minArea = 60,
): Component[] {
  const labels = new Int32Array(width * height).fill(-1);
  const components: Component[] = [];
  const stack: number[] = [];

  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1 || labels[start] !== -1) continue;
    const pixels: number[] = [];
    stack.length = 0;
    stack.push(start);
    labels[start] = components.length;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;
    let perimeter = 0;

    while (stack.length > 0) {
      const p = stack.pop() as number;
      pixels.push(p);
      const x = p % width;
      const y = Math.floor(p / width);
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const neighbours: Array<[number, number]> = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (const [nx, ny] of neighbours) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
          perimeter++;
          continue;
        }
        const np = ny * width + nx;
        if (mask[np] !== 1) {
          perimeter++;
        } else if (labels[np] === -1) {
          labels[np] = components.length;
          stack.push(np);
        }
      }
    }

    if (pixels.length >= minArea) {
      components.push({
        pixels,
        area: pixels.length,
        centroid: { x: sumX / pixels.length, y: sumY / pixels.length },
        bbox: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
        perimeter,
      });
    }
  }
  return components;
}
