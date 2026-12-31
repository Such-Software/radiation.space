// UI audit of the static reference pages: one of each kind, across the device matrix.
//   PLAYWRIGHT_CORE=... node tools/visual/pages.mjs [revision]
// Without a revision it checks dist/. With one it checks the live site at that revision, on two sizes.
import { launch, serveSite } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const out = homedir() + '/Build/radiation.space/visual/pages';
mkdirSync(out, { recursive: true });
const PAGES = [
  'wiki/',
  'wiki/glossary.html',
  'isotopes/',
  'isotopes/cesium.html',
  'isotopes/cesium-137.html',
  'isotopes/uranium-238.html',
  'isotopes/iron-56.html',
  'isotopes/hydrogen-3.html',
  'lessons/',
  'lessons/photon.html',
  'lessons/xray-gamma.html',
  'storms/',
  'storms/halloween-2003.html',
  'storms/october-1989.html',
];
const { browser } = await launch({ tool: 'pages' });
const rev = process.argv[2];
const site = rev ? null : await serveSite('dist');
const base = site?.url ?? 'https://radiation.space/';
const errors = [];
if (rev) {
  const live = await (await fetch(base + 'version.json')).json();
  assert.ok(live.revision.startsWith(rev), `live is ${live.revision}`);
}
const sizes = [
  [390, 844, 3],
  [1280, 720, 2],
  ...(rev
    ? []
    : [
        [320, 568, 3],
        [360, 740, 3],
        [844, 390, 3],
        [820, 1180, 2],
        [1512, 982, 2],
        [1920, 1080, 1],
      ]),
];
async function audit([width, height, dpr]) {
  const p = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    hasTouch: dpr === 3,
  });
  p.on('pageerror', (e) => errors.push([width, e.message]));
  p.on('console', (m) => m.type() === 'error' && errors.push([width, m.text()]));
  for (const rel of PAGES) {
    await p.goto(base + rel);
    await p.evaluate(() => document.fonts.ready);
    const faults = await p.evaluate(() => {
      const bad = [];
      if (/\bundefined\b|\bNaN\b/.test(document.body.innerText)) bad.push('prints undefined or NaN');
      const wide = document.documentElement.scrollWidth - innerWidth;
      if (wide > 0) bad.push(`page is ${wide}px too wide`);
      if (
        !document.querySelector('.rs-head .rs-mark') ||
        !document.querySelector('.rs-head [data-site-menu]')
      )
        bad.push('needs the shared header');
      if (document.querySelectorAll('h1').length !== 1) bad.push('needs one h1');
      // Links inside running text and tables are text; the rest are controls and need a full target.
      const controls = document.querySelectorAll(
        '.crumbs a, .go, .chips a, .chart a, .elements a, .steps a, .cards a, .check summary, .pager a, .top a, .top button',
      );
      for (const n of controls) {
        if (!n.offsetWidth) continue;
        const least = n.closest('.top') ? 44 : 47.5;
        if (n.offsetHeight < least || (n.offsetWidth < least && !n.closest('.chart')))
          bad.push(`small: ${n.innerText} ${n.offsetWidth}x${n.offsetHeight}`);
        if (n.scrollWidth > n.clientWidth + 1) bad.push(`overflows: ${n.innerText}`);
      }
      for (const n of document.querySelectorAll('main *')) {
        if (!n.offsetWidth || ![...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()))
          continue;
        const size = parseFloat(getComputedStyle(n).fontSize);
        if (size < 13) bad.push(`text ${size}px: ${n.textContent.slice(0, 30)}`);
      }
      const dates = [...document.querySelectorAll('.dates span')].filter((n) => n.offsetWidth);
      dates.slice(1).forEach((n, i) => {
        if (n.getBoundingClientRect().left < dates[i].getBoundingClientRect().right + 6)
          bad.push(`dates touch at ${n.textContent}`);
      });
      return bad;
    });
    if (rel === 'storms/halloween-2003.html') {
      await p.locator('#storm').press('ArrowRight');
      if (!/19 October 2003/.test(await p.innerText('.clock'))) faults.push('arrow key reads nothing');
      const plot = p.locator('.plot').nth(1);
      await plot.scrollIntoViewIfNeeded();
      const r = await plot.boundingBox();
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      if (!/pfu/.test(await p.locator('[data-series=protons_ge10]').innerText()))
        faults.push('pointer reads nothing');
    }
    if (faults.length) errors.push([width, rel, [...new Set(faults)].slice(0, 6)]);
    if (!rev)
      await p.screenshot({
        path: `${out}/${width}-${rel.replace(/\/$/, '').replace(/[/.]/g, '-')}.jpg`,
        type: 'jpeg',
        fullPage: true,
        scale: 'css',
      });
  }
  await p.close();
}
try {
  const queue = [...sizes];
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      while (queue.length) await audit(queue.shift());
    }),
  );
  for (const e of errors) console.error(JSON.stringify(e));
  console.log(`pages: ${sizes.length} sizes, ${PAGES.length} pages, ${errors.length} problem(s)`);
  process.exitCode = errors.length ? 1 : 0;
} finally {
  await browser.close();
  site?.close();
}
