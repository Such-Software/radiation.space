#!/usr/bin/env node
/**
 * Visual regression check: render every view (views.mjs) from two builds of the site on this
 * machine, with the same browser and GPU, and compare pixels, the state snapshot and the visible
 * interface text.
 *
 *   node tools/visual/run.mjs [--base REV] [--views a,b] [--profile metal|swiftshader]
 *   node tools/visual/run.mjs --update     store the working tree's renders as goldens
 *   node tools/visual/run.mjs --golden     compare the working tree with the goldens instead
 *
 * `make visual` runs the first form with BASE (default main). The base revision is exported with
 * `git archive` and built under VISUAL_DIR/base-<sha> (built once per commit, then reused); the
 * working tree is built under VISUAL_DIR/head. Both are served with the frozen live data in
 * tools/visual/fixtures/live. Nothing is stored in the repository.
 *
 * Output: VISUAL_DIR/<run>/report.html, with base, head and difference images side by side, and per
 * view the screenshots, state.json (the page's state hook, when the build has one) and hud.txt.
 * VISUAL_DIR defaults to ~/Build/radiation.space/visual; VISUAL_DIR/latest links the newest run.
 *
 * Exit status: 0 when every view matches, 1 when any differs, 2 on a setup problem.
 * Needs playwright-core and a Chromium (tools/visual/browser.mjs).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { repoRoot } from '../lib/files.mjs';
import { launch, openView, serveSite, defaultProfile, liveDir, removeLiveDirs } from './browser.mjs';
import { compareRGBA, diffLines } from './diff.mjs';
import { VIEWS, resolveView, viewHref } from './views.mjs';

const ROOT = repoRoot(import.meta.url);
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};

const OUT = path.resolve(
  (process.env.VISUAL_DIR || path.join(os.homedir(), 'Build/radiation.space/visual')).replace(
    /^~(?=\/|$)/,
    os.homedir(),
  ),
);
const profileName = opt('--profile', defaultProfile());
const update = flag('--update');
const golden = flag('--golden');
const baseRev = opt('--base', process.env.BASE || 'main');
const only = opt('--views', '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const COMPARE = { threshold: +opt('--threshold', 0.1), maxRatio: +opt('--max-ratio', 0.0005) };

const views = VIEWS.filter((v) => !only.length || only.includes(v.name)).map(resolveView);
const unknown = only.filter((n) => !VIEWS.some((v) => v.name === n));
if (unknown.length || !views.length) {
  console.error(`visual: unknown view(s) ${unknown.join(', ') || '(none selected)'}`);
  console.error(`visual: views are ${VIEWS.map((v) => v.name).join(', ')}`);
  process.exit(2);
}

const git = (...a) =>
  execFileSync('git', a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 30 });
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const log = (s) => console.log(`visual: ${s}`);

function build(srcRoot, out) {
  const t = Date.now();
  execFileSync(process.execPath, [path.join(srcRoot, 'tools/build-site.mjs'), '--out', out], {
    cwd: srcRoot,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, SITE_ANALYTICS: '' },
  });
  return ((Date.now() - t) / 1000).toFixed(1);
}

/** node_modules for a tree with this lockfile: this checkout's when identical, else an npm ci cache. */
function modulesFor(lock) {
  const here = fs.readFileSync(path.join(ROOT, 'package-lock.json'));
  if (sha256(lock) === sha256(here)) return fs.realpathSync(path.join(ROOT, 'node_modules'));
  const dir = path.join(OUT, `modules-${sha256(lock).slice(0, 16)}`);
  if (!fs.existsSync(path.join(dir, 'node_modules'))) {
    log(`installing the base revision's dependencies into ${dir}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'package-lock.json'), lock);
    fs.writeFileSync(path.join(dir, 'package.json'), git('show', `${baseSha}:package.json`));
    execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], {
      cwd: dir,
      stdio: 'inherit',
    });
  }
  return path.join(dir, 'node_modules');
}

/** Build the base revision once per commit; later runs reuse it. */
function buildBase() {
  const dir = path.join(OUT, `base-${baseSha.slice(0, 12)}`);
  const site = path.join(dir, 'site');
  if (fs.existsSync(path.join(dir, 'built'))) {
    log(`base ${baseRev} (${baseSha.slice(0, 12)}): reusing ${site}`);
    return site;
  }
  fs.rmSync(dir, { recursive: true, force: true });
  const src = path.join(dir, 'src');
  fs.mkdirSync(src, { recursive: true });
  const tar = path.join(dir, 'src.tar');
  fs.writeFileSync(tar, git('archive', '--format=tar', baseSha));
  execFileSync('tar', ['-xf', tar, '-C', src]);
  fs.rmSync(tar);
  fs.symlinkSync(modulesFor(git('show', `${baseSha}:package-lock.json`)), path.join(src, 'node_modules'));
  log(`base ${baseRev} (${baseSha.slice(0, 12)}): built in ${build(src, site)} s`);
  fs.rmSync(src, { recursive: true, force: true });
  fs.writeFileSync(path.join(dir, 'built'), baseSha + '\n');
  return site;
}

/** Stable JSON: sorted keys, two-space indent. */
const stable = (v) =>
  JSON.stringify(
    v,
    (k, x) =>
      x && typeof x === 'object' && !Array.isArray(x)
        ? Object.fromEntries(
            Object.keys(x)
              .sort()
              .map((key) => [key, x[key]]),
          )
        : x,
    2,
  );

/** The revision a build stamps into its pages; the two builds always differ in it. */
const revisionOf = (site) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(site, 'version.json'), 'utf8')).revision || '';
  } catch {
    return '';
  }
};

/** Render one view from one server: screenshot, state snapshot and interface text. */
async function capture(browser, server, view, sceneScale) {
  const { page, context, hook, errors, missing } = await openView(browser, server.url, view, {
    scale: view.hideUi ? sceneScale : 1,
    missing: 'record',
  });
  try {
    // The footer names the build's revision in parentheses ("dev" for the exported base); write
    // the same word in both so only real changes show.
    if (server.revision)
      await page.evaluate((rev) => {
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode())
          if (n.nodeValue.includes(rev)) n.nodeValue = n.nodeValue.split(rev).join('(revision)');
      }, `(${server.revision})`);
    const png = await page.screenshot({ type: 'png' });
    const state = hook ? stable(await page.evaluate(() => globalThis.__RS_HOOKED__.snapshot())) + '\n' : null;
    const hud =
      (
        await page.evaluate((sels) => {
          const shown = (el) =>
            el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.hidden;
          return sels.flatMap((sel) =>
            [...document.querySelectorAll(sel)].filter(shown).map(
              (el) =>
                `[${sel}]\n` +
                el.innerText
                  .split('\n')
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .join('\n'),
            ),
          );
        }, view.hud)
      ).join('\n') + '\n';
    return { png, state, hud, errors, missing };
  } finally {
    await context.close();
  }
}

/** Compare two PNGs in the browser; returns the comparison and a difference image (PNG). */
async function comparePng(page, a, b) {
  const r = await page.evaluate(
    async ([a, b, src, opts]) => {
      const compare = new Function('return ' + src)();
      const load = (u) =>
        new Promise((res, rej) => {
          const i = new Image();
          i.onload = () => res(i);
          i.onerror = () => rej(new Error('image did not decode'));
          i.src = u;
        });
      const [A, B] = await Promise.all([load(a), load(b)]);
      const c = document.createElement('canvas');
      const w = (c.width = Math.max(A.width, B.width));
      const h = (c.height = Math.max(A.height, B.height));
      const g = c.getContext('2d', { willReadFrequently: true });
      const pixels = (img) => {
        g.clearRect(0, 0, w, h);
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, w, h);
      };
      const da = pixels(A);
      const db = pixels(B);
      const res = compare(da.data, db.data, w, h, opts);
      // The difference image: the head render dimmed to gray, differing pixels in red.
      const out = g.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const k = i * 4;
        const y = 0.3 * db.data[k] + 0.59 * db.data[k + 1] + 0.11 * db.data[k + 2];
        const on = res.mask[i];
        out.data[k] = on ? 255 : y * 0.35;
        out.data[k + 1] = on ? 40 : y * 0.35;
        out.data[k + 2] = on ? 60 : y * 0.35;
        out.data[k + 3] = 255;
      }
      g.putImageData(out, 0, 0);
      const sizeMatch = A.width === B.width && A.height === B.height;
      return {
        differing: res.differing,
        ratio: res.ratio,
        box: res.box,
        pass: res.pass && sizeMatch,
        size: sizeMatch ? null : `${A.width}x${A.height} vs ${B.width}x${B.height}`,
        diff: c.toDataURL('image/png'),
      };
    },
    [
      'data:image/png;base64,' + a.toString('base64'),
      'data:image/png;base64,' + b.toString('base64'),
      compareRGBA.toString(),
      COMPARE,
    ],
  );
  return { ...r, diff: Buffer.from(r.diff.split(',')[1], 'base64') };
}

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function report(runDir, title, rows) {
  const failed = rows.filter((r) => !r.pass).length;
  const pct = (x) => (x * 100).toFixed(x < 0.001 ? 4 : 2) + ' %';
  const section = (r) => `
<section class="${r.pass ? 'ok' : 'bad'}" id="${esc(r.name)}">
  <h2>${esc(r.name)} <span>${r.pass ? 'same' : 'differs'}</span></h2>
  <p class="meta"><code>${esc(r.href)}</code> · ${r.viewport} · pixels ${pct(r.ratio)}${r.box ? ` in ${r.box.w}x${r.box.h} at ${r.box.x},${r.box.y}` : ''}${r.size ? ` · size ${esc(r.size)}` : ''}${r.stateNote ? ` · ${esc(r.stateNote)}` : ''}</p>
  ${['state', 'hud', 'errors']
    .filter((k) => r[k] && r[k].length)
    .map((k) => `<pre class="d"><b>${k}</b>\n${esc(r[k].join('\n'))}</pre>`)
    .join('')}
  <div class="imgs">
    <figure><img src="${r.name}/base.png" loading="lazy"><figcaption>${esc(r.left)}</figcaption></figure>
    <figure><img src="${r.name}/head.png" loading="lazy"><figcaption>working tree</figcaption></figure>
    <figure><img src="${r.name}/diff.png" loading="lazy"><figcaption>difference</figcaption></figure>
  </div>
</section>`;
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Visual check: ${esc(title)}</title>
<style>
  :root { color-scheme: dark; --bg: #05070b; --fg: #e8edf5; --mute: #93a0b4; --ok: #5fd38d; --bad: #ff6b6b; --line: #1c2533; }
  body { margin: 0 auto; max-width: 1800px; padding: 16px; background: var(--bg); color: var(--fg); font: 14px/1.45 system-ui, sans-serif; }
  h1 { font-size: 20px; } h2 { font-size: 16px; margin: 0 0 4px; } h2 span { font-weight: 400; color: var(--mute); }
  .ok h2 span { color: var(--ok); } .bad h2 span { color: var(--bad); }
  section { border-top: 1px solid var(--line); padding: 14px 0; }
  .meta { color: var(--mute); margin: 0 0 8px; overflow-wrap: anywhere; }
  .imgs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  figure { margin: 0; } img { width: 100%; display: block; border: 1px solid var(--line); background: #000; }
  figcaption { color: var(--mute); font-size: 12px; }
  pre.d { background: #0c1119; padding: 8px; overflow-x: auto; font-size: 12px; }
  table { border-collapse: collapse; } td, th { padding: 2px 10px 2px 0; text-align: left; }
  a { color: #7fb2ff; }
  @media (max-width: 700px) { .imgs { grid-template-columns: 1fr; } }
</style>
<h1>Visual check: ${esc(title)}</h1>
<p>${rows.length - failed} of ${rows.length} views the same${failed ? `, <b style="color:var(--bad)">${failed} differ</b>` : ''}. Threshold ${COMPARE.threshold}, at most ${pct(COMPARE.maxRatio)} of pixels.</p>
<table>${rows.map((r) => `<tr><td><a href="#${esc(r.name)}">${esc(r.name)}</a></td><td style="color:var(--${r.pass ? 'ok' : 'bad'})">${r.pass ? 'same' : 'differs'}</td><td>${pct(r.ratio)}</td></tr>`).join('')}</table>
${rows.map(section).join('')}
</html>`;
  fs.writeFileSync(path.join(runDir, 'report.html'), html);
}

// ------------------------------------------------------------------ run
let baseSha = '';
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const runDir = path.join(OUT, `run-${stamp}`);
const goldDir = path.join(OUT, 'golden', profileName);
if (golden && !fs.existsSync(goldDir)) {
  console.error(`visual: no goldens in ${goldDir}; store them first with --update`);
  process.exit(2);
}

if (!update && !golden) {
  try {
    baseSha = git('rev-parse', '--verify', `${baseRev}^{commit}`).toString().trim();
  } catch {
    console.error(`visual: "${baseRev}" is not a revision in this repository`);
    process.exit(2);
  }
}
// The browser first: without one, say how to get it before spending time on builds.
const { browser, sceneScale } = await launch({ profile: profileName });
const servers = [];
let exitCode = 0;
try {
  fs.mkdirSync(OUT, { recursive: true });
  const headSite = path.join(OUT, 'head/site');
  fs.rmSync(headSite, { recursive: true, force: true });
  log(`working tree: built in ${build(ROOT, headSite)} s`);
  const baseSite = baseSha ? buildBase() : null;

  const head = { ...(await serveSite(headSite)), revision: revisionOf(headSite), site: headSite };
  servers.push(head);
  const base = baseSite
    ? { ...(await serveSite(baseSite)), revision: revisionOf(baseSite), site: baseSite }
    : null;
  if (base) servers.push(base);
  // A view of a live fixture variant (`live: 's1'`) is served by a second server of the same site.
  const variants = new Map();
  const on = async (srv, v) => {
    if (!v.live) return srv;
    const k = `${srv.site}|${v.live}`;
    if (!variants.has(k)) {
      const s = { ...(await serveSite(srv.site, { live: liveDir(v.live) })), revision: srv.revision };
      servers.push(s);
      variants.set(k, s);
    }
    return variants.get(k);
  };
  log(`profile ${profileName}, ${views.length} view(s)`);

  if (update) {
    fs.mkdirSync(goldDir, { recursive: true });
    for (const v of views) {
      const h = await capture(browser, await on(head, v), v, sceneScale);
      fs.writeFileSync(path.join(goldDir, `${v.name}.png`), h.png);
      fs.writeFileSync(path.join(goldDir, `${v.name}.hud.txt`), h.hud);
      if (h.state) fs.writeFileSync(path.join(goldDir, `${v.name}.state.json`), h.state);
      else fs.rmSync(path.join(goldDir, `${v.name}.state.json`), { force: true });
      log(`stored ${v.name}`);
    }
    log(`goldens in ${goldDir}`);
  } else {
    const cmp = await browser.newPage();
    const rows = [];
    for (const v of views) {
      const dir = path.join(runDir, v.name);
      fs.mkdirSync(dir, { recursive: true });
      const h = await capture(browser, await on(head, v), v, sceneScale);
      let b;
      if (base) b = await capture(browser, await on(base, v), v, sceneScale);
      else {
        const g = (ext) => {
          const f = path.join(goldDir, `${v.name}${ext}`);
          return fs.existsSync(f) ? fs.readFileSync(f) : null;
        };
        const png = g('.png');
        if (!png) {
          console.error(`visual: no golden for ${v.name}; run --update`);
          exitCode = 2;
          continue;
        }
        b = {
          png,
          hud: String(g('.hud.txt') || ''),
          state: g('.state.json') && String(g('.state.json')),
          errors: [],
          missing: [],
        };
      }
      for (const [side, r] of [
        ['base', b],
        ['head', h],
      ]) {
        fs.writeFileSync(path.join(dir, `${side}.png`), r.png);
        fs.writeFileSync(path.join(dir, `${side}.hud.txt`), r.hud);
        if (r.state) fs.writeFileSync(path.join(dir, `${side}.state.json`), r.state);
      }
      const px = await comparePng(cmp, b.png, h.png);
      fs.writeFileSync(path.join(dir, 'diff.png'), px.diff);
      const hud = diffLines(b.hud, h.hud);
      const state = b.state && h.state ? diffLines(b.state, h.state) : [];
      const stateNote =
        b.state && h.state
          ? ''
          : h.state
            ? 'state hook only in the working tree'
            : b.state
              ? 'state hook only in the base'
              : 'no state hook';
      const errors = [
        ...h.errors.filter((e) => !b.errors.includes(e)).map((e) => 'new page error: ' + e),
        // a build without an element the view acts on did not show the view: a difference
        ...b.missing.map((s) => `the base has no element ${s}`),
        ...h.missing.map((s) => `the working tree has no element ${s}`),
      ];
      const pass = px.pass && !hud.length && !state.length && !errors.length;
      const vp = `${v.viewport.width}x${v.viewport.height}${v.touch ? ' touch' : ''}`;
      rows.push({
        ...px,
        name: v.name,
        href: viewHref(v),
        viewport: vp,
        left: base ? `${baseRev} (${baseSha.slice(0, 12)})` : `golden (${profileName})`,
        pass,
        hud,
        state,
        errors,
        stateNote,
      });
      log(
        `${pass ? 'same   ' : 'DIFFERS'} ${v.name.padEnd(18)} pixels ${(px.ratio * 100).toFixed(3)} %` +
          (hud.length ? `, text ${hud.length / 2} line(s)` : '') +
          (state.length ? ', state' : '') +
          (errors.length ? `, ${errors.length} error(s) or missing element(s)` : ''),
      );
    }
    const title = base ? `${baseRev} → working tree` : `goldens (${profileName}) → working tree`;
    report(runDir, title, rows);
    const latest = path.join(OUT, 'latest');
    fs.rmSync(latest, { force: true });
    fs.symlinkSync(runDir, latest);
    const failed = rows.filter((r) => !r.pass).length;
    log(`${rows.length - failed} of ${rows.length} the same. Report: ${path.join(runDir, 'report.html')}`);
    if (failed && !exitCode) exitCode = 1;
  }
} finally {
  await browser.close();
  for (const s of servers) s.close();
  removeLiveDirs();
}
process.exit(exitCode);
