/** The lunar surface and the ground under it (model/src/moon.js). The parity test compares it with Python. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as SR from '../index.js';
import { MOON, SHIELD as AL } from './helpers.js';

const SH = { ...AL, moon: MOON };
const free = SR.evaluate({ where: 'ip', r_AU: 1, phi: 436, dateMs: Date.UTC(2019, 1, 1) });
const top = SR.moonSurface(free, MOON);
const sum = (by, k, skip = []) =>
  Object.entries(by).reduce((a, [sp, d]) => a + (skip.includes(sp) ? 0 : d[k]), 0);

test("the charged dose at the surface agrees with Chang'e 4 LND", () => {
  // Zhang et al. (2020): 10.2 ± 1.1 µGy/h in silicon and 57.1 ± 10.6 µSv/h, behind about 1 g/cm²
  const by = SR.doseAt(top, 1, SH);
  const neutral = ['n', 'gamma'];
  const uGy = (sum(by, 'mGy_day', neutral) * 1e3) / 24 / 1.3;
  const uSv = (sum(by, 'mSv_day', neutral) * 1e3) / 24;
  assert.ok(Math.abs(uGy - 10.2) < 2 * 1.1, `${uGy.toFixed(1)} µGy/h`);
  assert.ok(Math.abs(uSv - 57.1) < 2 * 10.6, `${uSv.toFixed(1)} µSv/h`);
});

test('soil: half a meter barely helps, two meters does', () => {
  const at = (wall) => sum(SR.doseBehind(top, wall, SH, SR.BODY), 'mSv_day');
  assert.ok(at('soil50') > at('soil100') && at('soil100') > at('soil200'));
  assert.ok(at('soil200') < 0.45 * at('soil50'));
});

test('the panel rows work under soil, and nothing is capped', () => {
  const rows = SR.computeDoses(top, 'soil200', SH);
  assert.equal(rows.find((r) => r.id === 'crew').sub, '2 m of lunar soil + 5 g/cm² body');
  assert.ok(rows.every((r) => r.perDay > 0 && !r.capped));
});

test('soil away from the Moon is refused with the reason', () => {
  assert.throws(() => SR.doseBehind(free, 'soil100', SH), /not on it/);
});

test('a storm files its albedo apart', () => {
  const storm = SR.moonSurface(
    SR.evaluate({ where: 'ip', r_AU: 1, phi: 900, sep: 'sep1989_sep29', sepMode: 'fluence' }),
    MOON,
  );
  assert.ok(SR.integrate(storm.E, storm.data.n.moon_sep, 1, 1e4) > 0);
  assert.equal(top.data.n.moon_sep, undefined);
});

test('shelter depths follow the Apollo mass-depth curve', () => {
  assert.ok(Math.abs(SR.regolithDepth(291) - 544) < 25, 'the Apollo 17 core: 544 g/cm² at 291 cm');
  assert.deepEqual(
    Object.values(SR.SHELTERS).map((s) => s.regolith),
    [81, 171, 356],
  );
});
