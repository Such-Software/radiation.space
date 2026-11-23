/**
 * The mission link: canonical order, defaults omitted, invalid values dropped, round trip.
 */
import './data-load.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, encode } from '../src/state.js';

test('link: the design example round-trips', () => {
  const q = 'v=1&m=w&w=2003&wall=20&s=20030608&r=290_5_1';
  const c = decode(q);
  assert.deepEqual(c, {
    mode: 'w',
    win: 2003,
    wall: 20,
    seed: '20030608',
    result: { mSv: 290, stars: 5, clean: true },
  });
  assert.equal(encode(c), q);
});

test('link: defaults are omitted and the order is canonical', () => {
  assert.equal(encode({ mode: 'n', tr: 'eco', wall: 10, seed: '20261122' }), 'v=1&m=n&s=20261122');
  assert.equal(encode({ wall: 30, tr: 'fast', mode: 'n' }), 'v=1&m=n&tr=fast&wall=30');
  // Daily carries no transit: the day chooses it
  assert.equal(encode({ mode: 'd', tr: 'std', seed: '20261122' }), 'v=1&m=d&s=20261122');
});

test('link: invalid and unknown values are dropped', () => {
  assert.deepEqual(decode('v=1&m=x&w=1997&tr=warp&wall=7&s=2026&r=abc&zz=1'), {});
  // a window mode with no valid window falls back to the default mode
  assert.deepEqual(decode('m=w&w=2026'), {});
  assert.deepEqual(decode('m=n&s=20261340'), { mode: 'n' });
  for (const q of ['v=1&m=d&s=20261122', 'v=1&m=n&tr=std&wall=60&s=20261122&r=310_3_0'])
    assert.equal(encode(decode(q)), q);
});
