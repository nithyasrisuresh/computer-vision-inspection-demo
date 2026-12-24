import { describe, expect, it } from 'vitest';
import {
  classifyColour,
  deltaE,
  hsvToRgb,
  PALETTE,
  rgbToHsv,
  rgbToLab,
  whiteBalance,
} from './color';
import { TRAY_RGB } from './scenes';

describe('colour conversion', () => {
  it('round-trips RGB -> HSV -> RGB', () => {
    for (const rgb of Object.values(PALETTE)) {
      const back = hsvToRgb(rgbToHsv(rgb));
      expect(Math.abs(back.r - rgb.r)).toBeLessThanOrEqual(2);
      expect(Math.abs(back.g - rgb.g)).toBeLessThanOrEqual(2);
      expect(Math.abs(back.b - rgb.b)).toBeLessThanOrEqual(2);
    }
  });

  it('converts white and black to expected LAB extremes', () => {
    expect(rgbToLab({ r: 255, g: 255, b: 255 }).l).toBeCloseTo(100, 0);
    expect(rgbToLab({ r: 0, g: 0, b: 0 }).l).toBeCloseTo(0, 0);
  });

  it('ΔE is zero for identical colours and large for distant ones', () => {
    const amber = rgbToLab(PALETTE.amber);
    expect(deltaE(amber, amber)).toBe(0);
    expect(deltaE(amber, rgbToLab(PALETTE.blue))).toBeGreaterThan(50);
  });
});

describe('HSV+LAB fusion classification', () => {
  it('classifies every palette colour as itself', () => {
    for (const [name, rgb] of Object.entries(PALETTE)) {
      expect(classifyColour(rgb).colour).toBe(name);
    }
  });

  it('stays correct under brightness scaling after tray white-balance', () => {
    for (const factor of [0.55, 0.75, 1.25, 1.5]) {
      const litBackground = {
        r: Math.min(255, TRAY_RGB.r * factor),
        g: Math.min(255, TRAY_RGB.g * factor),
        b: Math.min(255, TRAY_RGB.b * factor),
      };
      for (const [name, rgb] of Object.entries(PALETTE)) {
        const lit = {
          r: Math.min(255, rgb.r * factor),
          g: Math.min(255, rgb.g * factor),
          b: Math.min(255, rgb.b * factor),
        };
        const balanced = whiteBalance(lit, litBackground, TRAY_RGB);
        expect(classifyColour(balanced).colour).toBe(name);
      }
    }
  });
});
