import { describe, expect, it } from 'vitest';
import { analyzeImage, scoreAgainstGroundTruth, shapeClassFor, sizeClassForArea } from './analyze';
import { applyLighting, LIGHTING_CONDITIONS, runLightingTest } from './lighting';
import { getSampleScenes } from './scenes';

describe('sample scenes', () => {
  it('generates four scenes with ground truth and sane true purity', () => {
    const scenes = getSampleScenes();
    expect(scenes).toHaveLength(4);
    for (const scene of scenes) {
      expect(scene.groundTruth.length).toBeGreaterThan(30);
      expect(scene.truePurity).toBeGreaterThan(0.3);
      expect(scene.truePurity).toBeLessThan(0.98);
    }
    const mostlyPure = scenes.find((s) => s.id === 'mostly-pure');
    const contaminated = scenes.find((s) => s.id === 'contaminated');
    expect(mostlyPure!.truePurity).toBeGreaterThan(0.8);
    expect(contaminated!.truePurity).toBeLessThan(0.6);
  });

  it('is deterministic across calls', () => {
    const a = getSampleScenes()[0];
    expect(a.groundTruth[0].cx).toBe(getSampleScenes()[0].groundTruth[0].cx);
  });
});

describe('analysis pipeline vs ground truth', () => {
  it('finds nearly all objects with high colour accuracy on every scene', () => {
    for (const scene of getSampleScenes()) {
      const result = analyzeImage(scene.image, scene.targetColour);
      const score = scoreAgainstGroundTruth(scene, result);
      expect(score.matched).toBeGreaterThanOrEqual(scene.groundTruth.length - 2);
      expect(score.colourAccuracy).toBeGreaterThanOrEqual(0.95);
      expect(score.purityErrorPoints).toBeLessThanOrEqual(3);
    }
  });

  it('classifies shape and size reasonably on the varied scene', () => {
    const scene = getSampleScenes().find((s) => s.id === 'varied')!;
    const score = scoreAgainstGroundTruth(scene, analyzeImage(scene.image, scene.targetColour));
    expect(score.shapeAccuracy).toBeGreaterThanOrEqual(0.75);
    expect(score.sizeAccuracy).toBeGreaterThanOrEqual(0.75);
  });

  it('size and shape class boundaries behave as documented', () => {
    expect(sizeClassForArea(300)).toBe('small');
    expect(sizeClassForArea(900)).toBe('medium');
    expect(sizeClassForArea(2000)).toBe('large');
    expect(shapeClassFor(0.9, 1)).toBe('round');
    expect(shapeClassFor(0.8, 2.1)).toBe('elongated');
    expect(shapeClassFor(0.5, 1.1)).toBe('irregular');
  });
});

describe('lighting robustness', () => {
  it('applyLighting scales channels and clamps', () => {
    const scene = getSampleScenes()[0];
    const dim = applyLighting(scene.image, LIGHTING_CONDITIONS[0]);
    expect(dim.data[0]).toBeLessThan(scene.image.data[0]);
    expect(dim.width).toBe(scene.image.width);
  });

  it('detected purity stays close to truth across lighting conditions', () => {
    const scene = getSampleScenes().find((s) => s.id === 'mostly-pure')!;
    const results = runLightingTest(scene);
    expect(results).toHaveLength(LIGHTING_CONDITIONS.length);
    for (const result of results) {
      expect(Math.abs(result.detectedPurity - result.truePurity)).toBeLessThanOrEqual(0.06);
      expect(result.colourAccuracy).toBeGreaterThanOrEqual(0.9);
    }
  });
});
