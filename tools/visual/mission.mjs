#!/usr/bin/env node
/**
 * Play Fly to Mars in a real browser and check what a unit test cannot: the title's one main
 * action, the launch hold, saving and resuming (to the last digit), the way out, damaged saves,
 * links, and that no cabin label leaves a phone's screen.
 *
 *   node tools/visual/mission.mjs [--dist path/to/dist]
 *
 * The page's clock is ours, so minutes of play take seconds.
 */
import path from 'node:path';
import { repoRoot } from '../lib/files.mjs';
import { launch, serveSite } from './browser.mjs';

const ROOT = repoRoot(import.meta.url);
const at = process.argv.indexOf('--dist');
const dist = at >= 0 ? path.resolve(process.argv[at + 1]) : path.join(ROOT, 'dist');
const T = Date.parse('2026-12-31T12:00:00Z');
const RESULT = '?v=1&m=w&w=2003&tr=eco&wall=20&s=20030608&r=290_5_1';
const DESKTOP = [1440, 810];

const { browser } = await launch({ tool: 'mission' });
const server = await serveSite(dist);
let failed = 0;
const check = (ok, what, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || !detail ? '' : `: ${detail}`}`);
  if (!ok) failed++;
};
const errors = [];

/** The game in a new browser, with `run` (a save's text) and `assist` already stored. */
async function open(query = '', { size = DESKTOP, run = null, assist = false } = {}) {
  const [width, height] = size;
  const phone = width < 700;
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(
    ([run, assist]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      if (run != null) localStorage.setItem('mission.run', run);
      if (assist) localStorage.setItem('mission.assist', '1');
    },
    [run, assist],
  );
  await page.addInitScript(() => {
    // every save written, and every label drawn with where it fell on the canvas
    window.saves = [];
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'mission.run') window.saves.push(v);
      return set.call(this, k, v);
    };
    window.labels = new Map();
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      if (this.canvas.id === 'stage') {
        const m = this.measureText(text);
        const p = this.getTransform().transformPoint({ x, y });
        const s = this.canvas.width / this.canvas.clientWidth;
        const box = [
          p.x / s - m.actualBoundingBoxLeft,
          p.y / s - m.actualBoundingBoxAscent,
          p.x / s + m.actualBoundingBoxRight,
          p.y / s + m.actualBoundingBoxDescent,
        ];
        const cut = box[0] < 0 || box[1] < 0 || box[2] > innerWidth || box[3] > innerHeight;
        if (cut || !window.labels.has(text)) window.labels.set(text, cut ? box.map(Math.round) : null);
      }
      return fill.call(this, text, x, y, ...rest);
    };
  });
  await page.clock.install({ time: T });
  await page.clock.pauseAt(T + 1000);
  await page.goto(`${server.url}mission/${query}`, { waitUntil: 'networkidle' });
  await page.clock.runFor(300);
  return page;
}
const close = (page) => page.context().close();
const click = async (page, sel) => {
  await page.evaluate((s) => document.querySelector(s).click(), sel);
  await page.clock.runFor(50);
};
const text = (page, sel) => page.evaluate((s) => document.querySelector(s).textContent.trim(), sel);
const hidden = (page, sel) => page.evaluate((s) => !document.querySelector(s).checkVisibility(), sel);
const stored = (page) => page.evaluate(() => localStorage.getItem('mission.run'));
const screen = (page) => page.evaluate(() => document.body.dataset.screen);
const main = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.rs-btn--primary')]
      .filter((b) => b.checkVisibility())
      .map((b) => b.textContent.trim()),
  );
/** Launch the 2003 mission. */
async function fly(options) {
  const page = await open(RESULT, options);
  await click(page, '#go-same');
  await click(page, '#launch');
  return page;
}
async function until(page, test, max = 400, ms = 1000) {
  for (let k = 0; k < max; k++) {
    if (await page.evaluate(test)) return true;
    await page.clock.runFor(ms);
  }
  return false;
}
const bodyOf = (save) => JSON.stringify(JSON.parse(save).body);
const dayOf = (save) => (JSON.parse(save).body.run.t - JSON.parse(save).body.plan.depMs) / 864e5;
const crewOf = (save) => Math.max(...JSON.parse(save).body.run.persons.map((p) => p.gcr + p.storm));

try {
  // ---------------------------------------------------------------- title and links
  {
    const page = await open();
    check((await main(page)).length === 1, 'title: one main action', String(await main(page)));
    check(!/pick a window/i.test(await text(page, 'body')), 'title: no "Pick a window"');
    await close(page);
    const shared = await open(RESULT);
    check(String(await main(shared)) === 'Fly the same mission', 'shared result: "Fly the same mission"');
    check(/about 290/.test(await text(shared, '#challenge')), 'shared result: its dose is on the title');
    await close(shared);
    const window = await open('?m=w&w=2003');
    check(String(await main(window)) === 'Plan the 2003 launch', 'window link: "Plan the 2003 launch"');
    await click(window, '#go-now');
    const card = await text(window, '#windows [aria-checked="true"] b');
    check((await screen(window)) === 'plan' && card === '2003', 'window link: the plan opens at 2003', card);
    await close(window);
  }

  // ---------------------------------------------------------------- launch
  {
    const page = await fly();
    let zero = false;
    let lasted = 0;
    for (let ms = 0; ms < 3000; ms += 100) {
      if ((await page.evaluate(() => document.body.dataset.scene)) !== 'launch') break;
      if (/Day 0 of/.test(await text(page, '.hud'))) zero = true;
      lasted = ms;
      await page.clock.runFor(100);
    }
    check(!zero, 'launch: "Day 0 of" is never shown');
    check(lasted >= 1600 && lasted <= 2000, 'launch: the hold ends by itself', `${lasted} ms`);
    await close(page);
    const early = await fly();
    await early.clock.runFor(1150);
    const before = await early.evaluate(() => document.body.dataset.scene);
    await early.keyboard.press('x');
    await early.clock.runFor(100);
    const after = await early.evaluate(() => document.body.dataset.scene);
    check(before === 'launch' && after === 'cruise', 'launch: a key at 1.2 s ends it', `${before}, ${after}`);
    await close(early);
  }

  // ---------------------------------------------------------------- reload and resume
  {
    const page = await fly();
    await until(page, () => /^Day 12 /.test(document.querySelector('.hud-l b').textContent), 200, 100);
    const crash = await stored(page); // what a browser that just dies leaves behind
    await page.reload({ waitUntil: 'networkidle' });
    await page.clock.runFor(300);
    check((await text(page, '#go-resume')) === 'Resume day 12', 'reload on day 12: "Resume day 12"');
    check((await main(page)).length === 1, 'reload: one main action', String(await main(page)));
    await close(page);

    const back = await open('', { run: crash });
    check((await text(back, '#go-resume')) === 'Resume day 10', 'page lost on day 12: "Resume day 10"');
    await click(back, '#go-resume');
    const head = await text(back, '#pm-h');
    check(
      !(await hidden(back, '#pausemenu')) && /day 10 of/.test(head),
      'resume: opens paused at that day',
      head,
    );
    await back.clock.runFor(2000);
    await back.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    const again = await stored(back);
    check(crewOf(again) === crewOf(crash), 'resume: the crew dose is the saved one, to the last digit');
    check(bodyOf(again) === bodyOf(crash), 'resume: so is everything else');

    // the way out
    await click(back, '#pm-quit');
    check((await screen(back)) === 'game' && !(await hidden(back, '#pm-sure')), 'abandon: asks first');
    check((await main(back)).join() === 'Keep flying', 'abandon: "Keep flying" is the main action');
    await back.keyboard.press('Escape');
    await back.clock.runFor(100);
    check((await screen(back)) === 'game' && !!(await stored(back)), 'abandon: Escape keeps the flight');
    if (await hidden(back, '#pausemenu')) await click(back, '#h-pause');
    check(await hidden(back, '#pm-sure'), 'abandon: the question is gone when the menu opens again');
    await click(back, '#pm-quit');
    await click(back, '#pm-abandon');
    check(
      (await screen(back)) === 'title' && !(await stored(back)),
      'abandon: the second press drops the save',
    );
    check(await hidden(back, '#go-resume'), 'abandon: the title no longer offers it');
    await close(back);

    // saves that must not open
    const save = JSON.parse(crash);
    const bad = {
      'v: 0': { ...save, v: 0 },
      'another table': { ...save, data: 'mission-data-other' },
      '31 days old': { ...save, savedAt: T - 31 * 864e5 },
      'a changed dose': {
        ...save,
        body: { ...save.body, run: { ...save.body.run, t: save.body.run.t + 1 } },
      },
    };
    const texts = Object.entries(bad).map(([k, v]) => [k, JSON.stringify(v)]);
    for (const [name, run] of [...texts, ['cut short', crash.slice(0, 900)], ['not JSON', 'hello']]) {
      const n = errors.length;
      const p = await open('', { run });
      const fine = (await hidden(p, '#go-resume')) && (await main(p)).length === 1;
      check(fine && errors.length === n && !(await stored(p)), `save ignored: ${name}`);
      await close(p);
    }
  }

  // ---------------------------------------------------------------- an unbroken flight, and resumed ones
  {
    const done = () => document.body.dataset.screen === 'result';
    const report = async (page) => {
      await until(page, done);
      return page.evaluate(() => document.querySelector('.result-in').innerText);
    };
    const page = await fly({ assist: true });
    const whole = await report(page);
    check(/reached Mars/.test(whole), 'a flight with Assist arrives');
    check(!(await stored(page)), 'a finished flight leaves no save');
    const saves = await page.evaluate(() => window.saves);
    await close(page);
    const ids = [0, 1, Math.floor(saves.length / 3), Math.floor((saves.length * 2) / 3), saves.length - 1];
    for (const i of new Set(ids)) {
      const p = await open('', { run: saves[i], assist: true });
      await click(p, '#go-resume');
      await click(p, '#pm-resume');
      const end = await report(p);
      const after = await p.evaluate(() => window.saves);
      const where = `resumed on day ${Math.floor(dayOf(saves[i]))} of save ${i + 1}/${saves.length}`;
      check(end === whole, `${where}: the same report`);
      const known = new Set(saves.map(bodyOf));
      // the save its own pause writes repeats the one it opened
      const strange = after.filter((s) => !known.has(bodyOf(s)));
      check(
        !strange.length,
        `${where}: every later save is the same to the digit`,
        `${strange.length} differ`,
      );
      await close(p);
    }
  }

  // ---------------------------------------------------------------- labels on phones
  for (const size of [[390, 844], [360, 640], [820, 1180], DESKTOP]) {
    const page = await fly({ size, assist: true });
    const wide = () => document.documentElement.scrollWidth > innerWidth;
    await until(page, () => document.body.dataset.screen === 'result');
    const labels = await page.evaluate(() => [...window.labels]);
    const cut = labels.filter(([, box]) => box);
    const names = labels.map(([t]) => t);
    check(
      names.includes('Water rack') && names.includes('Flight deck'),
      `${size.join('x')}: labels were drawn`,
    );
    check(
      !cut.length,
      `${size.join('x')}: every label on the canvas is whole, all flight`,
      JSON.stringify(cut),
    );
    check(!(await page.evaluate(wide)), `${size.join('x')}: the report does not scroll sideways`);
    await close(page);
  }
  check(!errors.length, 'no page errors', errors.join('; '));
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `mission: ${failed} failed` : 'mission: all passed');
process.exitCode = failed ? 1 : 0;
