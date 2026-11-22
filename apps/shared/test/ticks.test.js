/** Tick sets: log spans from half a decade to 20 decades, linear, and UTC time across midnight. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeScale } from '../chart/scale.js';
import { logTicks, linearTicks, timeTicks, thin, plain, niceStep } from '../chart/ticks.js';
import { loadFixture } from './fixture.js';

const measure = (t) => String(t).length * 6.5; // about 11 px IBM Plex Sans
const labels = (r) => r.ticks.filter((t) => t.label).map((t) => t.label);

/** No two labels overlap: neighbors at least half their widths apart. */
function noOverlap(r, orient = 'x', lh = 14) {
  const l = r.ticks.filter((t) => t.label);
  for (let i = 1; i < l.length; i++) {
    const need = orient === 'x' ? (measure(l[i].label) + measure(l[i - 1].label)) / 2 : lh;
    assert.ok(Math.abs(l[i].p - l[i - 1].p) >= need, `${l[i - 1].label} and ${l[i].label} overlap`);
  }
}

test('20 decades on a phone-width x axis: decades thinned to a regular step', () => {
  const s = makeScale('log', [1e-7, 1e13], [0, 320]);
  const r = logTicks(s, { measure });
  const ls = labels(r);
  noOverlap(r);
  assert.ok(ls.length >= 3 && ls.length <= 8, ls.join(' '));
  // a regular step on the exponent, so the labels sit on multiples of it
  const ks = r.ticks.filter((t) => t.label).map((t) => t.k);
  const step = ks[1] - ks[0];
  assert.ok(step >= 2);
  for (const k of ks) assert.equal(((k % step) + step) % step, 0);
  assert.equal(r.ticks.filter((t) => t.kind === 'minor').length, 0, 'no minor ticks at 16 px per decade');
  assert.equal(r.grid.length, 21, 'every decade still gets a grid line');
});

test('12.5 decades on the explorer y axis: every decade when 30 px apart, every 2nd when 20', () => {
  const tall = makeScale('log', [10 ** -8.5, 1e4], [375, 0]);
  const rt = logTicks(tall, { measure, orient: 'y' });
  assert.equal(labels(rt).length, 13);
  assert.equal(labels(rt)[0], '10⁻⁸');
  assert.equal(labels(rt).at(-1), '10⁴');
  const short = makeScale('log', [10 ** -8.5, 1e4], [250, 0]);
  const rs = logTicks(short, { measure, orient: 'y' });
  noOverlap(rs, 'y', 14 + 8);
  assert.ok(labels(rs).length <= 7 && labels(rs).length >= 6, labels(rs).join(' '));
});

test('3 decades: decades only, minor ticks and minor grid at 200 px per decade', () => {
  const s = makeScale('log', [1, 1000], [0, 600]);
  const r = logTicks(s, { measure });
  assert.deepEqual(labels(r), ['10⁰', '10¹', '10²', '10³']);
  assert.equal(r.ticks.filter((t) => t.kind === 'minor').length, 3 * 8);
  assert.ok(
    r.grid.some((g) => g.kind !== 'major'),
    'minor grid when a decade is 80 px or more',
  );
});

test('1 decade: 2 and 5 are labeled with their mantissa', () => {
  const s = makeScale('log', [1, 10], [0, 400]);
  const r = logTicks(s, { measure });
  assert.deepEqual(labels(r), ['10⁰', '2', '5', '10¹']);
  noOverlap(r);
});

test('half a decade with no decade inside: full values', () => {
  const s = makeScale('log', [1.5, 5.5], [0, 400]);
  const r = logTicks(s, { measure });
  assert.deepEqual(labels(r), ['2', '5']);
  // only one of 1, 2, 5 inside: round linear values instead
  const t = makeScale('log', [0.12, 0.4], [0, 400]);
  assert.deepEqual(labels(logTicks(t, { measure })), ['0.2', '0.3', '0.4']);
});

test('a span too narrow for two log labels falls back to round linear values', () => {
  const s = makeScale('log', [2.1, 2.9], [0, 400]);
  const r = logTicks(s, { measure });
  const ls = labels(r);
  assert.ok(ls.length >= 2, ls.join(' '));
  for (const t of r.ticks) assert.ok(t.v >= 2.1 && t.v <= 2.9);
  noOverlap(r);
});

test('minor ticks only when a decade is at least 40 px', () => {
  const at39 = logTicks(makeScale('log', [1, 1e5], [0, 195]), { measure });
  const at40 = logTicks(makeScale('log', [1, 1e5], [0, 200]), { measure });
  assert.equal(at39.ticks.filter((t) => t.kind === 'minor').length, 0);
  assert.ok(at40.ticks.filter((t) => t.kind === 'minor').length > 0);
});

test('linear ticks are round and inside the domain', () => {
  const s = makeScale('linear', [0, 9], [0, 400]);
  const r = linearTicks(s, { measure });
  assert.deepEqual(labels(r), ['0', '2', '4', '6', '8']);
  const k = linearTicks(makeScale('linear', [-23.4, 17.9], [300, 0]), { measure, orient: 'y' });
  assert.deepEqual(labels(k), ['-20', '-15', '-10', '-5', '0', '5', '10', '15']);
  assert.equal(niceStep(0.37), 0.5);
  assert.equal(niceStep(7), 10);
  assert.equal(plain(2e6), '2×10⁶');
  assert.equal(plain(1e-5), '10⁻⁵');
  assert.equal(plain(0.002), '0.002');
});

test('time ticks across a UTC midnight on the 24 h proton fixture', () => {
  const { t } = loadFixture('protons-24h');
  const s = makeScale('time', [t[0], t.at(-1)], [0, 900]);
  const r = timeTicks(s, { measure });
  const ls = labels(r);
  noOverlap(r);
  const step = r.ticks[1].v - r.ticks[0].v;
  assert.ok(step >= 3600e3 && step <= 3 * 3600e3, `step ${step / 60e3} min at 900 px`);
  const midnight = r.ticks.find((k) => k.v % 86400e3 === 0);
  assert.ok(midnight, 'the fixture spans a UTC midnight');
  assert.match(midnight.label, /^[A-Z][a-z]{2} \d{1,2}$/, 'a date at the day boundary');
  for (const k of r.ticks.filter((k) => k.label && k.v % 86400e3)) assert.match(k.label, /^\d\d:\d\d$/);
  assert.equal(new Date(r.ticks[0].v).getUTCMinutes(), 0, 'steps align to the UTC hour');
  // narrower: fewer, longer steps
  const n = timeTicks(makeScale('time', [t[0], t.at(-1)], [0, 300]), { measure });
  assert.ok(n.ticks[1].v - n.ticks[0].v > step);
  assert.ok(ls.length > labels(n).length);
});

test('time ticks over the 7-day archive are dates', () => {
  const { t } = loadFixture('protons-archive');
  const r = timeTicks(makeScale('time', [t[0], t.at(-1)], [0, 700]), { measure });
  for (const l of labels(r)) assert.match(l, /^Nov \d{1,2}$/);
  assert.ok(labels(r).length >= 3);
  const zoomed = timeTicks(makeScale('time', [t[0], t[0] + 3600e3], [0, 700]), { measure });
  assert.ok(zoomed.ticks[1].v - zoomed.ticks[0].v <= 10 * 60e3, 'minutes when an hour fills the plot');
});

test('thin keeps every n-th major label on the injected measure', () => {
  const ticks = Array.from({ length: 10 }, (_, i) => ({
    v: i,
    p: i * 20,
    label: 'WWWWW',
    kind: 'major',
    k: i,
  }));
  const out = thin(
    ticks,
    () => 40,
    (t) => t.k,
  );
  assert.deepEqual(
    out.filter((t) => t.label).map((t) => t.k),
    [0, 3, 6, 9],
  );
  const wide = thin(
    ticks,
    () => 10,
    (t) => t.k,
  );
  assert.equal(wide.filter((t) => t.label).length, 10, 'nothing dropped when labels fit');
});
