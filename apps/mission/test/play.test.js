/**
 * How the game loads its table and how a few play rules behave: the page's table element (both
 * forms the build writes) read by loadData, the long storm beat's speed-up, the push-off grace,
 * and Assist's trips to the rack, played headless through a stormy window.
 */
import './data-load.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DATA_ELEMENT, DAY_MS, HOUR_MS, storm } from '../src/data.js';
import { hostedTable, inlineTable, minify, putTable, TABLE_SLOT } from '../../../tools/lib/table-slot.mjs';
import { planMission } from '../src/sim/plan.js';
import { Run } from '../src/sim/run.js';
import { instance } from '../src/sim/storms.js';
import { sectorDepths, thinnest } from '../src/sim/dose.js';
import { setting } from '../src/settings.js';
import { Cabin } from '../src/game/cabin.js';
import { body, move, inShelter, H, STATIONS, W } from '../src/game/ship.js';
import { dayText, stormClock } from '../src/game/hud.js';
import { placeLabel, worldView } from '../src/game/view.js';

const TABLE = fs.readFileSync(new URL('../../../data/mission.json', import.meta.url), 'utf8');
/** A fresh copy of data.js, with no table loaded yet. */
let fresh = 0;
const freshData = () => import(`../src/data.js?fresh=${++fresh}`);
/** A document holding one element parsed from the build's HTML for it. */
function docWith(html) {
  const m = html.match(/^<(\w+)([^>]*)>(?:([\s\S]*)<\/\1>)?$/);
  assert.ok(m, `parsable element: ${html.slice(0, 80)}`);
  const attr = (k) => m[2].match(new RegExp(`\\b${k}="([^"]*)"`))?.[1];
  const el = { tagName: m[1].toUpperCase(), id: attr('id'), href: attr('href'), textContent: m[3] ?? '' };
  return { getElementById: (id) => (id === el.id ? el : null) };
}

test('table: the template marks its spot, and the build fills it under the id the game reads', () => {
  const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(page.includes(TABLE_SLOT));
  assert.equal(DATA_ELEMENT, 'mission-data');
  const filled = putTable(page, hostedTable(DATA_ELEMENT, 'x.json'));
  assert.ok(!filled.includes(TABLE_SLOT) && filled.includes(`id="${DATA_ELEMENT}"`));
  assert.throws(() => putTable('<head></head>', 'x'), /no <!--table-->/);
});

test('table: the one-file copy carries it inline, and loadData parses it', async () => {
  const D = await freshData();
  const html = inlineTable(D.DATA_ELEMENT, minify(TABLE));
  const m = await D.loadData(docWith(html));
  assert.deepEqual(m, JSON.parse(TABLE));
  assert.equal(D.CAREER_MSV, m.limits.career_mSv);
  assert.ok(D.storm('2003-10-28'));
  // no text in the table can close its element
  const tricky = minify(JSON.stringify({ note: '</script><b>' }));
  const inner = inlineTable('x', tricky).match(/^<script[^>]*>(.*)<\/script>$/)[1];
  assert.ok(!inner.includes('<'));
  assert.deepEqual(JSON.parse(inner), { note: '</script><b>' });
});

test('table: a hosted page preloads it, and loadData fetches that href once', async () => {
  const D = await freshData();
  const html = hostedTable(D.DATA_ELEMENT, '../assets/mission-data-abc.json');
  assert.match(html, /rel="preload"/);
  assert.match(html, /as="fetch"/);
  const asked = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => (asked.push(url), { ok: true, json: async () => JSON.parse(TABLE) });
  try {
    const doc = docWith(html);
    await D.loadData(doc);
    await D.loadData(doc);
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(asked, ['../assets/mission-data-abc.json']);
  assert.ok(D.DATA && D.DEPTHS.length);
});

test('table: loadData rejects a page with no table, and a failed fetch', async () => {
  const D = await freshData();
  await assert.rejects(D.loadData({ getElementById: () => null }), /names no mission data/);
  const real = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 404 });
  try {
    await assert.rejects(D.loadData(docWith(hostedTable(D.DATA_ELEMENT, 'gone.json'))), /HTTP 404/);
  } finally {
    globalThis.fetch = real;
  }
});

test('storm clock: a beat that runs past its length speeds up, the true storm time kept', () => {
  const plan = planMission({ mode: 'w', win: 2003, tr: 'eco', wall: 10 });
  const run = new Run(plan);
  for (let k = 0; k < 1e5 && !run.episode; k++) {
    run.step(1 / 30, { locs: ['hab', 'hab', 'hab', 'hab'] });
    if (run.hold) run.resume();
  }
  assert.ok(run.episode, 'a storm beat opens');
  const cfg = setting('stormClock');
  const at = (play) => ((run.episode.play = play), run.rate());
  const base = at(0);
  assert.equal(at(cfg.longBeatSec), base);
  assert.ok(Math.abs(at(cfg.longBeatSec + cfg.longBeatRampSec) / base - 2) < 1e-9);
  run.reduced = true;
  assert.ok(Math.abs(at(0) - base / 1.5) < 1e-9);
});

test('push-off: a push just after leaving a rail still counts, once', () => {
  const off = (offWall, pushedOff = false) => {
    const b = { ...body(860, 280), nx: 1, ny: 0, offWall, pushedOff };
    return { b, r: move(b, { x: 1, y: 0 }, 1 / 120) };
  };
  const { b, r } = off(0.05);
  assert.ok(r.pushed, 'within the grace');
  assert.ok(b.vx > 100);
  assert.ok(!off(0.3).r.pushed, 'too late: a nudge');
  assert.ok(!off(0.05, true).r.pushed, 'one push per touch');
});

test('Assist: in a big storm it fetches until the shelter meets the guideline, at any flux', () => {
  const plan = planMission({ mode: 'w', win: 2003, tr: 'eco', wall: 10 });
  const run = new Run(plan);
  const cabin = new Cabin(plan, run);
  let flux = 0;
  run.fluxNow = () => flux;
  const big = instance(storm('2003-10-28'));
  assert.ok(big.full);
  const { stopPfu } = setting('assist');
  // a small storm: no trips
  cabin.focusStorm = { ...big, full: false };
  assert.equal(cabin.fetching(), false);
  cabin.focusStorm = big;
  // under the guideline, trips whatever the flux
  for (flux of [10, stopPfu * 10]) assert.equal(cabin.fetching(), true, `${flux} pfu, short`);
  // at the guideline, more trips only while the flux is low
  const d0 = sectorDepths(plan.wall, plan.shelter, run.panels);
  run.panels = d0.map((d) => Math.max(0, Math.ceil((plan.guideline - d) / 10)));
  assert.ok(thinnest(sectorDepths(plan.wall, plan.shelter, run.panels)) >= plan.guideline);
  flux = 10;
  assert.equal(cabin.fetching(), true);
  flux = stopPfu * 10;
  assert.equal(cabin.fetching(), false);
});

test('Assist: flown through the 2003 window, the shelter meets the guideline at every big peak', () => {
  const plan = planMission({ mode: 'w', win: 2003, tr: 'eco', wall: 10 });
  const run = new Run(plan);
  const cabin = new Cabin(plan, run, { seed: 1 });
  const dt = 1 / 60;
  for (let k = 0; k < 60 * 600 && !run.done; k++) {
    cabin.update(dt, cabin.assist(), { assisting: true });
    const ff = cabin.storm && inShelter(cabin.me) && cabin.ready(true);
    for (const e of run.step(dt, { locs: cabin.locs(), ff })) {
      if (e.type === 'alert') cabin.alert(e.st);
      if (e.type === 'clear') cabin.clear();
      if (e.type === 'tcm') run.resume();
    }
  }
  assert.ok(run.done);
  assert.ok(run.checks.length >= 2, 'the window has big storms');
  for (const c of run.checks) assert.ok(c.ok, `${c.id}: thinnest ${c.thinnest} g/cm²`);
});

test('launch: the day counter does not start at zero, and the storm clock says from when', () => {
  const plan = planMission({ mode: 'w', win: 2003, tr: 'eco', wall: 10 });
  const run = new Run(plan);
  assert.equal(dayText(run, plan, true), 'Launch day');
  run.step(1 / 120, { locs: [] });
  run.t = plan.depMs + 85.4 * DAY_MS;
  assert.equal(dayText(run, plan), `Day 85 of ${plan.days}`);
  run.t = plan.arrMs + DAY_MS;
  assert.equal(dayText(run, plan), `Day ${plan.days} of ${plan.days}`);
  const st = { flareMs: 0, onsetMs: 40 * 60000 };
  assert.equal(stormClock(st, 20 * 60000), '20 min after the flare');
  assert.equal(stormClock(st, st.onsetMs + 6 * HOUR_MS), '6 h after first protons');
});

test('labels: every cabin label stays inside the screen, and clear of the one before it', () => {
  // the phones whose labels were cut off: the ship stands upright there
  for (const [w, h] of [
    [390, 844],
    [360, 640],
  ]) {
    const v = worldView({ w, h }, W, H, { top: 118 });
    assert.equal(v.rot, true, `${w}x${h}`);
    const bounds = [4, 122, w - 4, h - 4];
    const taken = [];
    for (const st of STATIONS) {
      const p = v.toScreen(st.x, st.y);
      const at = placeLabel([[p.x, p.y - 24], [p.x, p.y + 24]], 96, 16, bounds, taken); // prettier-ignore
      const [l, t, r, b] = at.box;
      assert.ok(l >= bounds[0] && t >= bounds[1] && r <= bounds[2] && b <= bounds[3], `${w}: ${st.id}`);
      assert.equal(at.covers, 0, `${w}: ${st.id}`);
    }
  }
  assert.equal(worldView({ w: 1440, h: 810 }, W, H).rot, false);
});
