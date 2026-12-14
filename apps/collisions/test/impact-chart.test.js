import test from 'node:test';
import assert from 'node:assert/strict';
import { hitBin, impactMedian } from '../../lab/src/impact-chart.js';

test('Impact medians keep zero counts and handle separated middle observations', () => {
  assert.equal(impactMedian({ n: 0, histogram: [] }), null);
  assert.equal(impactMedian({ n: 9, histogram: [5, 0, 4] }), 0);
  assert.equal(impactMedian({ n: 9, histogram: [4, 1, 4] }), 1);
  assert.equal(impactMedian({ n: 10, histogram: [2, 3, 0, 0, 4, 1] }), 2.5);
  assert.equal(impactMedian({ n: 10, histogram: [2, 5, 3] }), 1);
});

test('Dragging the offset map selects visible columns and clamps past either end', () => {
  for (const [width, margin] of [
    [244, 34],
    [350.5, 34],
    [800, 38],
  ]) {
    const left = 43.75;
    const canvas = { getBoundingClientRect: () => ({ width, left }) };
    const x = (i) => left + margin + (i * (width - margin - 14)) / 15;
    assert.equal(hitBin(canvas, left - 1), 0);
    assert.equal(hitBin(canvas, left + width + 1), 14);
    for (let i = 0; i < 15; i++) {
      assert.equal(hitBin(canvas, x(i)), i);
      assert.equal(hitBin(canvas, x(i + 0.5)), i);
      assert.equal(hitBin(canvas, x(i + 1) - 0.001), i);
    }
  }
});
