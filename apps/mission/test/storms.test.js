/**
 * Storms per window as the design counts them (section 4.3 and 5.8), and the Launch now draw.
 */
import './data-load.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { windowById, allStorms } from '../src/data.js';
import {
  historicalStorms,
  drawnStorms,
  analogWindow,
  todaysStorm,
  instance,
  alertNote,
} from '../src/sim/storms.js';

test('cycle-23 windows: three of six meet no Top 30 storm on Economy', () => {
  const count = (id, tr = 'eco') => historicalStorms(windowById(id), tr).storms.length;
  assert.equal(count(1996), 0);
  assert.equal(count(1999), 0);
  assert.equal(count(2007), 0);
  assert.ok(count(2001) >= 4);
  assert.equal(count(2003), 4);
  assert.equal(count(2005), 1);
  // The 1999 cruise hears NOAA alerts it cannot count
  assert.ok(historicalStorms(windowById(1999), 'eco').alerts.length >= 4);
});

test('storms: of the library spectra only Halloween 2003 and 4 Nov 2001 meet a cruise', () => {
  const lib = new Set();
  for (const id of [1996, 1999, 2001, 2003, 2005, 2007])
    for (const tr of ['eco', 'std', 'fast'])
      for (const s of historicalStorms(windowById(id), tr).storms) if (s.library) lib.add(s.library);
  assert.deepEqual([...lib].sort(), ['sep2001_nov04', 'sep2003_oct28']);
});

test('storms: flares come before their protons, backside storms have none', () => {
  for (const s of allStorms()) {
    const st = instance(s);
    if (st.flareMs != null) assert.ok(st.flareMs < st.onsetMs, s.id);
    assert.ok(st.maxMs >= st.onsetMs && st.clearMs > st.maxMs, s.id);
    if (st.backside) assert.equal(st.flareClass, null, s.id);
  }
});

test('storms: a front-side flare with no lead time is named, not called backside', () => {
  // Four front-side storms list their flare maximum at or after the proton onset
  const byId = new Map(allStorms().map((s) => [s.id, s]));
  const want = {
    '2001-11-22': '<b>M9 flare</b> at 15° south, 34° west on the Sun. Protons already rising.',
    '2003-10-29': '<b>X10 flare</b> at 15° south, 2° west on the Sun. Protons already rising.',
    '2003-11-02': '<b>X8.3 flare</b> at 14° south, 56° west on the Sun. Protons already rising.',
    '2005-01-20': '<b>X7.1 flare</b> at 14° north, 61° west on the Sun. Protons already rising.',
  };
  for (const [id, note] of Object.entries(want)) {
    const st = instance(byId.get(id));
    assert.equal(st.flareMs, null, id);
    assert.equal(st.backside, false, id);
    assert.equal(alertNote(st).replace(/<\/?span[^>]*>/g, ''), note, id);
  }
  for (const s of allStorms()) {
    const st = instance(s);
    if (st.flareMs != null) assert.equal(alertNote(st), null, s.id);
    else if (st.backside) assert.match(alertNote(st), /No flare seen/, s.id);
    else assert.doesNotMatch(alertNote(st), /No flare seen/, s.id);
  }
});

test('Launch now: the analog window by phi, a seeded draw, today’s storm', () => {
  assert.equal(analogWindow(900).win.id, 2003);
  assert.equal(analogWindow(460).win.id, 2007);
  const dep = Date.parse('2026-11-22');
  const a = drawnStorms('20261122', dep, 295, 908),
    b = drawnStorms('20261122', dep, 295, 908);
  assert.deepEqual(
    a.storms.map((s) => [s.id, s.onsetMs]),
    b.storms.map((s) => [s.id, s.onsetMs]),
  );
  for (const s of a.storms) {
    assert.ok(s.onsetMs > dep && s.onsetMs < dep + 295 * 86400000);
    assert.equal(s.kind, 'drawn');
  }
  // at solar minimum's rate (no storms in 2007), nothing is drawn
  assert.equal(drawnStorms('20261122', dep, 295, 470).storms.length, 0);
  assert.equal(todaysStorm(0, 0.2, dep), null);
  const t = todaysStorm(2, 300, dep);
  assert.equal(t.s, 2);
  assert.equal(t.flareMs, null);
  assert.ok(t.onsetMs > dep);
});
