/**
 * Replay of the server's dose: the history row as the card's compact entry, the row that holds at
 * a time, the reader's loading, and the drawer's inputs from it (live/dosehistory.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORY_FIELDS,
  GAP_MAX_MS,
  entryOf,
  entryAt,
  rangeOf,
  spectrumOf,
  createDoseHistory,
} from '../src/live/dosehistory.js';
import { createPhysics, sig, doseNowEntry } from '../../../services/ingest/physics.mjs';
import MODELS from '../../../data/models.json' with { type: 'json' };
import { doseNow, doseLine, stormText, kpForProbe, phiForProbe } from '../src/now/derived.js';

// A row of the server's history for 2003-10-29 (Halloween storm), as written by history.mjs.
const STORM = [
  '2003-10-29T01:35:00Z',
  'r-b6963b751517',
  916,
  'monthly',
  4.667,
  'gfz_definitive',
  1,
  null,
  null,
  null,
  null,
  'point',
  0.398,
  0.56,
  58.7,
  0.834,
  0.252,
  0.787,
  5430,
  83.6,
  1.15,
  1.37,
  5400,
  83.2,
  'sep_isotropy sep_background_event sep_fallback acr_uncertain trapped_static sep_unvalidated electrons_static',
  '2003-10-28T12:15:00Z',
  [
    [5, 179500],
    [10, 144500],
    [30, 52390],
    [50, 18090],
    [60, 8971],
    [100, 1746],
    [500, 2.62],
  ],
];
const QUIET = [
  '2003-10-29T00:30:00Z',
  'r-b6963b751517',
  916,
  'monthly',
  3,
  'gfz_definitive',
  0,
  ...Array(5).fill(null),
  0.39,
  0.55,
  null,
  null,
  0.25,
  0.78,
  null,
  null,
  1.1,
  1.3,
  null,
  null,
  'trapped_static',
  null,
  null,
];

test('the columns are the ones the server writes', () => {
  assert.deepEqual([...HISTORY_FIELDS], ['t', 'rev', ...createPhysics().fields]);
  assert.equal(STORM.length, HISTORY_FIELDS.length);
});

test('the likely range uses the server factors and rounding', () => {
  const R = doseNowEntry(MODELS).range.mSv;
  for (const mSv of [0.53, 0.794, 1.37, 0.0123, 12.5, 3.3333])
    assert.deepEqual(rangeOf(mSv), [sig(mSv * R[0], 2, -1), sig(mSv * R[1], 2, 1)]);
  // today's card: ISS 0.53 likely 0.37 to 1.1, deep 0.794 likely 0.55 to 1.6
  assert.deepEqual(rangeOf(0.53), [0.37, 1.1]);
  assert.deepEqual(rangeOf(0.794), [0.55, 1.6]);
  assert.equal(rangeOf(null), null);
});

test('a storm row reads as a compact entry with its storm rates and spectrum', () => {
  const e = entryOf(STORM, Date.parse('2003-10-29T01:40:00Z'));
  assert.equal(e.t, '2003-10-29T01:35:00Z');
  assert.equal(e.valid_until, '2003-10-29T01:40:00Z');
  assert.deepEqual(e.deep.slice(0, 4), [0.252, 0.787, 5430, 83.6]);
  assert.deepEqual(e.iss.slice(0, 4), [0.398, 0.56, 58.7, 0.834]);
  assert.deepEqual(e.inputs.kp, [4.667, 'gfz_definitive', null]);
  assert.equal(e.inputs.sep.since, '2003-10-28T12:15:00Z');
  assert.equal(e.inputs.sep.tail, 'point');
  assert.equal(e.inputs.sep.band, undefined);
  assert.equal(e.inputs.sep.table.length, 7);
  assert.ok(e.flags.includes('sep_fallback'));
  assert.deepEqual(spectrumOf(e.inputs.sep), { kind: 'table', table: STORM[26], tail: null });

  // the card prints the storm then, with the rates of this row
  const d = doseNow({
    summary: { derived: e },
    full: null,
    now: Date.parse('2003-10-29T01:36:00Z'),
    sLevel: 3,
  });
  assert.equal(d.ok, true);
  assert.equal(d.storm.kind, 'rates');
  const text = stormText(d.storm, 'Storm protons then');
  assert.match(text, /^Storm protons then: deep space 5,430 µSv\/h, 84 mSv since/);

  // and its rows lead with the storm: 5,430 µSv/h is 130 mSv/day over a quiet 0.787
  const line = Object.fromEntries(d.places.map((p) => [p.id, doseLine(p)]));
  assert.equal(line.deep.kind, 'storm');
  assert.ok(Math.abs(line.deep.total - (0.787 + 5.43 * 24)) < 1e-9);
  assert.equal(line.deep.times, 'about 200×');
  assert.equal(line.iss.times, 'about 4×');
  const under = stormText(d.storm, 'Storm protons then', true);
  assert.match(under, /^Storm and background at this hour's rate\. From the storm since 12:15 UTC 28 Oct: /);
  assert.match(under, /ISS crew 0\.83 mSv, deep space 84 mSv\.$/);
  // a quiet place, or one a weak storm barely changes, keeps its likely range
  assert.equal(doseLine({ mSv_day: 0.61, sep: null }).kind, 'quiet');
  assert.equal(doseLine({ mSv_day: 0.61, sep: { uSv_h: 0.3 } }).kind, 'quiet');
});

test('a fitted row gives a Band spectrum; a quiet row none', () => {
  const band = STORM.slice();
  band.splice(7, 4, 1e6, 1.2, 4.5, 0.2);
  band[26] = null;
  const e = entryOf(band, Date.parse('2003-10-29T02:00:00Z'));
  assert.deepEqual(spectrumOf(e.inputs.sep), { kind: 'band', band: [1e6, 1.2, 4.5, 0.2] });
  const q = entryOf(QUIET, Date.parse('2003-10-29T01:00:00Z'));
  assert.equal(q.inputs.sep, null);
  assert.equal(spectrumOf(q.inputs.sep), null);
  assert.equal(q.deep[2], null);
});

test('the row that holds: the newest at or before t, until the next or the gap limit', () => {
  const rows = [QUIET, STORM];
  assert.equal(entryAt(rows, Date.parse('2003-10-29T00:29:00Z')), null);
  assert.equal(entryAt(rows, Date.parse('2003-10-29T00:30:00Z')).t, QUIET[0]);
  assert.equal(entryAt(rows, Date.parse('2003-10-29T01:34:59Z')).valid_until, STORM[0], 'until the next row');
  assert.equal(entryAt([QUIET], Date.parse('2003-10-29T01:45:00Z')), null, 'past the gap limit');
  assert.equal(entryAt(rows, Date.parse('2003-10-29T01:00:00Z')).t, QUIET[0]);
  assert.equal(entryAt(rows, Date.parse('2003-10-29T01:35:00Z')).t, STORM[0]);
  const last = Date.parse(STORM[0]) + GAP_MAX_MS;
  assert.equal(entryAt(rows, last - 1).valid_until, new Date(last).toISOString().replace('.000Z', 'Z'));
  assert.equal(entryAt(rows, last), null);
});

test('the reader loads the day, and the day before early in a day', async () => {
  const asked = [];
  const files = {
    'live/derived/2003/2003-10-28.ndjson': JSON.stringify(['2003-10-28T23:50:00Z', ...QUIET.slice(1)]) + '\n',
    'live/derived/2003/2003-10-29.ndjson': [QUIET, STORM].map((r) => JSON.stringify(r)).join('\n') + '\n',
  };
  const fetch = async (url) => {
    asked.push(url);
    return files[url] ? { ok: true, text: async () => files[url] } : { ok: false, text: async () => '' };
  };
  const h = createDoseHistory({ fetch, now: () => Date.parse('2026-11-24T12:00:00Z') });
  let loaded = 0;
  const t = Date.parse('2003-10-29T00:10:00Z');
  assert.equal(
    h.at(t, () => loaded++),
    undefined,
  );
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(loaded >= 1);
  assert.deepEqual(asked.sort(), Object.keys(files).sort());
  assert.equal(h.at(t).t, '2003-10-28T23:50:00Z');
  assert.equal(h.at(Date.parse('2003-10-29T02:00:00Z')).deep[2], 5430);
  // a day the server has not derived is empty, not an error
  const far = Date.parse('2003-11-15T12:00:00Z');
  assert.equal(
    h.at(far, () => {}),
    undefined,
  );
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(h.at(far), null);
  // the offline copy never asks
  assert.equal(createDoseHistory({ fetch: null }).at(t), null);
});

test("off live the drawer takes Kp and φ of the server's dose at the clock's time", () => {
  const e = entryOf(STORM, Date.parse('2003-10-29T01:40:00Z'));
  const k = kpForProbe({ live: false, summary: null, now: 0, replay: e });
  assert.equal(k.value, 4.667);
  assert.equal(k.measured, true);
  assert.match(k.basis, /GFZ Potsdam definitive Kp/);
  assert.equal(kpForProbe({ live: false, summary: null, now: 0 }).measured, false);
  const p = phiForProbe({ live: false, summary: null, now: 0, phi: 600, origin: 'scene', replay: e });
  assert.equal(p.value, 916);
  assert.equal(p.server, true);
  // set by the visitor wins
  assert.equal(phiForProbe({ live: false, now: 0, phi: 600, origin: 'you', replay: e }).value, 600);
});
