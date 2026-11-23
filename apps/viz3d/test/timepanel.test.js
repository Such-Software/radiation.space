/**
 * The time panel's rules (src/now/timepanel.js): which storms it marks and lists, how it words
 * their peaks, and the tracks' storm lines, on the storm episodes the ingest job wrote for the S1
 * variant of the visual fixture.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  shownEpisodes,
  peakText,
  SHOW_FROM,
  SPANS,
  TRACKS,
  parseDate,
  dateText,
} from '../src/now/timepanel.js';
import { S, R, G } from '../../shared/swpc-scales.js';

const S1 = JSON.parse(
  fs.readFileSync(
    new URL('../../../tools/visual/fixtures/live-s1/latest/storms.json', import.meta.url),
    'utf8',
  ),
);

test('storms are marked from S1, G2 and R3, newest first', () => {
  assert.deepEqual({ ...SHOW_FROM }, { S: 1, G: 2, R: 3 });
  const ep = (scale, level, start) => ({ scale, start, peak: { level, value: 1 } });
  const doc = {
    episodes: [
      ep('G', 1, '2026-11-19T00:00:00Z'),
      ep('G', 2, '2026-11-20T00:00:00Z'),
      ep('R', 2, '2026-11-21T00:00:00Z'),
      ep('R', 3, '2026-11-18T00:00:00Z'),
      ep('S', 1, '2026-11-22T00:00:00Z'),
    ],
  };
  assert.deepEqual(
    shownEpisodes(doc).map((e) => `${e.scale}${e.peak.level}`),
    ['S1', 'G2', 'R3'],
  );
  assert.deepEqual(shownEpisodes(null), []);
  // the fixture's storm, written by the ingest code from SWPC's S level
  const [s1] = shownEpisodes(S1);
  assert.equal(s1.scale, 'S');
  assert.equal(s1.ongoing, true);
  assert.equal(peakText(s1), 'peak 41 pfu');
});

test('peaks are worded in the unit of their scale', () => {
  assert.equal(peakText({ scale: 'S', peak: { value: 1234.5 } }), 'peak 1,235 pfu');
  assert.equal(peakText({ scale: 'S', peak: { value: 14.2 } }), 'peak 14 pfu');
  assert.equal(peakText({ scale: 'G', peak: { value: 6.33 } }), 'Kp 6+');
  assert.equal(peakText({ scale: 'R', peak: { value: 2.1e-4 } }), 'peak X2.1');
  assert.equal(peakText({ scale: 'R', peak: null }), '');
});

test('spans, tracks and their storm lines come from the NOAA scales', () => {
  assert.deepEqual(
    SPANS.map((s) => s.label),
    ['24 h', '7 d', '30 d', 'All'],
  );
  assert.deepEqual(
    TRACKS.map((t) => t.feed),
    ['protons', 'xrays', 'kp', 'wind'],
  );
  assert.equal(TRACKS[0].ref.v, S.levels[0].min);
  assert.equal(TRACKS[1].ref.v, R.levels[0].min);
  assert.equal(TRACKS[2].ref.v, G.levels[0].min);
  assert.equal(parseDate('2003-10-29T06:00'), Date.UTC(2003, 9, 29, 6));
  // the Any date field is plain 24-hour UTC text, never the browser's 12-hour local control
  assert.equal(parseDate(' 2003-10-29 18:05 '), Date.UTC(2003, 9, 29, 18, 5));
  assert.equal(parseDate('1989-10-19'), Date.UTC(1989, 9, 19));
  assert.equal(dateText(Date.UTC(2003, 9, 29, 18, 5, 30)), '2003-10-29 18:05');
  for (const bad of ['2003-02-30', '2003-10-29 24:00', '10/29/2003, 06:00 PM', '1799-12-31', ''])
    assert.equal(parseDate(bad), null, bad);
});
