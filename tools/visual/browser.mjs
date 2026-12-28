/**
 * Browser plumbing shared by the visual harness (run.mjs) and the card renderer
 * (tools/render-cards.mjs): finding playwright-core and a Chromium, the GPU profiles, a local
 * server for a built site with frozen live data, and opening a view deterministically.
 *
 * playwright-core and Chromium are not dependencies of the site (docs/workflows.md). They are named
 * by environment variables:
 *
 *   PLAYWRIGHT_CORE  a playwright-core folder (the one holding index.mjs)
 *   CHROME           a Chromium or Chrome binary
 *
 * Without PLAYWRIGHT_CORE an installed `playwright-core` package is used if one resolves. Without
 * CHROME the browser is looked for in the standard Chrome location, then as `chromium` or
 * `google-chrome` on PATH, then in Playwright's browser cache. Nothing is ever downloaded.
 */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from '../lib/files.mjs';
import { viewHref } from './views.mjs';

const ROOT = repoRoot(import.meta.url);

/** The frozen live directory the harness and the card renderer serve at /live/. */
export const FIXTURE_LIVE = path.join(ROOT, 'tools/visual/fixtures/live');

/** The temporary copies liveDir made. */
const tempDirs = new Set();

/**
 * The live directory a view reads: the frozen fixture, or with `variant` ('s1') the files of
 * tools/visual/fixtures/live-<variant> laid over it, in a temporary copy that is deleted when
 * the process exits. Both are made by tools/visual/live-fixture.mjs.
 */
export function liveDir(variant) {
  if (!variant) return FIXTURE_LIVE;
  const over = path.join(ROOT, 'tools/visual/fixtures', `live-${variant}`);
  if (!fs.existsSync(over)) throw new Error(`no live fixture variant ${over}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `rs-live-${variant}-`));
  if (!tempDirs.size) process.once('exit', removeLiveDirs);
  tempDirs.add(dir);
  fs.cpSync(FIXTURE_LIVE, dir, { recursive: true });
  fs.cpSync(over, dir, { recursive: true });
  return dir;
}
/** Delete the temporary copies liveDir made (also done when the process exits). */
export function removeLiveDirs() {
  for (const d of tempDirs) fs.rmSync(d, { recursive: true, force: true });
  tempDirs.clear();
}

export const SETUP_HELP = `Set PLAYWRIGHT_CORE to a playwright-core folder and CHROME to a Chromium binary, for example:

  npm install --prefix ~/.cache/rs-playwright playwright-core@1.56.1
  export PLAYWRIGHT_CORE=~/.cache/rs-playwright/node_modules/playwright-core
  export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

Without CHROME, an installed Chrome, a chromium on PATH or Playwright's browser cache is used
(\`node $PLAYWRIGHT_CORE/cli.js install chromium\` fills the cache). Neither is a dependency of
the site; see docs/workflows.md.`;

/**
 * GPU profiles. `metal` draws on the Mac's GPU and is the default there. `swiftshader` is a CPU
 * renderer that works anywhere; scene views render at `sceneScale` of their size so a run takes
 * seconds, not minutes. Compare renders only within one profile.
 */
export const PROFILES = {
  metal: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], sceneScale: 1 },
  swiftshader: {
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    sceneScale: 0.5,
  },
};

export const defaultProfile = () => (process.platform === 'darwin' ? 'metal' : 'swiftshader');

const onPath = (name) => {
  try {
    return execFileSync('which', [name], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
};

/** Chromium builds in Playwright's cache, newest first. */
function playwrightCached(env) {
  const cache =
    env.PLAYWRIGHT_BROWSERS_PATH ||
    (process.platform === 'darwin'
      ? path.join(os.homedir(), 'Library/Caches/ms-playwright')
      : path.join(os.homedir(), '.cache/ms-playwright'));
  if (!fs.existsSync(cache)) return [];
  const inside = [
    'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
    'chrome-linux64/chrome',
    'chrome-linux/chrome',
  ];
  return fs
    .readdirSync(cache)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => +b.split('-')[1] - +a.split('-')[1])
    .flatMap((d) => inside.map((p) => path.join(cache, d, p)));
}

/** The Chromium to drive, or null. */
export function findChrome(env = process.env) {
  const candidates = [
    env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    onPath('chromium'),
    onPath('chromium-browser'),
    onPath('google-chrome'),
    ...playwrightCached(env),
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

/** playwright-core's `chromium` (or another of its engines, by name), or null. */
export async function loadPlaywright(env = process.env, engine = 'chromium') {
  try {
    if (env.PLAYWRIGHT_CORE)
      return (await import(pathToFileURL(path.join(env.PLAYWRIGHT_CORE, 'index.mjs')).href))[engine];
    return (await import('playwright-core'))[engine];
  } catch {
    return null;
  }
}

/**
 * Launch Chromium with a GPU profile. Exits the process with the setup help when playwright-core
 * or a browser is missing, so every caller fails the same, readable way.
 */
export async function launch({ profile = defaultProfile(), tool = 'visual' } = {}) {
  if (!PROFILES[profile]) {
    console.error(`${tool}: unknown profile "${profile}"; use ${Object.keys(PROFILES).join(' or ')}`);
    process.exit(2);
  }
  const chromium = await loadPlaywright();
  const chrome = findChrome();
  if (!chromium || !chrome) {
    console.error(`${tool}: ${!chromium ? 'playwright-core' : 'a Chromium'} was not found.\n\n${SETUP_HELP}`);
    process.exit(2);
  }
  const browser = await chromium.launch({ executablePath: chrome, args: PROFILES[profile].args });
  return { browser, profile, chrome, sceneScale: PROFILES[profile].sceneScale };
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

/**
 * Serve a built site with tools/serve.mjs on a free local port, with `live` at /live/ (the frozen
 * fixture by default). Resolves to { url, close }.
 */
export async function serveSite(dir, { live = FIXTURE_LIVE } = {}) {
  const port = await freePort();
  const args = [path.join(ROOT, 'tools/serve.mjs'), dir, '--port', String(port)];
  if (live) args.push('--live', live);
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    let err = '';
    child.stderr.on('data', (d) => (err += d));
    child.stdout.once('data', resolve);
    child.once('exit', (code) => reject(new Error(`serve.mjs exited (${code}): ${err.trim()}`)));
  });
  child.removeAllListeners('exit');
  return { url: `http://127.0.0.1:${port}/`, close: () => child.kill() };
}

// Runs in the page before any of its scripts, after the fake clock is installed:
// - time starts at zero: performance.now() counts from this script, so anything that reads the
//   absolute value (a shader's shimmer phase) sees the same numbers on every run;
// - a frame is exactly 16 ms after it is requested, on the fake clock, so every run steps through
//   the same frames (the fake clock's own frames fall on a grid that depends on when it started);
// - a seeded Math.random, so anything random draws the same numbers;
// - the state hook (apps/viz3d/src/testhook.js), which the page calls with { snapshot } when the
//   harness defined __RS_HOOK__. Real pages never define it.
const INIT = `(() => {
  const now = performance.now.bind(performance);
  const t0 = now();
  performance.now = () => now() - t0;
  window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  let s = 0x2545f491;
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  globalThis.__RS_HOOK__ = (h) => { globalThis.__RS_HOOKED__ = h; };
})();`;

const HIDE_UI = 'body > *:not(canvas) { display: none !important; } #labels { display: none !important; }';

/**
 * Run one step of a view's `actions` in the page. Returns the selector when the page has no such
 * element (a build older than the view), else null.
 */
async function act(page, a) {
  if (a.click)
    return page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return sel;
      el.click();
      return null;
    }, a.click);
  if (a.select)
    return page.evaluate(([sel, value]) => {
      const el = document.querySelector(sel);
      if (!el) return sel;
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return null;
    }, a.select);
  if (a.wait) {
    await page.clock.runFor(a.wait);
    return null;
  }
  throw new Error(`unknown action ${JSON.stringify(a)}`);
}

/**
 * Open a view (see views.mjs) on a fake clock and let it settle. Time starts paused at `view.time`;
 * the page loads and its live fetches finish in real time with no frame drawn, then the clock runs
 * in 16 ms frames, the view's actions run, and the clock runs `settleMs` more. Every run sees the
 * same frames, so two builds that draw the same thing give the same pixels.
 *
 * Returns { page, context, hook, errors, missing }: `hook` tells whether the page offered the state
 * hook, `errors` collects uncaught page errors, `missing` the selectors of actions the page had no
 * element for. With `missing: 'throw'` (the default) such an action throws instead; the visual
 * check passes 'record', so a base built before a view's elements existed counts as a difference.
 */
export async function openView(
  browser,
  baseUrl,
  view,
  { scale = 1, deviceScaleFactor = 1, missing: onMissing = 'throw', before = null } = {},
) {
  const viewport = {
    width: Math.round(view.viewport.width * scale),
    height: Math.round(view.viewport.height * scale),
  };
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    isMobile: !!view.touch,
    hasTouch: !!view.touch,
    reducedMotion: 'no-preference',
    colorScheme: 'dark',
    // the site's service worker would download the whole precache during a capture
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  // Installed a second early and paused at the view's time: the clock ticks for a moment while the
  // page starts, and pausing at a later instant lands every run on exactly the same time.
  const t = Date.parse(view.time);
  await page.clock.install({ time: new Date(t - 1000) });
  await page.clock.pauseAt(new Date(t));
  await page.addInitScript(INIT);
  if (view.storage)
    await page.addInitScript((pairs) => {
      for (const [k, v] of Object.entries(pairs)) localStorage.setItem(k, v);
    }, view.storage);
  // a caller's own preparation of the page (request routes), before anything loads
  if (before) await before(page);
  await page.goto(new URL(viewHref(view), baseUrl).href, {
    waitUntil: 'networkidle',
  });
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(500);
  const missing = [];
  for (const a of view.actions || []) {
    const sel = await act(page, a);
    if (sel && onMissing === 'throw') {
      await context.close();
      throw new Error(`no element ${sel}`);
    }
    if (sel) missing.push(sel);
  }
  await page.clock.runFor(view.settleMs ?? 3000);
  const hooked = await page.evaluate(async () => {
    const h = globalThis.__RS_HOOKED__;
    if (h && h.ready) await h.ready;
    return !!h;
  });
  if (view.hideUi) await page.addStyleTag({ content: HIDE_UI });
  // CSS animations and transitions run on the compositor's real clock, not the fake one: finish
  // the ones that end (a sheet sliding in) and hold the endless ones (the live dot's pulse) at
  // their start.
  await page.evaluate(() => {
    for (const a of document.getAnimations()) {
      if (a.effect?.getComputedTiming().iterations === Infinity) {
        a.pause();
        a.currentTime = 0;
      } else a.finish();
    }
  });
  // One more frame so the canvas and the style changes are all on screen.
  await page.clock.runFor(32);
  return { page, context, hook: hooked, errors, missing };
}
