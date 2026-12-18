/**
 * The timeline's rules (live-ux 7): the live window a pause keeps, the mode the clock is in, the
 * names of the clock rates and the date, where a popover goes, and how a simulated event's flare
 * is labeled.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIVE_WINDOW_MS, staysLive, rateLabel, RATES } from '../src/time.js';
import { modeOf, clockText } from '../src/now/timeline.js';
import { parseDate } from '../src/now/timepanel.js';
import { placePop } from '../src/now/pop.js';
import { eventFlare, nearestClass, drawnFlare, flareStatus, siteText, eventDate } from '../src/flares.js';
import * as SR from '../../../model/index.js';

const NOW = Date.UTC(2026, 10, 22, 18, 31, 5);

test('a pause keeps the view live for ten minutes (DECISIONS D12)', () => {
  assert.equal(LIVE_WINDOW_MS, 10 * 60e3);
  assert.ok(staysLive({ playing: true, ms: NOW - 3600e3 }, NOW), 'playing is the present');
  assert.ok(staysLive({ playing: false, ms: NOW - 9 * 60e3 }, NOW));
  assert.ok(staysLive({ playing: false, ms: NOW - LIVE_WINDOW_MS }, NOW));
  assert.ok(!staysLive({ playing: false, ms: NOW - LIVE_WINDOW_MS - 1 }, NOW));
});

test('the mode: live, recorded where the archive covers the day, modeled elsewhere', () => {
  const index = {
    feeds: {
      protons: { first: '2026-11-16', last: '2026-11-22' },
      wind: { first: '2026-11-19', last: '2026-11-22' },
      alerts: { first: '2020-01-01', last: '2026-11-22' },
    },
  };
  assert.equal(modeOf({ live: true, ms: 0 }, null, NOW), 'live');
  assert.equal(modeOf({ live: false, ms: Date.UTC(2026, 10, 20, 3, 10) }, index, NOW), 'recorded');
  assert.equal(modeOf({ live: false, ms: Date.UTC(2026, 10, 16) }, index, NOW), 'recorded');
  // before the first day; alerts are not a measured condition
  assert.equal(modeOf({ live: false, ms: Date.UTC(2026, 10, 15, 23, 59) }, index, NOW), 'modeled');
  assert.equal(modeOf({ live: false, ms: Date.UTC(2003, 9, 28) }, index, NOW), 'modeled');
  // the future is modeled, even on a day the archive lists
  assert.equal(modeOf({ live: false, ms: NOW + 60e3 }, index, NOW), 'modeled');
  // without an index nothing is known to be recorded
  assert.equal(modeOf({ live: false, ms: NOW - 3600e3 }, null, NOW), 'modeled');
});

test('rates read as multiples of real time, then simulated time per second', () => {
  assert.deepEqual(RATES.map(rateLabel), [
    '1×',
    '10×',
    '1 min/s',
    '5 min/s',
    '15 min/s',
    '1 h/s',
    '6 h/s',
    '1 day/s',
    '5 days/s',
  ]);
  assert.equal(rateLabel(600), '10 min/s');
  assert.equal(rateLabel(2), '2×');
});

test('the date, with seconds only where they can be read', () => {
  assert.equal(clockText(NOW), 'Sun 22 Nov 2026 · 18:31:05 UTC');
  assert.equal(clockText(NOW, { seconds: false }), 'Sun 22 Nov 2026 · 18:31 UTC');
  assert.equal(clockText(NOW, { short: true }), '22 Nov 18:31:05 UTC');
  assert.equal(clockText(NOW, { timeOnly: true, seconds: false }), '18:31 UTC');
});

test('any date: 1800 to 2050, read as UTC', () => {
  assert.equal(parseDate('2003-10-28T11:10'), Date.UTC(2003, 9, 28, 11, 10));
  assert.equal(parseDate('1799-12-31T23:59'), null);
  assert.equal(parseDate('2051-01-01T00:00'), null);
  assert.equal(parseDate(''), null);
});

test('a popover sits above its control, inside the window, below when there is no room', () => {
  const W = { W: 1440, H: 900 };
  const r = { left: 600, right: 660, top: 840, bottom: 880, width: 60, height: 40 };
  assert.deepEqual(placePop(r, { w: 200, h: 300 }, W), { x: 530, y: 532 });
  assert.equal(placePop({ ...r, left: 0, right: 60 }, { w: 200, h: 300 }, W).x, 8);
  const top = { left: 600, right: 660, top: 10, bottom: 50, width: 60, height: 40 };
  assert.equal(placePop(top, { w: 200, h: 300 }, W).y, 58);
  assert.equal(placePop(top, { w: 200, h: 300 }, W, { side: 'bottom', align: 'end' }).x, 460);
});

test('every reference event has its recorded flare, drawn with the nearest class the model has', () => {
  for (const key of Object.keys(SR.EVENTS)) {
    const f = eventFlare(key);
    assert.ok(f, key);
    assert.ok(Number.isFinite(f.ms), `${key}: time`);
    assert.ok(Math.abs(f.lon) <= 90, `${key}: longitude`);
    assert.match(eventDate(SR.EVENTS[key].label), /^(\d{1,2} )?[A-Z][a-z]{2} \d{4}$/, key);
  }
  assert.equal(nearestClass('X17.2'), 'X17');
  assert.equal(nearestClass('X13.0'), 'X10');
  assert.equal(nearestClass('X1.0'), 'X1');
  assert.equal(nearestClass('M5'), 'X1');
  assert.equal(nearestClass(null), null);
  assert.deepEqual(drawnFlare('sep2003_oct28'), { flare: 'X17', west: -8 });
  assert.deepEqual(drawnFlare('sep1972_aug04', 'X10'), { flare: 'X10', west: -8 });
  assert.equal(siteText(-8), 'E8');
  assert.equal(siteText(60), 'W60');
});

test("a flare that is not the event's own is labeled illustrative (live-ux 7.5)", () => {
  // the tour's and the storm view's flare, X17 at W60, is not the 2003 flare (S16E08)
  assert.equal(flareStatus({ key: 'sep2003_oct28', flare: 'X17', west: 60 }).recorded, false);
  assert.equal(flareStatus({ key: 'sep2003_oct28', flare: 'X17', west: -8 }).recorded, true);
  assert.equal(flareStatus({ key: 'sep2003_oct28', flare: 'X10', west: -8 }).recorded, false);
  // no GOES class: never "as recorded"
  assert.equal(flareStatus({ key: 'sep1972_aug04', flare: 'X17', west: -8 }).recorded, false);
});
