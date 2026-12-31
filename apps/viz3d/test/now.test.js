/**
 * The Now card's rules (src/now/model.js, src/now/derived.js) on a real live summary
 * (fixtures/now/summary-quiet.json, written by the ingest job on 23 Nov 2026) and on the
 * derived dose product as docs/architecture/live-data.md documents it (fixtures/now/derived.json,
 * illustrative numbers: the dose physics writes the real ones).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  headline,
  chips,
  rows,
  ageLine,
  changes,
  sparkSeries,
  sparkAxis,
  barLine,
  pfu,
} from '../src/now/model.js';
import {
  doseNow,
  stormText,
  inputRows,
  pageInputRows,
  dose2,
  rangeText,
  kpForProbe,
} from '../src/now/derived.js';
import { createRsApp } from '../src/now/rsapp.js';
import { ACTION_KEYS, typing, pressable } from '../src/input/keys.js';

const load = (name) => JSON.parse(fs.readFileSync(new URL(`fixtures/now/${name}`, import.meta.url), 'utf8'));
const QUIET = load('summary-quiet.json');
const FULL = load('derived.json');
const NOW = Date.parse(QUIET.generated) + 60e3;
const clone = (x) => JSON.parse(JSON.stringify(x));

/** The compact summary entry the ingest job writes beside the full document. */
const COMPACT = {
  t: FULL.t,
  valid_until: FULL.valid_until,
  rev: FULL.model.rev,
  iss: [0.42, 0.61, null, null],
  deep: [0.33, 0.98, null, null],
  inputs: {
    phi: [908, 'monthly', '2025-12'],
    kp: [1.67, 'swpc_3h', '2026-11-22T21:00:00Z'],
    sep: null,
    solar: 'min',
  },
  flags: ['phi_held'],
};

/** The quiet summary with a storm: S1 by NOAA, protons at 41 pfu, Kp 6. */
function storm() {
  const s = clone(QUIET);
  Object.assign(s.feeds.scales, { R: 1, S: 1, G: 0 });
  s.feeds.protons.ge10 = 41.3;
  return s;
}

test('quiet: the headline says so, and the chips read R0 S0 G0 None', () => {
  const h = headline(QUIET, NOW);
  assert.equal(h.title, 'Quiet');
  assert.equal(h.line, 'No storm in progress.');
  assert.deepEqual(
    chips(h.levels).map((c) => `${c.k}${c.level} ${c.word}`),
    ['R0 None', 'S0 None', 'G0 None'],
  );
  assert.equal(barLine(QUIET, NOW), null);
});

test('the highest level wins and S wins a tie, with the measured value and its threshold', () => {
  const s = storm();
  const h = headline(s, NOW);
  assert.equal(h.scale, 'S');
  assert.equal(h.title, 'S1 minor solar radiation storm');
  assert.equal(h.line, '≥10 MeV protons 41 pfu · S1 from 10 pfu');
  assert.equal(barLine(s, NOW).text, 'S1 radiation storm · 41 pfu');
  s.feeds.scales.G = 2;
  s.feeds.kp.kp = 6;
  const g = headline(s, NOW);
  assert.equal(g.title, 'G2 moderate geomagnetic storm');
  assert.equal(g.line, 'Kp 6 · G2 from Kp 6-');
});

test('an R level that outlasts its flare names the six-hour peak that set it', () => {
  const s = clone(QUIET);
  Object.assign(s.feeds.scales, { R: 2 });
  s.feeds.xrays.peak6h = { t: '2026-11-22T22:43:00Z', class: 'M5.1' };
  assert.equal(headline(s, NOW).line, 'X-ray peak M5.1 at 22:43 UTC · R2 from M5');
});

test('with the scales feed stale, levels come from the measured channels', () => {
  const s = storm();
  s.feeds.scales.valid_until = '2026-11-22T00:00:00Z';
  const h = headline(s, NOW);
  assert.equal(h.levels.src.S, 'measured');
  assert.equal(h.levels.S, 1);
  assert.equal(h.levels.R, 0, 'B2 X-rays are no R level');
});

test('a stale row is marked with its age, never shown as now', () => {
  const late = NOW + 3 * 3600e3;
  const r = rows(QUIET, late);
  const p = r.find((x) => x.id === 'protons');
  assert.equal(p.stale, true);
  assert.equal(p.age, '3 h ago');
  assert.equal(r.find((x) => x.id === 'kp').stale, false, "Kp's interval is still valid");
  assert.match(ageLine(QUIET, late).text, /some feeds are late/);
  assert.equal(ageLine(QUIET, NOW, { offline: true }).text, 'Offline · last update 00:25 UTC');
});

test('the rows read as NOAA writes them', () => {
  const r = Object.fromEntries(rows(QUIET, NOW).map((x) => [x.id, `${x.value} ${x.unit}`.trim()]));
  assert.deepEqual(r, { protons: '0.27 pfu', xrays: 'B2.1', kp: '2-', speed: '324 km/s', bz: '-0.8 nT' });
  assert.equal(pfu(1234), '1,234');
});

test('scale changes make one sentence each, and unknown levels are not changes', () => {
  assert.deepEqual(
    changes({ S: 0, G: 0, R: 0 }, { S: 1, G: 0, R: 0 }).map((c) => c.text),
    ['S1 minor solar radiation storm began'],
  );
  assert.deepEqual(
    changes({ S: 1, G: 2, R: 0 }, { S: 0, G: 3, R: null }).map((c) => c.text),
    ['S1 solar radiation storm ended', 'G3 strong geomagnetic storm, up from G2'],
  );
  assert.deepEqual(changes(null, { S: 1 }), [], 'the first summary announces nothing');
});

test('sparklines: 48 half-hour buckets with gaps, Kp as one bar per 3-hour interval', () => {
  const p = sparkSeries(QUIET.spark, 'protons');
  assert.equal(p.x.length, 48);
  assert.equal(p.t1 - p.t0, 24 * 3600e3);
  const kp = sparkSeries(QUIET.spark, 'kp');
  assert.ok(kp.x.length <= 9);
  for (const t of kp.x) assert.equal(t % (3 * 3600e3), 0);
  const ax = sparkAxis('protons', p.y);
  assert.equal(ax.type, 'log');
  assert.ok(ax.domain[0] <= 0.1 && ax.domain[1] >= 100, 'S1 at 10 pfu stays in view');
  assert.equal(sparkSeries(null, 'protons'), null);
});

test('no derived product: "Dose model unavailable", and the inputs are the page\'s own, assumed', () => {
  const d = doseNow({ summary: QUIET, full: null, now: NOW });
  assert.equal(d.ok, false);
  assert.equal(d.reason, 'absent');
  const list = pageInputRows(null, { pressure: 0.18, bz: -0.84, fresh: true });
  assert.deepEqual(
    list.map((r) => `${r.label} ${r.state}`),
    ['Kp assumed', 'φ assumed', 'Belts assumed', 'Solar protons not modeled yet', 'Wind measured'],
  );
  const mine = pageInputRows({ phi: 900, solar: 'max', origin: { phi: 'you', solar: 'link' } }, null);
  assert.equal(mine[1].state, 'set by you');
  assert.equal(mine[2].state, 'set by the link');
});

test('no derived product: Details lists the Kp the probe uses, measured while live', () => {
  const feeds = {
    kp: { newest: '2026-11-22T15:00:00Z', valid_until: new Date(NOW + 3600e3).toISOString(), kp: 6.67 },
  };
  const live = pageInputRows(null, null, kpForProbe({ live: true, summary: { feeds }, now: NOW }));
  assert.deepEqual([live[0].value, live[0].state, live[0].basis], ['7-', 'measured', 'SWPC 3-hour']);
  const off = pageInputRows(null, null, kpForProbe({ live: false, summary: { feeds }, now: NOW }));
  assert.deepEqual([off[0].value, off[0].state], ['2', 'assumed']);
  assert.match(off[0].basis, /the clock is not live/);
});

test('a derived entry past its valid_until is unavailable, not stale-but-shown', () => {
  const s = { ...QUIET, derived: { ...COMPACT, valid_until: '2026-11-23T00:20:00Z' } };
  const d = doseNow({ summary: s, full: null, now: NOW });
  assert.equal(d.ok, false);
  assert.equal(d.reason, 'stale');
});

test('the compact entry is enough for the card: both places in mSv/day, two significant digits', () => {
  const s = { ...QUIET, derived: COMPACT };
  const d = doseNow({ summary: s, full: null, now: NOW });
  assert.equal(d.ok, true);
  assert.equal(d.source, 'summary');
  assert.deepEqual(
    d.places.map((p) => `${p.name} ${dose2(p.mSv_day)}`),
    ['ISS crew 0.61', 'Deep space 0.98'],
  );
  assert.equal(d.storm, null);
  assert.deepEqual(
    d.flags.map((f) => f.code),
    ['phi_held'],
  );
  assert.equal(dose2(12.4), '12');
  assert.equal(dose2(0.0041), '0.0041');
});

test('inputs from the compact entry carry a basis in the words of the full document', () => {
  const list = inputRows({ compact: COMPACT, wind: { pressure: 0.18, bz: -0.84, fresh: true } });
  const by = Object.fromEntries(list.map((r) => [r.key, r]));
  assert.equal(by.kp.state, 'measured');
  assert.match(by.kp.basis, /^SWPC preliminary Kp/);
  assert.equal(by.phi.value, '908 MV');
  assert.equal(by.phi.state, 'published');
  assert.match(by.phi.basis, /Dec 2025/);
  assert.equal(by.solar.basis, 'assumed, AP8/AE8 MIN');
  assert.equal(by.sep.value, 'none');
  assert.equal(by.wind.basis, 'shapes the magnetopause; does not change this dose');
});

test('the full document is used verbatim when it is the same run, with its ranges', () => {
  const s = { ...QUIET, derived: COMPACT };
  const d = doseNow({ summary: s, full: FULL, now: NOW });
  assert.equal(d.source, 'full');
  const iss = d.places.find((p) => p.id === 'iss');
  assert.equal(iss.label, 'ISS crew, inside the station');
  assert.equal(rangeText(iss), 'likely 0.61 to 1.8 mSv/day, the model likely low');
  const list = inputRows({ full: FULL, compact: COMPACT });
  assert.equal(list.find((r) => r.key === 'phi').basis, FULL.inputs.phi.basis);
});

test('during a storm: the rates where the model has the event, else the line that it does not', () => {
  const s = { ...storm(), derived: COMPACT };
  const missing = doseNow({ summary: s, full: null, now: NOW, sLevel: 1 });
  assert.equal(stormText(missing.storm), "Does not include this storm's protons yet.");
  const flagged = inputRows({ compact: { ...COMPACT, flags: ['sep_not_modeled'] } });
  assert.equal(flagged.find((r) => r.key === 'sep').state, 'not modeled yet');
  const withSep = {
    ...s,
    derived: { ...COMPACT, iss: [0.42, 0.61, 0.3, 0.004], deep: [0.33, 0.98, 40, 1.2] },
  };
  const d = doseNow({ summary: withSep, full: null, now: NOW, sLevel: 1 });
  assert.equal(
    stormText(d.storm),
    'Storm protons now: deep space 40 µSv/h, 1.2 mSv so far; ISS crew 0.3 µSv/h, 0.004 mSv so far.',
  );
  // The dose is counted from the first run that saw the event, with its day; a late start says so.
  const sep = {
    since: '2026-11-22T14:05:00Z',
    counted_from: '2026-11-23T20:00:00Z',
    band: [1, 2, 3, 4],
    tail: null,
  };
  const late = doseNow({
    summary: { ...withSep, derived: { ...withSep.derived, inputs: { ...COMPACT.inputs, sep } } },
    full: null,
    now: NOW,
    sLevel: 1,
  });
  assert.match(
    stormText(late.storm),
    /deep space 40 µSv\/h, 1\.2 mSv since 20:00 UTC 23 Nov \(the event began 14:05 UTC 22 Nov\)/,
  );
});

test('RS_APP: actions, events with their last value, and values provided later', () => {
  const rs = createRsApp();
  const seen = [];
  rs.on('sheet', (n) => seen.push(n));
  rs.emit('sheet', 'now');
  assert.deepEqual(seen, ['now']);
  assert.equal(rs.last('sheet'), 'now');
  let got = null;
  rs.when('createChart', (f) => (got = f));
  assert.equal(got, null);
  rs.provide('createChart', 1);
  assert.equal(got, 1);
  rs.when('createChart', (f) => (got = f + 1));
  assert.equal(got, 2);
  assert.deepEqual(ACTION_KEYS, { l: 'goLive', n: 'now', s: 'share' });
});

test('Space and Enter belong to a focused control, and every key to a field being typed in', () => {
  const el = (tagName, role, extra) => ({
    tagName,
    getAttribute: (k) => (k === 'role' ? (role ?? null) : null),
    ...extra,
  });
  for (const t of ['BUTTON', 'A', 'SUMMARY']) assert.equal(pressable(el(t)), true, t);
  for (const r of ['button', 'menuitem', 'tab', 'switch', 'slider'])
    assert.equal(pressable(el('DIV', r)), true, r);
  assert.equal(pressable(el('CANVAS')), false);
  assert.equal(pressable(el('DIV', 'dialog')), false);
  for (const t of ['INPUT', 'SELECT', 'TEXTAREA']) assert.equal(typing(el(t)), true, t);
  assert.equal(typing(el('DIV', null, { isContentEditable: true })), true);
  assert.equal(typing(el('BUTTON')), false);
});

test('each condition row says what it is in words and names its unit in the glossary', () => {
  const glossary = JSON.parse(
    fs.readFileSync(new URL('../../shared/terms/glossary.json', import.meta.url), 'utf8'),
  );
  const list = rows(QUIET, NOW);
  assert.deepEqual(
    list.map((r) => r.label),
    ['Solar protons', 'Solar X-rays', 'Geomagnetic activity', 'Solar wind speed', 'Solar wind field'],
  );
  for (const r of list) for (const id of Object.values(r.terms || {})) assert.ok(glossary[id], id);
});
