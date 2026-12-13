#!/usr/bin/env node
/**
 * Record short films of the site for video work: the 3D view, the live card, the spectrum explorer
 * and the Fly to Mars game, driven the way a visitor would (wheel, drag, clicks, keys).
 *
 * It uses the visual harness (tools/visual/browser.mjs): the page runs on a fake clock, and a film
 * is made one frame at a time. Each frame advances the clock by 16 ms (one frame of the page, as
 * the harness defines it), advances the page's CSS animations by the same amount, and takes a
 * screenshot; ffmpeg joins the frames at 60 frames a second. So a film has no dropped frames
 * however slowly the machine draws, and a rerun of the same site at the same time gives the same
 * film. (16 ms frames shown at 60 a second play 4 % slower than the page's clock.)
 *
 *   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core [CHROME=/path/to/chrome] \
 *     node tools/render-films.mjs [--site URL|DIR] [--out DIR] [--only a,b] [--time ISO] [--still]
 *
 * --site   the released site (https://radiation.space/, the default: today's space weather, as
 *          visitors see it) or a built site folder, which is served with the frozen live data of
 *          tools/visual/fixtures/live at the fixture's time
 * --live   with a built site folder: take /live/ from this address instead (https://radiation.space/),
 *          so a build that is not released yet is filmed with today's space weather; the clock
 *          then starts now
 * --out    where the films go (default ~/Build/radiation.space/films)
 * --only   film names, comma-separated (default all; see tools/visual/films.mjs)
 * --time   the clock's start (default now for a URL, the fixture's time for a folder)
 * --still  write the first and last frame of each film as PNG and no film: a quick look
 *
 * It needs playwright-core, a Chromium and ffmpeg on PATH; none is a dependency of the site.
 * Each film is NAME.mp4 (H.264, 1920 x 1080, 60 frames a second, no sound) with NAME.json beside
 * it: the site, its revision, the clock's start, the frame count and the steps.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, openView, serveSite } from './visual/browser.mjs';
import { resolveView, FIXTURE_NOW } from './visual/views.mjs';
import { FILMS } from './visual/films.mjs';
import { ORBIT_BY_KEY, kep, meanAnom } from '../apps/viz3d/src/orbits.js';
import { OBLIQ, helio } from '../apps/viz3d/src/astro.js';

const FRAME_MS = 16;
const FPS = 60;
const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : def;
};
const flag = (name) => process.argv.includes(name);
const refuse = (why) => {
  console.error(`render-films: ${why}`);
  process.exit(2);
};

const siteArg = arg('--site', 'https://radiation.space/');
const isUrl = /^https?:\/\//.test(siteArg);
const out = path.resolve(arg('--out', path.join(os.homedir(), 'Build/radiation.space/films')));
const only = arg('--only', null)?.split(',');
const still = flag('--still');
const liveFrom = arg('--live', null)?.replace(/\/?$/, '/');
if (liveFrom && isUrl) refuse('--live goes with a built site folder, not with a URL');
const time = arg('--time', isUrl || liveFrom ? new Date().toISOString() : FIXTURE_NOW);
if (Number.isNaN(Date.parse(time))) refuse(`--time ${time} is not a date`);
const films = FILMS.filter((f) => !only || only.includes(f.name));
if (only) for (const n of only) if (!FILMS.some((f) => f.name === n)) refuse(`no film named "${n}"`);
if (!still && spawnSync('ffmpeg', ['-version']).status !== 0) refuse('ffmpeg was not found on PATH');
if (!isUrl && !fs.existsSync(path.join(siteArg, 'index.html')))
  refuse(`no built site at ${siteArg}; build it first (node tools/build-site.mjs)`);
fs.mkdirSync(out, { recursive: true });

const { browser } = await launch({ tool: 'render-films' });
const server = isUrl
  ? { url: siteArg.replace(/\/?$/, '/'), close() {} }
  : await serveSite(path.resolve(siteArg));
let revision = 'unknown';
try {
  const r = await fetch(new URL('version.json', server.url));
  if (r.ok) revision = (await r.json()).revision ?? (await r.json()).commit ?? 'unknown';
} catch {
  // a site without version.json: the record says unknown
}

/** Ease in and out over 0..1. */
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));
const frames = (ms) => Math.max(1, Math.round(ms / FRAME_MS));

/** The centre of an element on screen; refuses when the page has none. */
async function centre(page, sel, film) {
  const box = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width && r.height ? [r.left + r.width / 2, r.top + r.height / 2] : null;
  }, sel);
  if (!box) throw new Error(`film ${film}: no visible element ${sel}`);
  return box;
}

/**
 * The latest moment at or before `ms` when the Space Station is nearest the middle of the day side:
 * a film of the Station over a dark Earth shows nothing. Looks back one orbit in one-minute steps.
 */
function stationNoon(ms) {
  const o = ORBIT_BY_KEY['c_400_51.6'];
  let best = ms;
  let top = -2;
  for (let t = ms; t > ms - 95 * 60e3; t -= 60e3) {
    const p = kep(o, meanAnom(o, t)); // equatorial, Earth radii
    const e = helio('earth', t); // ecliptic, AU: the Sun is at minus this
    const sun = [
      -e[0],
      -e[1] * Math.cos(OBLIQ) + e[2] * Math.sin(OBLIQ),
      -e[1] * Math.sin(OBLIQ) - e[2] * Math.cos(OBLIQ),
    ];
    const dot = (p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2]) / (Math.hypot(...p) * Math.hypot(...sun));
    if (dot > top) [top, best] = [dot, t];
  }
  return new Date(best).toISOString();
}

async function record(film) {
  const start = film.clock === 'station-noon' ? stationNoon(Date.parse(time)) : time;
  const view = resolveView({
    viewport: { width: 1920, height: 1080 },
    settleMs: 1500,
    ...film.view,
    time: start,
  });
  const { page, context, errors } = await openView(browser, server.url, view, {
    // drawn at twice the film's size and scaled down: smooth edges and sharp text
    deviceScaleFactor: film.scale ?? 2,
    before: liveFrom
      ? (p) =>
          p.route(/\/live\//, async (route) => {
            const u = new URL(route.request().url());
            const rest = u.pathname.slice(u.pathname.indexOf('/live/') + 1) + u.search;
            try {
              await route.fulfill({ response: await route.fetch({ url: liveFrom + rest }) });
            } catch {
              await route.abort();
            }
          })
      : null,
  });
  // The part of the page the film shows, in CSS pixels: the whole window until a `push` step.
  const FULL = [0, 0, 1920, 1080];
  let cam = FULL;
  // openView holds endless CSS animations still; here every animation advances with the frames.
  const tick = () =>
    page.evaluate((ms) => {
      for (const a of document.getAnimations()) {
        if (a.playState === 'running') a.pause();
        if (a.playState === 'paused') a.currentTime = (a.currentTime ?? 0) + ms;
      }
    }, FRAME_MS);
  // A pointer the viewer can follow: the page has no cursor in a screenshot.
  const addCursor = () =>
    page.evaluate(() => {
      const c = document.createElement('div');
      c.id = 'rs-film-cursor';
      c.style.cssText =
        'position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;' +
        'background:rgba(255,255,255,.85);box-shadow:0 0 0 2px rgba(0,0,0,.45);pointer-events:none;' +
        'z-index:2147483647;opacity:0';
      document.body.append(c);
    });
  await addCursor();
  // a film may hide parts of the page that follow the pointer (the scene's hover card)
  if (film.hide) await page.addStyleTag({ content: `${film.hide.join(',')}{display:none !important}` });
  let mouse = [960, 540];
  const cursor = (show) =>
    page.evaluate(
      ([x, y, o]) => {
        const c = document.getElementById('rs-film-cursor');
        c.style.transform = `translate(${x}px,${y}px)`;
        c.style.opacity = o;
      },
      [mouse[0], mouse[1], show ? 1 : 0],
    );

  let ff = null;
  let count = 0;
  let first = null;
  let last = null;
  const file = path.join(out, `${film.name}.mp4`);
  if (!still) {
    ff = spawn(
      'ffmpeg',
      // prettier-ignore
      ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
        '-vf', 'scale=1920:1080:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    );
  }
  const frame = async () => {
    await page.clock.runFor(FRAME_MS);
    await tick();
    if (still && count > 0) {
      count++;
      return;
    }
    const [x, y, width, height] = cam;
    const png = await page.screenshot({
      type: 'png',
      ...(cam === FULL ? {} : { clip: { x, y, width, height } }),
    });
    if (!first) first = png;
    last = png;
    count++;
    if (ff && !ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
  };
  const hold = async (ms) => {
    for (let i = 0, n = frames(ms); i < n; i++) await frame();
  };
  /** Move the pointer to a point over `ms`, eased, showing it. */
  const glide = async ([x, y], ms = 700) => {
    const [x0, y0] = mouse;
    for (let i = 1, n = frames(ms); i <= n; i++) {
      const u = ease(i / n);
      mouse = [x0 + (x - x0) * u, y0 + (y - y0) * u];
      await page.mouse.move(mouse[0], mouse[1]);
      await cursor(true);
      await frame();
    }
  };

  for (const s of film.steps) {
    if (s.hold) await hold(s.hold);
    else if (s.wheel) {
      // total wheel travel `wheel` (positive pulls back) spread over `over` ms, eased
      const n = frames(s.over ?? 3000);
      // over the scene, clear of the panels; a drag leaves the pointer off the window
      await page.mouse.move(...(mouse = s.at ?? [1750, 620]));
      let done = 0;
      for (let i = 1; i <= n; i++) {
        const want = s.wheel * ease(i / n);
        await page.mouse.wheel(0, want - done);
        done = want;
        await frame();
      }
      await page.mouse.move(-20, -20);
    } else if (s.drag) {
      const [dx, dy] = s.drag;
      const n = frames(s.over ?? 3000);
      const [x0, y0] = s.from ?? [1500, 860];
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      for (let i = 1; i <= n; i++) {
        const u = ease(i / n);
        await page.mouse.move(x0 + dx * u, y0 + dy * u);
        await frame();
      }
      await page.mouse.up();
      // off the window, so the scene's hover card does not open where the drag ended
      await page.mouse.move(-20, -20);
      mouse = [x0 + dx, y0 + dy];
    } else if (s.click) {
      await glide(await centre(page, s.click, film.name), s.over);
      await hold(200);
      await page.mouse.down();
      await page.mouse.up();
      await hold(s.after ?? 600);
    } else if (s.point) {
      await glide(await centre(page, s.point, film.name), s.over);
    } else if (s.select) {
      const [sel, value] = s.select;
      await glide(await centre(page, sel, film.name), s.over);
      await page.evaluate(
        ([q, v]) => {
          const el = document.querySelector(q);
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        },
        [sel, value],
      );
      await hold(s.after ?? 600);
    } else if (s.spot !== undefined) {
      // dim the page around one element, with an outline, or lift the dimming with `spot: false`
      const box = s.spot
        ? await page.evaluate((q) => {
            const b = document.querySelector(q)?.getBoundingClientRect();
            return b && b.width ? [b.left, b.top, b.width, b.height] : null;
          }, s.spot)
        : null;
      if (s.spot && !box) throw new Error(`film ${film.name}: no visible element ${s.spot}`);
      const pad = s.pad ?? 8;
      for (let i = 1, n = frames(s.over ?? 350); i <= n; i++) {
        const u = i / n;
        await page.evaluate(
          ([b, p, o]) => {
            let el = document.getElementById('rs-film-spot');
            if (!el) {
              el = document.createElement('div');
              el.id = 'rs-film-spot';
              el.style.cssText =
                'position:fixed;pointer-events:none;z-index:2147483646;border-radius:10px;' +
                'outline:2px solid rgba(69,201,158,.95);box-shadow:0 0 0 9999px rgba(5,7,11,.72);opacity:0';
              document.body.append(el);
            }
            if (b) {
              el.style.left = `${b[0] - p}px`;
              el.style.top = `${b[1] - p}px`;
              el.style.width = `${b[2] + 2 * p}px`;
              el.style.height = `${b[3] + 2 * p}px`;
              // a second spot slides from the first; the first fades in
              el.style.opacity = Math.max(+el.style.opacity, o);
            } else el.style.opacity = 1 - o;
          },
          [box, pad, u],
        );
        await frame();
      }
    } else if (s.push) {
      // move the frame onto an element (or back to the whole window with `push: 'out'`), keeping
      // 16:9, with `pad` CSS pixels around it
      let to = FULL;
      if (s.push !== 'out') {
        const r = await page.evaluate((q) => {
          const b = document.querySelector(q)?.getBoundingClientRect();
          return b && b.width ? [b.left, b.top, b.width, b.height] : null;
        }, s.push);
        if (!r) throw new Error(`film ${film.name}: no visible element ${s.push}`);
        const pad = s.pad ?? 40;
        const w = Math.min(1920, Math.max(r[2] + 2 * pad, ((r[3] + 2 * pad) * 16) / 9));
        const h = (w * 9) / 16;
        const x = Math.min(1920 - w, Math.max(0, r[0] + r[2] / 2 - w / 2));
        const y = Math.min(1080 - h, Math.max(0, r[1] + r[3] / 2 - h / 2));
        to = [x, y, w, h];
      }
      const from = cam;
      for (let i = 1, n = frames(s.over ?? 1500); i <= n; i++) {
        const u = ease(i / n);
        cam = from.map((v, k) => v + (to[k] - v) * u);
        await frame();
      }
      cam = to;
    } else if (s.key) {
      await page.keyboard.press(s.key);
      await hold(s.after ?? 100);
    } else if (s.goto) {
      // another page of the site, on the same clock; the load itself takes no frames
      await page.goto(new URL(s.goto, server.url).href, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await addCursor();
    } else if (s.cursor === false) await cursor(false);
    else throw new Error(`film ${film.name}: unknown step ${JSON.stringify(s)}`);
  }

  if (ff) {
    ff.stdin.end();
    const code = await new Promise((r) => ff.once('exit', r));
    if (code !== 0) throw new Error(`film ${film.name}: ffmpeg exited ${code}`);
  } else {
    fs.writeFileSync(path.join(out, `${film.name}.first.png`), first);
    fs.writeFileSync(path.join(out, `${film.name}.last.png`), await page.screenshot({ type: 'png' }));
  }
  await context.close();
  const record = {
    film: film.name,
    what: film.what,
    site: server.url,
    live: liveFrom ?? (isUrl ? "the site's own" : 'frozen fixture'),
    revision,
    clock_start: start,
    frames: count,
    seconds: +(count / FPS).toFixed(2),
    size: [1920, 1080],
    fps: FPS,
    page_errors: errors,
    steps: film.steps,
  };
  if (!still) fs.writeFileSync(path.join(out, `${film.name}.json`), JSON.stringify(record, null, 1) + '\n');
  return record;
}

let failed = 0;
for (const film of films) {
  try {
    const r = await record(film);
    const errs = r.page_errors.length ? `  ${r.page_errors.length} page error(s): ${r.page_errors[0]}` : '';
    console.log(`${film.name}  ${r.frames} frames  ${r.seconds} s${errs}`);
    if (r.page_errors.length) failed++;
  } catch (e) {
    failed++;
    console.error(`render-films: ${e.message}`);
  }
}
await browser.close();
server.close();
console.log(`${still ? 'stills' : 'films'} in ${out}`);
process.exit(failed ? 1 : 0);
