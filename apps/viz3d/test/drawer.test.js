/**
 * The Dose and spectra drawer's rules: the shared engine (apps/shared/engine) answers the probe's
 * calls as the model does, the probe's spectrum spec, the Kp its scenario takes, and when the dose
 * tab says its numbers are not the Now card's. The engine client's own rules (workers, fallbacks,
 * latest call per channel) are tested in apps/shared/test.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as SR from '../../../model/index.js';
import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };
import SHIELD from '../../../data/shield_data.json' with { type: 'json' };
import { createHandler } from '../../shared/engine/handle.js';
import { probeScenario } from '../../shared/scenario.js';
import { spectrumSpec, SHELLS } from '../src/probe.js';
import { kpForProbe, notNowReason, KP_DEFAULT } from '../src/hud/panels.js';

const NOW = Date.UTC(2026, 10, 22, 18, 30);
const ISS = { kind: 'orbit', key: 'c_400_51.6' };
const QUIET = { phi: 600, solar: 'min', kp: 2, event: { on: false }, ms: NOW };

test('the shell list is the Geant4 table', () => {
  assert.deepEqual(SHELLS, SHIELD.thicknesses);
});

test('the scenario: the probe place, Kp as given, a simulated event at its peak', () => {
  const sc = probeScenario({ ...QUIET, kp: 5.33 }, ISS, ORBITS);
  assert.equal(sc.where, 'orbit');
  assert.equal(sc.orbit.key, 'c_400_51.6');
  assert.equal(sc.kp, 5.33);
  assert.equal(sc.sep, null);
  const ev = probeScenario(
    { ...QUIET, event: { on: true, key: 'sep1989_sep29', flare: 'X10', neutrons: true } },
    { kind: 'ip', r_AU: 1, hlon: 30 },
    ORBITS,
  );
  assert.equal(ev.sep, 'sep1989_sep29');
  assert.equal(ev.sepMode, 'average', 'an event without a peak spectrum uses its average');
  assert.equal(ev.flare, 'X10');
  assert.equal(ev.r_AU, 1);
  assert.throws(() => probeScenario(QUIET, { kind: 'orbit', key: 'nowhere' }, ORBITS));
});

test('the engine gives the numbers the model gives, and the dose rows by result id', () => {
  const handle = createHandler();
  const sc = probeScenario(QUIET, ISS, ORBITS);
  const out = handle('probe', { sc, shield: 10, stripWall: SR.ISS_INTERIOR.id });
  const raw = SR.evaluate(sc);
  assert.deepEqual(Array.from(out.raw.data.H.gcr), Array.from(raw.data.H.gcr));
  assert.equal(
    out.dose.mSv_day,
    SR.dose(SR.shield(raw, 10, SHIELD), SHIELD, ['sep', 'solar_n'], false).mSv_day,
  );
  assert.deepEqual(out.strip, SR.orbitDose(raw, SR.ISS_INTERIOR.id, SHIELD));
  const rows = handle('doses', { rid: out.rid, wall: 10 });
  assert.deepEqual(
    rows.rate.map((r) => r.perDay),
    SR.computeDoses(raw, 10, SHIELD).map((r) => r.perDay),
  );
  assert.throws(() => handle('nope', {}));
});

test('the spectrum: a series per component, the total, ions per nucleon', () => {
  const raw = SR.evaluate(probeScenario(QUIET, ISS, ORBITS));
  const p = spectrumSpec(raw, 'H');
  const ids = p.series.map((s) => s.id);
  assert.ok(ids.includes('gcr') && ids.includes('trapped'));
  assert.equal(ids.at(-1), 'total');
  assert.ok(p.y.domain[0] > 0 && p.y.domain[1] > p.y.domain[0]);
  assert.match(p.y.label, /per MeV$/);
  const fe = spectrumSpec(raw, 'Fe');
  assert.match(fe.x.label, /MeV\/n/);
  assert.match(fe.y.label, /per MeV\/n$/);
  const pi = spectrumSpec(raw, 'pi');
  assert.equal(pi.series.length, 0, 'no pions outside a wall');
});

test('Kp for the probe: the Now card dose input while live, else SWPC, else the default', () => {
  const derived = {
    valid_until: new Date(NOW + 600e3).toISOString(),
    inputs: { kp: [4.33, 'swpc_3h', '2026-11-22T15:00:00Z'] },
  };
  const feeds = {
    kp: { newest: '2026-11-22T15:00:00Z', valid_until: new Date(NOW + 3600e3).toISOString(), kp: 3.67 },
  };
  assert.deepEqual(kpForProbe({ live: true, summary: { feeds, derived }, now: NOW }).value, 4.33);
  assert.equal(kpForProbe({ live: true, summary: { feeds }, now: NOW }).value, 3.67);
  const stale = { ...derived, valid_until: new Date(NOW - 1).toISOString() };
  assert.equal(kpForProbe({ live: true, summary: { feeds, derived: stale }, now: NOW }).value, 3.67);
  const off = kpForProbe({ live: false, summary: { feeds, derived }, now: NOW });
  assert.equal(off.value, KP_DEFAULT);
  assert.equal(off.measured, false);
  assert.equal(kpForProbe({ live: true, summary: null, now: NOW }).value, KP_DEFAULT);
});

test("the dose tab says why it is not the Now value, at the card's place only", () => {
  const base = {
    atIss: true,
    wall: SR.ISS_INTERIOR.id,
    live: true,
    event: false,
    phi: { value: 600, origin: 'default' },
    solar: { value: 'min', origin: 'default' },
    server: { phi: [600, 'default'] },
  };
  assert.equal(notNowReason(base), null);
  assert.equal(notNowReason({ ...base, atIss: false, live: false }), null);
  assert.equal(notNowReason({ ...base, phi: { value: 800, origin: 'you' } }), 'φ set by you');
  assert.equal(
    notNowReason({ ...base, server: { phi: [908, 'monthly', '2025-12'] } }),
    'φ 600 MV here, 908 MV for the card',
  );
  assert.equal(
    notNowReason({ ...base, live: false, event: true, wall: 10 }),
    'a simulated event is running, the clock is not live, a different wall',
  );
});

test('Probe totals follow the dose controls even with the Dose tab hidden and ignore late results', async () => {
  const { DosePanel } = await import('../src/dose.js');
  const pending = [];
  const summaries = [];
  const panel = new DosePanel(
    { querySelector: () => ({}), classList: { add() {}, remove() {} }, addEventListener() {} },
    { call: () => new Promise((resolve) => pending.push(resolve)) },
  );
  panel.isVisible = () => false;
  panel.needsSummary = () => true;
  panel.onSummary = (...args) => summaries.push(args);
  const rows = (perDay) => [{ id: 'crew', perDay }];
  panel.update({ rid: 1 }, 'point', [], { on: false });
  panel.defaultWall(SR.ISS_INTERIOR.id);
  panel.update({ rid: 2 }, 'ISS', [], { on: false });
  pending[1]({ rate: rows(0.00045) });
  await Promise.resolve();
  assert.match(summaries.at(-1)[0], /450 µSv/);
  assert.match(summaries.at(-1)[1], /1 day · ISS interior/);
  const count = summaries.length;
  pending[0]({ rate: rows(0.004) });
  await Promise.resolve();
  assert.equal(summaries.length, count);
  panel.dur = 30;
  panel.render();
  assert.match(summaries.at(-1)[0], /13.5 mSv/);
  panel.defaultWall(10);
  panel.update({ rid: 3 }, 'storm', [], { on: true, evRid: 4 });
  pending[2]({ rate: rows(2), event: rows(0.132 * 86400) });
  await Promise.resolve();
  assert.match(summaries.at(-1)[0], /132 mSv/);
  assert.match(summaries.at(-1)[1], /storm only · 10 g\/cm² Al/);
});
