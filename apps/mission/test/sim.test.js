/**
 * The mission sim: plans, the storm profile, dose lookups, the shelter's sector sum and the run.
 */
import './data-load.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DATA, DAY_MS, gcrRate, windowById, launchSample } from '../src/data.js';
import { planMission, estimate, windowNow, dailyChoice, tcmTimes } from '../src/sim/plan.js';
import { received, flux, instance, sOf } from '../src/sim/storms.js';
import {
  shelterFor,
  sectorDepths,
  bestPanels,
  panelsToReach,
  slotCapacity,
  stormAt,
} from '../src/sim/dose.js';
import { Run, autoplay, CREW } from '../src/sim/run.js';
import { shipXYZ, marsXYZ, earthXYZ } from '../src/sim/ephem.js';
import { storm } from '../src/data.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

test('cosmic rays: the table at its grid points, and the minimum past 30 g/cm²', () => {
  const D = DATA.depths.gcm2;
  const i = DATA.gcr.phi.indexOf(800);
  near(gcrRate(800, 1, 10), DATA.gcr.mSv_day[0][i][D.indexOf(10)], 1e-12, 'grid point');
  // The model's crew GCR dose has a minimum near 30 g/cm² and rises again (Slaba et al. 2017).
  assert.ok(gcrRate(800, 1, 30) < gcrRate(800, 1, 10));
  assert.ok(gcrRate(800, 1, 60) > gcrRate(800, 1, 30));
  // Higher phi, quieter cosmic rays.
  assert.ok(gcrRate(1000, 1, 10) < gcrRate(500, 1, 10));
});

test('ephemeris: the stored conic leaves Earth and reaches Mars', () => {
  for (const id of [1996, 2003, 2026]) {
    const w = windowById(id);
    for (const k of ['eco', 'fast']) {
      const t = w.transits[k];
      const dep = Date.parse(t.dep),
        arr = dep + t.days * DAY_MS;
      const d0 = Math.hypot(...shipXYZ(t.conic, dep, dep).map((x, j) => x - earthXYZ(dep)[j]));
      const d1 = Math.hypot(...shipXYZ(t.conic, dep, arr).map((x, j) => x - marsXYZ(arr)[j]));
      assert.ok(d0 < 0.01, `${id} ${k} departs ${d0} AU from Earth`);
      assert.ok(d1 < 0.01, `${id} ${k} arrives ${d1} AU from Mars`);
    }
  }
});

test('storm profile: the received share is monotonic, the generator pre-peak share, all at clear', () => {
  const st = instance(storm('2003-10-28'));
  let last = 0;
  for (let h = 0; h <= 100; h += 0.5) {
    const r = received(st, h);
    assert.ok(r >= last - 1e-12, `monotonic at ${h} h`);
    last = r;
  }
  near(received(st, st.riseH), storm('2003-10-28').profile.pre, 2e-3, 'share before the peak');
  near(received(st, (st.clearMs - st.onsetMs) / 3600000), 1, 1e-9, 'all at clear');
  near(flux(st, st.riseH), st.P, 1e-6, 'peak flux');
  assert.equal(sOf(29500), 4);
  assert.equal(st.where, 'S16E08');
});

test('shelter: capacity never passes the cap, best panels go to the thinnest walls', () => {
  for (const wall of [3, 10, 20, 30, 60])
    for (const s of [0, 10, 20]) assert.ok(wall + s + 10 * slotCapacity(wall, s) <= 95);
  const sh = shelterFor(3);
  const st = instance(storm('2003-10-28'));
  const p = bestPanels(st, 3, sh, 3);
  // three panels: each to one of the three bare sectors
  sh.forEach((sec, k) => assert.equal(p[k], sec.structure === 0 ? 1 : 0));
  assert.equal(panelsToReach(3, sh, 20), 9);
  assert.equal(panelsToReach(10, sh, 20), 3);
  assert.equal(panelsToReach(20, sh, 20), 0);
  const bare = stormAt(st, sectorDepths(3, sh, [0, 0, 0, 0, 0, 0, 0, 0]));
  const built = stormAt(st, sectorDepths(3, sh, bestPanels(st, 3, sh, 9)));
  assert.ok(built < bare / 2, `nine panels cut Halloween from ${bare} to ${built}`);
});

test('plans: a cycle-23 window, Launch now in the open 2026 window, Daily', () => {
  const p = planMission({ mode: 'w', win: 2003, tr: 'eco', wall: 20 });
  assert.equal(p.winId, 2003);
  assert.deepEqual(
    p.storms.map((s) => s.id),
    ['2003-10-28', '2003-10-29', '2003-11-02', '2003-11-04'],
  );
  assert.equal(p.seed, windowById(2003).transits.eco.dep.replace(/-/g, ''));
  assert.equal(p.tcms.length, 2);
  for (const t of p.tcms) assert.ok(t.ms > p.depMs && t.ms < p.arrMs);

  const now = Date.parse('2026-11-22T12:00:00Z');
  assert.equal(windowNow(now).id, 2026);
  const n = planMission({ mode: 'n', tr: 'eco', wall: 10, now });
  assert.equal(n.winId, 2026);
  assert.equal(n.seed, '20261122'); // launch today, on the window's sample nearest today
  assert.equal(n.phiFixed, DATA.phi.mv.at(-1));
  assert.ok(n.storms.every((s) => s.kind === 'drawn'));
  assert.ok(n.storms.length <= 4);
  // the same day draws the same storms
  const n2 = planMission({ mode: 'n', tr: 'eco', wall: 10, now: now + 3600000 });
  assert.deepEqual(
    n2.storms.map((s) => [s.id, s.onsetMs]),
    n.storms.map((s) => [s.id, s.onsetMs]),
  );
  const d = planMission({ mode: 'd', wall: 10, seed: '20261122' });
  const c = dailyChoice('20261122');
  assert.equal(d.winId, c.win);
  assert.equal(d.tr, c.tr);
  assert.ok(launchSample(windowById(2026), now));
});

test('plans: TCMs stay off storms', () => {
  const p = planMission({ mode: 'w', win: 2001, tr: 'eco', wall: 10 });
  const t = tcmTimes(p.depMs, p.days, p.storms, p.seed);
  for (const m of t)
    for (const s of p.storms)
      assert.ok(m.ms < (s.flareMs ?? s.onsetMs) - DAY_MS + 1 || m.ms > s.clearMs, `TCM-${m.n} in ${s.id}`);
});

test('run: the quiet 1996 cruise is cosmic rays only, and matches the estimate', () => {
  const p = planMission({ mode: 'w', win: 1996, tr: 'eco', wall: 10 });
  const { run, events } = autoplay(p);
  assert.ok(run.done);
  assert.equal(events.filter((e) => e.type === 'alert').length, 0);
  assert.equal(events.filter((e) => e.type === 'tcm').length, 2);
  const crew = run.crewDose();
  assert.equal(crew.storm, 0);
  near(crew.mSv, estimate(p).total, 0.01 * crew.mSv, 'run against estimate');
  // About two thirds of a career limit from cosmic rays alone, behind 10 g/cm² (design 4.3).
  assert.ok(crew.mSv > 330 && crew.mSv < 480, `1996 crew dose ${crew.mSv}`);
});

test('run: Halloween 2003, the shelter and panels cut the storm dose', () => {
  const p = planMission({ mode: 'w', win: 2003, tr: 'eco', wall: 10 });
  const bare = autoplay(p);
  const built = autoplay(p, { placePanels: (st, run) => bestPanels(st, p.wall, p.shelter, p.panels) });
  assert.equal(
    bare.events.filter((e) => e.type === 'clear').length,
    built.events.filter((e) => e.type === 'clear').length,
  );
  const a = bare.run.crewDose(),
    b = built.run.crewDose();
  assert.ok(b.storm < a.storm, `panels: ${b.storm} < ${a.storm}`);
  near(a.gcr, b.gcr, 0.02 * a.gcr, 'cosmic rays barely change');
  // Every storm's whole dose was received by the crew.
  const exp = p.storms.reduce(
    (s, st) => s + stormAt(st, sectorDepths(p.wall, p.shelter, bestPanels(st, p.wall, p.shelter, p.panels))),
    0,
  );
  near(b.storm, exp, 0.03 * exp, 'storm dose in the shelter');
  const clear = built.events.find((e) => e.type === 'clear').debrief;
  assert.ok(clear.noShelter > clear.crew * 2);
  assert.ok(built.run.checks.length >= 2);
});

test('run: someone outside during a storm takes the hull dose for the share that arrived', () => {
  const p = planMission({ mode: 'w', win: 2005, tr: 'eco', wall: 3 });
  const run = new Run(p);
  for (let k = 0; k < 400000 && !run.done; k++) {
    const ev = run.step(1 / 30, { locs: ['hab', 'shelter', 'shelter', 'shelter'] });
    if (ev.some((e) => e.type === 'tcm')) run.resume();
  }
  const st = p.storms[0];
  const you = run.persons[0],
    crew = run.persons[1];
  near(you.storm, stormAt(st, [3]), 0.02 * you.storm, 'outside the whole storm');
  assert.ok(crew.storm < you.storm / 2);
  assert.equal(CREW.length, 4);
});

test('Launch now takes the phi the live dose uses, when it is newer than the bundled series', async () => {
  const { phiNow } = await import('../src/sim/cycle.js');
  const NOW = Date.parse('2026-11-22T12:00:00Z');
  const bundled = phiNow(null, NOW);
  assert.equal(bundled.src, 'bundled');
  const live = { derived: { inputs: { phi: [777, 'monthly', '2099-01'] } } };
  assert.deepEqual([phiNow(live, NOW).phi, phiNow(live, NOW).src], [777, 'live']);
  const old = { derived: { inputs: { phi: [777, 'monthly', '1999-01'] } } };
  assert.equal(phiNow(old, NOW).src, 'bundled');
});
