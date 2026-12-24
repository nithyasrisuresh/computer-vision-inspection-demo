import { describe, expect, it } from 'vitest';
import { connectedComponents, otsuThreshold, segment } from './segmentation';
import type { PixelImage } from './types';

function makeImage(width: number, height: number, fill: [number, number, number]): PixelImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = fill[0];
    data[i * 4 + 1] = fill[1];
    data[i * 4 + 2] = fill[2];
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

function drawRect(
  image: PixelImage,
  x0: number,
  y0: number,
  w: number,
  h: number,
  colour: [number, number, number],
) {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = (y * image.width + x) * 4;
      image.data[i] = colour[0];
      image.data[i + 1] = colour[1];
      image.data[i + 2] = colour[2];
    }
  }
}

describe('segmentation', () => {
  it('Otsu separates a bimodal distance distribution', () => {
    const distances = new Float32Array(1000);
    distances.fill(2, 0, 800);
    distances.fill(60, 800);
    const threshold = otsuThreshold(distances);
    expect(threshold).toBeGreaterThan(2);
    expect(threshold).toBeLessThan(60);
  });

  it('segments two objects from a tray background', () => {
    const image = makeImage(200, 160, [233, 231, 225]);
    drawRect(image, 30, 30, 30, 30, [217, 140, 30]);
    drawRect(image, 120, 90, 30, 30, [18, 148, 150]);
    const { mask } = segment(image);
    const components = connectedComponents(mask, 200, 160);
    expect(components).toHaveLength(2);
    expect(components[0].area).toBe(900);
  });

  it('returns an empty mask for a uniform tray image', () => {
    const image = makeImage(120, 90, [233, 231, 225]);
    const { mask } = segment(image);
    expect(connectedComponents(mask, 120, 90)).toHaveLength(0);
  });
});

describe('connected components', () => {
  it('labels separate blobs and filters specks below minArea', () => {
    const width = 60;
    const height = 40;
    const mask = new Uint8Array(width * height);
    const blob = (x0: number, y0: number, w: number, h: number) => {
      for (let y = y0; y < y0 + h; y++)
        for (let x = x0; x < x0 + w; x++) mask[y * width + x] = 1;
    };
    blob(5, 5, 12, 12);
    blob(35, 20, 12, 12);
    blob(50, 5, 3, 3); // speck, below default minArea
    const components = connectedComponents(mask, width, height);
    expect(components).toHaveLength(2);
    expect(components[0].bbox).toEqual({ x: 5, y: 5, width: 12, height: 12 });
    expect(components[0].centroid.x).toBeCloseTo(10.5, 1);
  });
});
