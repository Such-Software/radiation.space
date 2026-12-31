// What a launch visitor would trip on: menu heights in Safari's engine, panels over the planet on an
// upright tablet, a caption over the scale line, and a Moon link that keeps its shelter and time span.
// Run after building the site; a revision argument checks the live site instead, and a second
// argument runs only the views whose name starts with it (`fit.mjs '' moon-link`).
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { launch, loadPlaywright, serveSite } from './browser.mjs';
import { FIXTURE_NOW } from './views.mjs';

const out = homedir() + '/Build/radiation.space/visual/fit';
mkdirSync(out, { recursive: true });
const [rev, only = ''] = process.argv.slice(2);
const { browser: chrome } = await launch();
const safari = await (await loadPlaywright(process.env, 'webkit')).launch();
const site = rev ? null : await serveSite('dist');
const base = site?.url ?? 'https://radiation.space/';
const problems = [];
const overlap = (a, b) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

async function view(browser, name, options, run) {
  if (!name.startsWith(only)) return;
  const p = await browser.newPage(options);
  p.setDefaultTimeout(rev ? 55000 : 15000);
  p.on('pageerror', (e) => /ResizeObserver/.test(e.message) || problems.push(`${name}: ${e.message}`));
  const shot = (tag = '') => p.screenshot({ path: `${out}/${name}${tag}.png`, scale: 'css' });
  try {
    if (!rev) await p.clock.setFixedTime(new Date(FIXTURE_NOW));
    await run(p, shot);
    console.log('ok', name);
  } catch (e) {
    problems.push(`${name}: ${e.message}`);
    await shot('-failed').catch(() => {});
  }
  await p.close();
}
const box = (p, sel) =>
  p.$eval(sel, (e) => {
    const { left, right, top, bottom } = e.getBoundingClientRect();
    return { left, right, top, bottom };
  });

const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };
const jobs = [];
// 1. Menus in Safari's engine on a phone.
for (const [name, path] of [
  ['moon', '?v=2&f=moon&u=dose&shot=1'],
  ['explorer', 'explorer/'],
  ['silicon', 'silicon/'],
  ['lab', 'lab/'],
  ['collisions', 'collisions/'],
  ['particles', 'particles/?lesson=atom'],
])
  jobs.push(() =>
    view(safari, `menus-${name}`, phone, async (p, shot) => {
      await p.goto(base + path, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('select', { state: 'attached' });
      await p.waitForTimeout(1500);
      const menus = await p.$$eval('select', (list) =>
        list
          .filter((e) => e.getClientRects().length)
          .map((e) => [e.id, Math.round(e.getBoundingClientRect().height)]),
      );
      await shot();
      console.log(name, JSON.stringify(menus));
      for (const [id, h] of menus) assert.ok(h >= 48, `#${id} is ${h} px tall`);
    }),
  );
// 2. An upright tablet: the planet clears every panel.
for (const [width, height] of [
  [768, 1024],
  [820, 1180],
  [1024, 1366],
])
  for (const [name, query, radius] of [
    ['earth', '?v=2&shot=1', 0.04],
    ['moon', '?v=2&f=moon&u=dose&shot=1', 0.14],
  ])
    jobs.push(() =>
      view(
        chrome,
        `tablet-${width}-${name}`,
        { viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce' },
        async (p, shot) => {
          await p.goto(base + query, { waitUntil: 'domcontentloaded' });
          await p.waitForSelector('#labels [data-object]', { state: 'attached' });
          if (name === 'moon') await p.waitForSelector('.dose-reading');
          await p.waitForTimeout(2500);
          await shot();
          const c = await p.evaluate(() => {
            const el = document.querySelector('#c');
            return { w: el.clientWidth, h: el.clientHeight };
          });
          const panels = [];
          for (const sel of [
            '#nowcard',
            '#toolbar',
            '#dock',
            '#legrow',
            ...(name === 'moon' ? ['#drawer'] : []),
          ])
            panels.push([sel, await box(p, sel)]);
          const rect = (s) => panels.find(([k]) => k === s)[1];
          // the center the camera aims at: between the panels (scene/renderer.js clearOfPanels)
          const right = name === 'moon' ? rect('#drawer').left : c.w;
          const cx = right / 2;
          const cy = (Math.max(rect('#toolbar').bottom, rect('#nowcard').bottom) + rect('#dock').top) / 2;
          const r = radius * c.h;
          const disc = { left: cx - r, right: cx + r, top: cy - r, bottom: cy + r };
          for (const [sel, b] of panels) assert.equal(overlap(disc, b), 0, `${sel} covers the ${name}`);
        },
      ),
    );
// 3. The highlight caption and the scale line.
for (const [width, height] of [
  [820, 1180],
  [1440, 900],
])
  jobs.push(() =>
    view(chrome, `caption-${width}`, { viewport: { width, height } }, async (p, shot) => {
      await p.goto(base + '?v=2&l=storm&f=sun&shot=1', { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('#legend .ln', { state: 'attached' });
      await p.waitForTimeout(1200);
      await p.$eval('#spotcap', (e) => {
        e.style.transition = 'none';
        e.innerHTML =
          '<span class="sw"></span><b>Solar wind plasma</b><span class="txt">Coronal outflow at 300 to 800 km/s</span>';
        e.classList.add('on');
      });
      await shot();
      assert.equal(overlap(await box(p, '#spotcap'), await box(p, '#scale')), 0, 'caption over the scale');
    }),
  );
// 4. A Moon link keeps the shelter and the time span, and an old link its defaults.
jobs.push(() =>
  view(
    chrome,
    'moon-link',
    { viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' },
    async (p, shot) => {
      const chosen = async () => [await p.inputValue('#d-wall'), await p.inputValue('#d-dur')];
      const go = async (q) => {
        await p.goto(base + q, { waitUntil: 'domcontentloaded' });
        await p.waitForSelector('.dose-reading');
      };
      await go('?v=2&f=moon&u=dose&shot=1');
      assert.deepEqual(await chosen(), ['soil200', '1']);
      await p.selectOption('#d-wall', 'soil100');
      await p.selectOption('#d-dur', '365.25');
      await p.waitForFunction(() => /[?&]w=soil100&h=1y/.test(location.search));
      const query = await p.evaluate(() => location.search);
      await p.waitForFunction(() => !document.querySelector('#dose').classList.contains('pending'));
      // The first dose uses assumed inputs until the live summary arrives, so wait for it to settle.
      const settled = async () => {
        await p.waitForFunction(() => /\d/.test(document.querySelector('#now-dose-body').textContent));
        await p.waitForTimeout(2500);
        return p.innerText('#d-compare');
      };
      const want = await settled();
      for (const q of [query, '?v=2&f=moon&w=al10&h=30d&u=dose&shot=1', '?v=2&w=al30&h=1h&u=dose&shot=1']) {
        await go(q);
        const w = /w=(\w+)/.exec(q)[1].replace('al', '');
        assert.equal((await chosen())[0], w, q);
        if (q === query) {
          assert.equal(await settled(), want);
          await shot();
        }
      }
    },
  ),
);
// 5. The glow around Earth is as strong on a dense screen as on a plain one, and leaves the planet
// visible. Measured from the picture: the nearly white pixels and the mean brightness around Earth.
jobs.push(async () => {
  const seen = {};
  for (const density of [1, 2])
    await view(
      chrome,
      `glow-density-${density}`,
      { viewport: { width: 1440, height: 900 }, deviceScaleFactor: density },
      async (p, shot) => {
        await p.goto(base + '?v=2&shot=1', { waitUntil: 'domcontentloaded' });
        await p.waitForSelector('#labels [data-object]', { state: 'attached' });
        await p.waitForTimeout(4000);
        const src = 'data:image/png;base64,' + (await shot()).toString('base64');
        seen[density] = await p.evaluate(async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = Object.assign(document.createElement('canvas'), { width: 400, height: 320 });
          const g = c.getContext('2d');
          g.drawImage(img, 520, 290, 400, 320, 0, 0, 400, 320);
          const d = g.getImageData(0, 0, 400, 320).data;
          let white = 0;
          let sum = 0;
          for (let i = 0; i < d.length; i += 4) {
            white += Math.min(d[i], d[i + 1], d[i + 2]) > 215;
            sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
          }
          return { white: white / (d.length / 4), mean: sum / (d.length / 4) };
        }, src);
        const { white, mean } = seen[density];
        console.log(`density ${density}: ${(white * 100).toFixed(1)}% white, mean ${mean.toFixed(0)}`);
        assert.ok(white < 0.06, `${(white * 100).toFixed(1)}% of the view around Earth is white`);
        if (density === 2 && seen[1])
          assert.ok(Math.abs(mean / seen[1].mean - 1) < 0.2, 'the glow depends on the screen density');
      },
    );
});
try {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) await jobs[next++]();
  };
  await Promise.all(Array.from({ length: rev ? 1 : 3 }, worker));
} finally {
  await chrome.close();
  await safari.close();
  site?.close?.();
}
console.log(problems.length ? problems.join('\n') : 'fit: 0 problems');
process.exit(problems.length ? 1 : 0);
