/**
 * The SEP fit on real GOES data and on synthetic spectra (apps/shared/inputs/sepfit.js).
 *
 * The GOES fixtures are NOAA NCEI 5-minute averages around three proton events, written by
 * tools/build-goes-fixtures.mjs in the row shape of the live `protons` feed. Event start times are
 * those of the SWPC proton event list [swpc_sep_list].
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as F from '../inputs/sepfit.js';
import { RULES, CONVENTIONS } from '../inputs/conventions.js';
import { FEEDS } from '../../../services/ingest/feeds.mjs';
import * as SR from '../../../model/index.js';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));
const goes = (k) => read(`./fixtures/goes-${k}.json`);
const PARITY = read('../../../model/test/fixtures/python_reference.json');
const T = (s) => Date.parse(s);
const [LO, HI] = CONVENTIONS.sepAccept;

function acceptedFit(r, what) {
  assert.ok(r && r.band, `${what}: expected an accepted Band fit, got ${JSON.stringify(r)}`);
  assert.equal(r.fallback, false);
  for (const [name, c] of Object.entries(r.channels)) {
    const ratio = c.fit / c.J;
    if (c.point) assert.ok(ratio >= LO && ratio <= HI, `${what} ${name}: fit/observed ${ratio}`);
    else assert.ok(ratio <= HI, `${what} ${name}: the fit exceeds the upper limit (${ratio})`);
  }
}

test('October 2003: trigger at the SWPC start, Band fit accepted at 2003-10-29 06:15', () => {
  const d = goes('2003-10');
  const r = F.sepAt(d, T('2003-10-29T06:15:00Z'));
  assert.equal(r.since, '2003-10-28T12:15:00Z');
  acceptedFit(r, '2003-10-29 06:15');
  // >=500 MeV from HEPAD: 0.178 pfu against a background of 0.091, a rise of less than the
  // background itself, so an upper limit by the rule (I - B >= B for a point).
  assert.equal(r.channels.ge500.point, false);
  assert.equal(r.tail, 'limit');
  assert.ok(r.flags.includes('sep_ge500_limit'));
  // The event of 26 October was still on until 27 October 18:30, inside the background day.
  assert.ok(r.flags.includes('sep_background_event'));
  const ev = F.events(F.protonSeries(d.fields, d.rows)).map((e) => new Date(e.start).toISOString());
  assert.ok(ev.includes('2003-10-28T12:15:00.000Z'));
});

test('October 1989: Band fit accepted at 1989-10-20 16:05 with >=500 MeV as a point', () => {
  const d = goes('1989-10');
  const r = F.sepAt(d, T('1989-10-20T16:05:00Z'));
  // SWPC lists 13:05; NCEI's 5-minute GOES-7 averages first reach 10 pfu at 13:10.
  assert.ok(Math.abs(T(r.since) - T('1989-10-19T13:05:00Z')) <= 5 * 60e3, r.since);
  acceptedFit(r, '1989-10-20 16:05');
  assert.equal(r.channels.ge500.point, true);
  assert.equal(r.tail, 'point');
  assert.deepEqual(r.flags, ['sep_isotropy']);
  // The parity fixture's measured spectrum of this moment is this fit, held to the engine there.
  const ref = PARITY.spectra['1989-10-20T16:05'].spec.band;
  r.band.forEach((v, i) => assert.ok(Math.abs(v / ref[i] - 1) < 0.01, `band[${i}] ${v} vs ${ref[i]}`));
});

test('September 2017: trigger, then a spectrum at every hour of the event, never a silent failure', () => {
  const d = goes('2017-09');
  for (let t = T('2017-09-10T17:00:00Z'); t <= T('2017-09-11T13:00:00Z'); t += 3600e3) {
    const r = F.sepAt(d, t),
      when = new Date(t).toISOString();
    assert.equal(r.since, '2017-09-10T16:45:00Z', when);
    assert.ok(r.spectrum, `${when}: no spectrum`);
    if (r.fallback) assert.ok(r.flags.includes('sep_fallback'), when);
    else acceptedFit(r, when);
    assert.ok(Number.isFinite(SR.sepIntegral(r.spectrum, 10)), when);
  }
});

test('the fitted spectrum is what the model evaluates: J(>E) at the channels', () => {
  const r = F.sepAt(goes('2003-10'), T('2003-10-29T06:15:00Z'));
  const res = SR.evaluate({ where: 'ip', r_AU: 1, phi: 600, sep: r.spectrum, sepMode: 'rate' });
  for (const [name, E] of CONVENTIONS.sepFitChannels) {
    const c = r.channels[name];
    if (!c.point) continue;
    const J = SR.integrate(res.E, res.data.H.sep, E, 2e4);
    assert.ok(Math.abs(J / c.fit - 1) < 0.05, `${name}: model ${J} against the fit ${c.fit}`);
  }
});

test('a quiet recorded SWPC hour: no event, no flags', () => {
  const feed = FEEDS.find((f) => f.id === 'protons');
  const rows = feed.normalize(read('../../../services/ingest/test/fixtures/protons.json'));
  const fields = feed.fields.map((f) => f.name);
  const t = T(rows[rows.length - 1][0]);
  assert.equal(F.sepAt({ fields, rows }, t), null);
  assert.deepEqual(F.sepAt({ fields, rows }, t + 31 * 60e3), {
    state: 'unknown',
    flags: ['protons_missing'],
  });
});

// ------------------------------------------------------------------ synthetic
const FIELDS = ['ge1', 'ge5', 'ge10', 'ge30', 'ge50', 'ge60', 'ge100', 'ge500'];
const E_OF = { ge1: 1, ge5: 5, ge10: 10, ge30: 30, ge50: 50, ge60: 60, ge100: 100, ge500: 500 };
const BG = { ge1: 1, ge5: 0.3, ge10: 0.25, ge30: 0.22, ge50: 0.22, ge60: 0.22, ge100: 0.2, ge500: 0.2 };
const START = T('2030-01-02T00:00:00Z');
/** A day of quiet background, then an event whose spectrum is `band` from START on. */
function synthetic(band, { gapAt = null } = {}) {
  const rows = [];
  for (let t = START - 26 * 3600e3; t <= START + 6 * 3600e3; t += 300e3) {
    if (gapAt && t >= gapAt[0] && t < gapAt[1]) continue;
    const on = t >= START;
    rows.push([
      new Date(t).toISOString(),
      ...FIELDS.map(
        (f) => BG[f] + (on ? SR.sepIntegral({ kind: 'band', band }, E_OF[f]) / (4 * Math.PI) : 0),
      ),
    ]);
  }
  return { fields: FIELDS, rows };
}

test('synthetic: a Band spectrum over a background is recovered, and a buried channel is a limit', () => {
  const band = [1e5, 0.5, 5, 0.05]; // break at 0.225 GV (27 MeV): 30 to 100 MeV fix g2
  const r = F.sepAt(synthetic(band), START + 3 * 3600e3);
  assert.equal(r.since, new Date(START).toISOString().replace('.000Z', 'Z'));
  acceptedFit(r, 'synthetic');
  r.band.forEach((v, i) => assert.ok(Math.abs(v / band[i] - 1) < 0.02, `band[${i}] ${v} vs ${band[i]}`));
  // >=500 MeV of this spectrum is 0.07 pfu, below its 0.2 pfu background
  assert.equal(r.channels.ge500.point, false);
  assert.ok(Math.abs(r.channels.ge10.B - BG.ge10) < 1e-12, 'background is the median of the quiet day');
  assert.deepEqual(r.flags, ['sep_isotropy', 'sep_ge500_limit']);
});

test('synthetic: a gap breaks the three-point trigger, and a stale feed leaves the SEP unknown', () => {
  const band = [2e6, 1.0, 6.5, 0.12];
  // a 20-minute gap right after the first two points delays the start to the first three after it
  const d = synthetic(band, { gapAt: [START + 10 * 60e3, START + 30 * 60e3] });
  assert.equal(
    F.sepAt(d, START + 3600e3).since,
    new Date(START + 30 * 60e3).toISOString().replace('.000Z', 'Z'),
  );
  assert.equal(F.sepAt(d, START - 3600e3), null, 'quiet before the event');
  assert.deepEqual(F.sepAt(d, START + 7 * 3600e3).flags, ['protons_missing']);
});

test('synthetic: the event start known from earlier runs reaches past the rows', () => {
  const d = synthetic([2e6, 1.0, 6.5, 0.12]);
  const late = { fields: d.fields, rows: d.rows.filter((r) => T(r[0]) >= START + 3600e3) };
  const r = F.sepAt(late, START + 3 * 3600e3, { since: START });
  assert.equal(r.since, new Date(START).toISOString().replace('.000Z', 'Z'));
  assert.ok(r.flags.includes('sep_no_background'));
});

test('fallback: a spectrum no Band function matches becomes a table of the points', () => {
  // a bump at 30 to 60 MeV, flat above: the integral cannot be a Band function within 0.7 to 1.4
  const chans = [
    { E: 5, J: 1e5, point: true },
    { E: 10, J: 9e4, point: true },
    { E: 30, J: 8.5e4, point: true },
    { E: 50, J: 2e3, point: true },
    { E: 60, J: 1.9e3, point: true },
    { E: 100, J: 1.8e3, point: true },
  ];
  assert.equal(F.fitBand(chans).accepted, false);
  assert.deepEqual(
    F.pointTable(chans),
    chans.map((c) => [c.E, c.J]),
  );
  // a point that does not fall below the one before is dropped from the table
  assert.deepEqual(
    F.pointTable([
      { E: 5, J: 10, point: true },
      { E: 10, J: 12, point: true },
      { E: 30, J: 3, point: true },
      { E: 50, J: 1, point: false },
    ]),
    [
      [5, 10],
      [30, 3],
    ],
  );
  assert.equal(F.pointTable([{ E: 5, J: 10, point: true }]), null);
});
