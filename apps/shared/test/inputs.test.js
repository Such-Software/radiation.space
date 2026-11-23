/**
 * Measured inputs: Kp policy, phi lookup, the assembled inputs, conventions and flags
 * (apps/shared/inputs/).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { kpAt, thirds } from '../inputs/kp.js';
import { phiAt } from '../inputs/phi.js';
import { inputsAt, scenarioInputs } from '../inputs/inputs.js';
import { CONVENTIONS, RULES } from '../inputs/conventions.js';
import { FLAGS, flagText } from '../inputs/flags.js';
import { G } from '../swpc-scales.js';
import { FEEDS } from '../../../services/ingest/feeds.mjs';
import { DOSE_FLAGS } from '../../../services/ingest/physics.mjs';
import * as SR from '../../../model/index.js';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));
const PHI = read('../../../data/phi_monthly.json');
const REFS = read('../../../data/references.json');
const T = (s) => Date.parse(s);
const H = 3600e3;

test('Kp to thirds, as SWPC writes it', () => {
  assert.deepEqual([0, 0.2, 0.4, 1.6, 2.2, 6.9, 9].map(thirds), [0, 0.33, 0.33, 1.67, 2.33, 7, 9]);
});

test('Kp: the interval holding t, else the estimate of the open interval, else the newest closed one', () => {
  const kp3h = [
    ['2026-11-22T09:00:00Z', 1.67],
    ['2026-11-22T12:00:00Z', 2.33],
  ];
  // t inside a closed interval the data carry (a replay): that interval's value
  assert.deepEqual(kpAt(T('2026-11-22T13:30:00Z'), kp3h).value, 2.33);
  // t in the open interval with 1-minute estimates: the median of the last hour, to thirds
  const kp1m = [];
  for (let m = 0; m < 90; m++)
    kp1m.push([T('2026-11-22T15:00:00Z') + m * 60e3, m === 80 ? 9 : 3.1 + (m % 3) * 0.1]);
  const est = kpAt(T('2026-11-22T16:30:00Z'), kp3h, kp1m);
  assert.equal(est.src, 'swpc_1m_estimate');
  assert.equal(est.value, 3.33, 'one-minute spike ignored by the median');
  assert.deepEqual(est.flags, ['kp_estimated']);
  // no estimate: the newest closed interval while it is no older than kpMaxAgeMin
  const closed = kpAt(T('2026-11-22T16:30:00Z'), kp3h);
  assert.equal(closed.value, 2.33);
  assert.equal(closed.t, '2026-11-22T12:00:00Z');
  // too old: the default, flagged
  const old = kpAt(T('2026-11-22T12:00:00Z') + CONVENTIONS.kpMaxAgeMin * 60e3 + 1, kp3h);
  assert.equal(old.value, CONVENTIONS.kpDefault);
  assert.equal(old.measured, false);
  assert.deepEqual(old.flags, ['kp_default']);
  // the future is never used
  assert.equal(kpAt(T('2026-11-22T10:00:00Z'), kp3h).value, 1.67);
});

test('Kp from the recorded SWPC product', () => {
  const feed = FEEDS.find((f) => f.id === 'kp');
  const rows = feed.normalize(read('../../../services/ingest/test/fixtures/kp.json'));
  const [t0, v] = rows[rows.length - 1];
  const r = kpAt(T(t0) + 4 * H, rows);
  assert.equal(r.value, v);
  assert.equal(r.src, 'swpc_3h');
});

test('phi: the monthly table inside its range, and held with its age past the end', () => {
  const inside = phiAt(T('2009-09-15T00:00:00Z'), PHI);
  assert.equal(inside.value, Math.round(SR.phiForDate(T('2009-09-15T00:00:00Z'), PHI).phi));
  assert.equal(inside.month, '2009-09');
  assert.deepEqual(inside.flags, []);
  const now = phiAt(T('2026-11-22T00:00:00Z'), PHI);
  assert.equal(now.month, PHI.last);
  assert.equal(now.value, PHI.mv[PHI.mv.length - 1]);
  assert.equal(now.age_days, 325, 'from the end of December 2025 to 22 November 2026');
  assert.deepEqual(now.flags, ['phi_held']);
  assert.equal(now.license, 'cite');
});

test('inputs on a quiet day: measured Kp, held phi, no SEP, belts assumed', () => {
  const t = T('2026-11-18T18:15:00Z');
  const pf = FEEDS.find((f) => f.id === 'protons');
  const protons = {
    fields: pf.fields.map((f) => f.name),
    rows: pf.normalize(read('../../../services/ingest/test/fixtures/protons.json')),
  };
  const kp = FEEDS.find((f) => f.id === 'kp').normalize(
    read('../../../services/ingest/test/fixtures/kp.json'),
  );
  const inp = inputsAt({ t, phiTable: PHI, protons, kp, wind: { t: '2026-11-18T18:14:00Z' } });
  assert.equal(inp.t, '2026-11-18T18:15:00Z');
  assert.equal(inp.sep, null);
  assert.equal(inp.kp.measured, true);
  assert.equal(inp.solar.value, 'min');
  assert.equal(inp.solar.measured, false);
  assert.equal(inp.wind.measured, true);
  // every input says what it is: a value, whether it is measured, and on what basis
  for (const k of ['phi', 'kp', 'protons', 'solar', 'wind'])
    assert.ok('value' in inp[k] && typeof inp[k].measured === 'boolean' && inp[k].basis, k);
  assert.equal(inp.protons.measured, true);
  assert.ok(inp.protons.value < RULES.sepEvent.pfu);
  assert.match(inp.protons.basis, /no solar particle event/);
  assert.deepEqual(inp.flags, ['phi_held']);
  assert.equal(inp.conventions, CONVENTIONS);
  // the scenario fields run in the model as they are
  const sc = scenarioInputs(inp);
  assert.deepEqual(sc, { phi: inp.phi.value, kp: inp.kp.value, solar: 'min', sep: null });
  const res = SR.evaluate({ where: 'ip', r_AU: 1, dateMs: t, ...sc });
  assert.ok(SR.integrate(res.E, SR.total(res, 'H'), 10, 1e5) > 0);
});

test('inputs in a storm: the fitted spectrum in rate mode, and the storm cutoff flag', () => {
  const g = read('./fixtures/goes-2003-10.json');
  const t = T('2003-10-29T06:15:00Z');
  const inp = inputsAt({ t, phiTable: PHI, protons: g, kp: [['2003-10-29T06:00:00Z', 9]] });
  assert.ok(inp.sep && inp.sep.band);
  assert.match(inp.sep.basis, /Band function fitted/);
  assert.match(inp.protons.basis, /event is on/);
  assert.ok(inp.flags.includes('storm_cutoffs'));
  assert.ok(inp.flags.includes('sep_ge500_limit'));
  const sc = scenarioInputs(inp);
  assert.equal(sc.sepMode, 'rate');
  assert.deepEqual(sc.sep, { kind: 'band', band: inp.sep.band });
  SR.checkMeasured(sc.sep);
  // no proton rows at all: the SEP is unknown, and says so
  const none = inputsAt({ t, phiTable: PHI });
  assert.ok(none.flags.includes('protons_missing'));
  assert.deepEqual([none.protons.value, none.protons.measured], [null, false]);
});

test('conventions are frozen and agree with the feeds they describe', () => {
  assert.ok(Object.isFrozen(CONVENTIONS) && Object.isFrozen(RULES));
  assert.ok(Object.isFrozen(CONVENTIONS.sepFitBounds) && Object.isFrozen(CONVENTIONS.sepFitChannels));
  const stale = Object.fromEntries(FEEDS.map((f) => [f.id, f.staleMin]));
  assert.equal(CONVENTIONS.protonsMaxAgeMin, stale.protons);
  assert.equal(CONVENTIONS.kpMaxAgeMin, stale.kp);
  assert.deepEqual(
    CONVENTIONS.sepFitChannels.map(([n]) => n),
    FEEDS.find((f) => f.id === 'protons')
      .fields.map((f) => f.name)
      .filter((n) => n !== 'ge1'),
  );
  assert.equal(CONVENTIONS.sepFitStarts.g1.length * CONVENTIONS.sepFitStarts.R0.length, 12);
});

test('every flag the inputs can raise has one text, and its sources resolve', () => {
  const src = ['sepfit.js', 'kp.js', 'phi.js', 'inputs.js']
    .map((f) => fs.readFileSync(new URL(`../inputs/${f}`, import.meta.url), 'utf8'))
    .join('\n');
  const raised = new Set([...src.matchAll(/'((?:sep|kp|phi|protons|storm)_[a-z0-9_]+)'/g)].map((m) => m[1]));
  // Dose now, in the live job, raises its own (services/ingest/physics.mjs).
  for (const code of DOSE_FLAGS) raised.add(code);
  for (const code of raised) assert.ok(FLAGS[code], `${code} is raised but has no text in flags.js`);
  for (const code of Object.keys(FLAGS))
    assert.ok(raised.has(code), `${code} has a text but nothing raises it`);
  for (const [code, f] of Object.entries(FLAGS)) {
    assert.ok(f.text && !/—/.test(f.text), `${code}: text`);
    for (const id of f.refs) assert.ok(REFS.refs?.[id] ?? REFS[id], `${code}: unknown reference ${id}`);
  }
  assert.match(flagText('kp_default'), new RegExp(`Kp ${CONVENTIONS.kpDefault} assumed`));
  assert.match(flagText('protons_missing'), new RegExp(`${CONVENTIONS.protonsMaxAgeMin} minutes`));
  assert.match(flagText('storm_cutoffs'), /G3, Kp 7- or more/);
  // The flag starts where the card's G scale starts G3.
  assert.equal(RULES.stormKp, G.levels[2].min);
  assert.throws(() => flagText('no_such_flag'));
});
