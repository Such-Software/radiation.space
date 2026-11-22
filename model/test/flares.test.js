/**
 * The flare of each reference SEP event (data/sep_event_flares.json): one entry per event of
 * sep.js, every field consistent with itself, every source in the catalog, and the wiki's table
 * in step with the file.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as SR from '../index.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const FLARES = JSON.parse(read('../../data/sep_event_flares.json')).events;
const REFS = JSON.parse(read('../../data/references.json'));
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec';

test('every reference event has its flare, and nothing else is listed', () => {
  assert.deepEqual(Object.keys(FLARES).sort(), Object.keys(SR.EVENTS).sort());
});

for (const [key, f] of Object.entries(FLARES))
  test(`flare of ${key}: class, site, time and sources agree`, () => {
    if (f.class === null) assert.ok(!f.refs.class && /no goes/i.test(f.note), 'a missing class says why');
    else {
      assert.match(f.class, /^[CMX]\d+\.\d$/, 'GOES class with one decimal');
      assert.ok(SR.goesFlux(f.class) >= 1e-4 && f.refs.class, 'an X-class flare with a source');
    }
    const m = f.site.match(/^([NS])(\d\d)([EW])(\d\d)$/);
    assert.ok(m, `site ${f.site}`);
    assert.equal(f.lat_deg, (m[1] === 'N' ? 1 : -1) * Number(m[2]), 'latitude matches the site');
    assert.equal(f.lon_deg, (m[3] === 'W' ? 1 : -1) * Number(m[4]), 'longitude matches the site');
    assert.ok(f.refs.site, 'the site has a source');
    // The event key names the flare's day (sep2003_oct28: 28 October 2003).
    const [, y, mon, d] = key.match(/^sep(\d{4})_([a-z]{3})(\d\d)$/);
    const t = new Date(f.peak);
    assert.ok(Number.isFinite(t.getTime()), `peak ${f.peak}`);
    assert.deepEqual(
      [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()],
      [Number(y), MONTHS.indexOf(mon) / 3 + 1, Number(d)],
      'the flare peaked on the day the event is named for',
    );
    for (const id of Object.values(f.refs)) assert.ok(REFS[id], `reference ${id} is in data/references.json`);
  });

test('the wiki table lists each flare as the file does', () => {
  const page = read('../../site/wiki/solar-energetic-particles.md');
  for (const f of Object.values(FLARES)) {
    const row = page.split('\n').find((l) => l.startsWith('|') && l.includes(` ${f.site} `));
    assert.ok(row, `no wiki row for ${f.site}`);
    if (f.class) assert.ok(row.includes(` ${f.class} `), `wiki row for ${f.site} lacks ${f.class}`);
    assert.ok(row.includes(` ${f.peak.slice(11, 16)}`), `wiki row for ${f.site} lacks the time of ${f.peak}`);
  }
});
