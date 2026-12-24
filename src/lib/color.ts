import type { ColourName, Rgb } from './types';

export interface Hsv {
  /** Hue in degrees, 0..360. */
  h: number;
  /** Saturation 0..1. */
  s: number;
  /** Value 0..1. */
  v: number;
}

export interface Lab {
  l: number;
  a: number;
  b: number;
}

/** Reference colours for the material palette used in the sample scenes. */
export const PALETTE: Record<ColourName, Rgb> = {
  amber: { r: 217, g: 140, b: 30 },
  teal: { r: 18, g: 148, b: 150 },
  crimson: { r: 192, g: 40, b: 62 },
  blue: { r: 52, g: 92, b: 202 },
  green: { r: 58, g: 162, b: 72 },
  violet: { r: 132, g: 82, b: 184 },
};

export const COLOUR_NAMES = Object.keys(PALETTE) as ColourName[];

export function rgbToHsv({ r, g, b }: Rgb): Hsv {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta > 0) {
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (h < 60) [rn, gn, bn] = [c, x, 0];
  else if (h < 120) [rn, gn, bn] = [x, c, 0];
  else if (h < 180) [rn, gn, bn] = [0, c, x];
  else if (h < 240) [rn, gn, bn] = [0, x, c];
  else if (h < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];
  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  };
}

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Convert sRGB to CIE L*a*b* (D65 illuminant). */
export function rgbToLab(rgb: Rgb): Lab {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);
  // Linear sRGB -> CIE XYZ (D65)
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

/** CIE76 colour difference. */
export function deltaE(a: Lab, b: Lab): number {
  return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
}

export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

export interface ColourClassification {
  colour: ColourName;
  confidence: number;
  hsvPick: ColourName;
  labPick: ColourName;
  labDistance: number;
}

/**
 * HSV + LAB colour fusion.
 *
 * HSV hue is fast and intuitive but unstable when saturation drops or the
 * illuminant shifts; LAB distance is perceptually uniform and more stable
 * under brightness change. We score every palette colour on both signals
 * (normalised hue distance + normalised ΔE) and pick the lowest combined
 * score. Confidence reflects whether the two signals agree and the margin
 * over the runner-up.
 */
export function classifyColour(rgb: Rgb): ColourClassification {
  const hsv = rgbToHsv(rgb);
  const lab = rgbToLab(rgb);

  const scored = COLOUR_NAMES.map((name) => {
    const ref = PALETTE[name];
    const refHsv = rgbToHsv(ref);
    const hueScore = hueDistance(hsv.h, refHsv.h) / 180; // 0..1
    const labDist = deltaE(lab, rgbToLab(ref));
    const labScore = Math.min(labDist / 100, 1); // 0..1
    return { name, hueScore, labDist, combined: 0.45 * hueScore + 0.55 * labScore };
  }).sort((a, b) => a.combined - b.combined);

  const hsvPick = [...scored].sort((a, b) => a.hueScore - b.hueScore)[0].name;
  const labPick = [...scored].sort((a, b) => a.labDist - b.labDist)[0].name;
  const best = scored[0];
  const margin = scored.length > 1 ? scored[1].combined - best.combined : 1;
  const agreementBonus = hsvPick === labPick && best.name === hsvPick ? 0.25 : 0;
  const confidence = Math.max(0.05, Math.min(0.99, 0.45 + margin * 1.6 + agreementBonus));

  return {
    colour: best.name,
    confidence,
    hsvPick,
    labPick,
    labDistance: best.labDist,
  };
}

/**
 * Tray white-balance: scale a colour so the observed background maps back to
 * the reference background. This is what keeps classification stable when
 * the illuminant gets warmer/cooler or dimmer/brighter.
 */
export function whiteBalance(rgb: Rgb, observedBackground: Rgb, referenceBackground: Rgb): Rgb {
  const scale = (value: number, observed: number, reference: number) =>
    observed <= 4 ? value : Math.max(0, Math.min(255, (value * reference) / observed));
  return {
    r: scale(rgb.r, observedBackground.r, referenceBackground.r),
    g: scale(rgb.g, observedBackground.g, referenceBackground.g),
    b: scale(rgb.b, observedBackground.b, referenceBackground.b),
  };
}

export function rgbToCss({ r, g, b }: Rgb): string {
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}
