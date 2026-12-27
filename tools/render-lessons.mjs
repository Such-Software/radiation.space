#!/usr/bin/env node
/**
 * Render one still per primer lesson for its static page and link preview (tools/lib/pages.mjs).
 *
 *   node tools/build-site.mjs
 *   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node tools/render-lessons.mjs [lesson ...]
 *
 * Each still is the lesson's own scene in film mode, 1200 x 630, written to
 * site/static/lessons/<id>.jpg. The pictures are committed. Rerun this after a scene changes.
 */
import { lessons } from '../apps/particles/src/guide/index.js';
import { tasks } from '../apps/particles/src/guide/investigate.js';
import { launch, serveSite } from './visual/browser.mjs';
import { mkdirSync } from 'node:fs';

/** The step and moment that show the idea best, where the quiz's answer does not. */
const MOMENT = { atom: [0, 1], radiation: [0, 0.6], sun: [2, 0.6], water: [2, 0.55], spectrum: [3, null] };
const only = process.argv.slice(2);
for (const id of only)
  if (!lessons.some((l) => l.id === id)) throw new Error(`render-lessons: no lesson "${id}"`);
const queue = lessons.filter((l) => !only.length || only.includes(l.id));
mkdirSync('site/static/lessons', { recursive: true });

const { browser } = await launch({ tool: 'render-lessons' });
const site = await serveSite('dist');
const errors = [];
async function worker() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  page.on('pageerror', (e) => errors.push(e.message));
  for (let l = queue.shift(); l; l = queue.shift()) {
    const [v, at] = MOMENT[l.id] ?? [tasks[l.id]?.[1] ?? 0, null];
    const t = at ?? l.position?.(v) ?? 0.7;
    await page.goto(`${site.url}particles/?film&lesson=${l.id}&v=${v}`);
    await page.evaluate(async (u) => {
      await window.replay.ready;
      window.replay.draw(u);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, t);
    await page.screenshot({ path: `site/static/lessons/${l.id}.jpg`, type: 'jpeg', quality: 82 });
    console.log(l.id, v, t);
  }
}
try {
  await Promise.all([worker(), worker(), worker()]);
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await browser.close();
  site.close();
}
