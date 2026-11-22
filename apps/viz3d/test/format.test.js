/**
 * The 3D explorer's text formatters, and the probe panel's data part (scene/probes3d.js), both
 * moved out of main.js unchanged. These pin today's output so later moves cannot alter it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmtDay, lightTime, hms, distTxt, fmtMag, fmtFlux, signed, hhmm } from '../src/format.js';
import { moonPos, probePos, locate, REGION_TXT } from '../src/scene/probes3d.js';
import { helio, AU_KM, R_E_AU } from '../src/astro.js';

test('dates, light times and event clocks', () => {
  assert.equal(fmtDay(Date.UTC(2026, 10, 22, 23, 59)), 'Nov 22, 2026');
  assert.equal(lightTime(1.0006), '24 h 00 min 52 s');
  assert.equal(lightTime(499 / 86400), '8 min 19 s');
  assert.equal(hms(-5), '00:00');
  assert.equal(hms(3600 * 25 + 61), '1d 01:01');
});

test('distances and magnifications', () => {
  assert.equal(distTxt(3.2), '3.2 AU');
  assert.equal(distTxt(0.5), '0.50 AU');
  assert.equal(distTxt(30 * R_E_AU), '30.0 Earth radii');
  assert.equal(distTxt(0.04), '939.2 Earth radii');
  assert.equal(distTxt(0.05 * 0.9), '1056.6 Earth radii');
  assert.equal(fmtMag(24440), '24,000');
  assert.equal(fmtMag(130.4), '130');
  assert.equal(fmtMag(1.6), '2');
});

test('live readings', () => {
  assert.equal(fmtFlux(null), '–');
  assert.equal(fmtFlux(0.22955), '0.23');
  assert.equal(fmtFlux(3.14159), '3.1');
  assert.equal(fmtFlux(1234.5), '1235');
  assert.equal(signed(0.21), '+0.2');
  assert.equal(signed(-3), '-3.0');
  assert.equal(signed(0), '0.0');
  assert.equal(signed(null), '–');
  assert.equal(signed(1.234, 2), '+1.23');
  assert.equal(hhmm('2026-11-22T18:20:00Z'), '18:20 UTC');
  assert.equal(hhmm(null), '–');
});

test('the probe panel locates the Moon and the probes, and nothing else', () => {
  const t = Date.UTC(2026, 10, 22, 18, 40);
  const e = helio('earth', t),
    m = moonPos(t),
    km = Math.hypot(m[0] - e[0], m[1] - e[1], m[2] - e[2]) * AU_KM;
  assert.ok(km > 356000 && km < 407000, `Moon at ${km} km from Earth`);
  assert.equal(locate('moon', t).name, 'the Moon');
  assert.deepEqual(locate('moon', t).pos, m);
  assert.equal(locate('mars', t), null);
  // Before launch: no position, a note with the launch date, placed at Earth.
  assert.equal(probePos('voyager1', Date.UTC(1970, 0, 1)), null);
  const pre = locate('voyager1', Date.UTC(1977, 0, 1));
  assert.equal(pre.note, 'Voyager 1 launches on Sep 6, 1977.');
  assert.deepEqual(pre.pos, helio('earth', Date.UTC(1977, 0, 1)));
  // In flight: beyond the heliopause since its measured crossing, past one light-day from Earth.
  const v = locate('voyager1', t);
  assert.deepEqual(v.pos, probePos('voyager1', t));
  const html = v.live({ ms: t, playing: true, rate: 1 });
  assert.match(html, /data-act="cruise"/);
  assert.match(html, /24 h 00 min 31 s<\/b> · past one light-day/);
  assert.ok(html.includes(REGION_TXT.interstellar + ' since Aug 25, 2012, crossed at 121.6 AU (measured)'));
  assert.match(v.live({ ms: t, playing: true, rate: 86400 }), /data-act="now"/);
});
