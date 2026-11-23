/**
 * Scoring: two significant figures, shares in words, wide bands, stars, the bragging score.
 */
import './data-load.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmt2, sig2, shareWords, band, stars, starMask, starsFromMask, score } from '../src/sim/score.js';

test('numbers: two significant figures', () => {
  assert.equal(fmt2(287.4), '290');
  assert.equal(fmt2(12.3), '12');
  assert.equal(fmt2(0.837), '0.84');
  assert.equal(fmt2(1049), '1000');
  assert.equal(sig2(0), 0);
});

test('shares and bands, in words', () => {
  assert.equal(shareWords(100), 'under a quarter of a career limit');
  assert.equal(shareWords(290), 'about half a career limit');
  assert.equal(shareWords(410), 'about two thirds of a career limit');
  assert.equal(shareWords(590), 'close to the career limit');
  assert.equal(shareWords(640), 'over the career limit');
  assert.equal(band(150).key, 'well');
  assert.equal(band(300).key, 'within');
  assert.equal(band(500).key, 'near');
  assert.equal(band(700).key, 'over');
});

test('stars: limit, guideline in every big storm (or reachable), clean capture', () => {
  const s = stars({
    crewMSv: 300,
    checks: [{ ok: true }, { ok: false }],
    canReach: true,
    cleanCapture: true,
  });
  assert.deepEqual(s, [true, false, true]);
  assert.deepEqual(stars({ crewMSv: 650, checks: [], canReach: true, cleanCapture: false }), [
    false,
    true,
    false,
  ]);
  assert.equal(starMask([true, false, true]), 5);
  assert.deepEqual(starsFromMask(5), [true, false, true]);
});

test('score: dose, wall and launch speed cost; science, fuel and stars pay', () => {
  const base = score({ crewMSv: 300, wall: 10, dv: 3.6, science: 0, fuel: 0, starCount: 0 });
  assert.equal(base, Math.round(500 - 50 - 5));
  assert.ok(score({ crewMSv: 300, wall: 60, dv: 3.6 }) < base);
  assert.ok(score({ crewMSv: 300, wall: 10, dv: 4.3 }) < base);
  assert.ok(score({ crewMSv: 300, wall: 10, dv: 3.6, science: 40, fuel: 50, starCount: 3 }) > base);
  assert.equal(score({ crewMSv: 2000, wall: 60, dv: 4.5 }), 0);
});
