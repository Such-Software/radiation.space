/**
 * Render the site's link-preview card and app icons from the running explorer and the favicon.
 *
 * Writes into site/static/ (copied to the site root by build-site.mjs):
 *   og.jpg                1200 x 630  shared-link preview: the explorer near Earth, with the title
 *   og-mission.jpg        1200 x 630  preview of the Fly to Mars game: its title art and name
 *   apple-touch-icon.png  180 x 180   home-screen icon on iOS, from favicon.svg
 *   icon-512.png          512 x 512   install icon for the web manifest, from favicon.svg
 *
 * `--only mission` renders the game's card alone.
 *
 * The outputs are committed; rerun this after a visual change worth showing in previews. It needs
 * a Chromium and playwright-core, which are not dependencies of the site:
 *
 *   SITE_OUT=~/Build/radiation.space/site node tools/build-site.mjs
 *   node tools/serve.mjs ~/Build/radiation.space/site --port 8137 &
 *   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core CHROME=/path/to/chrome \
 *     node tools/render-cards.mjs --url http://localhost:8137/
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './lib/files.mjs';

const ROOT = repoRoot(import.meta.url);
const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : def;
};
const url = arg('--url', 'http://localhost:8137/');
const only = arg('--only', '');
const out = path.join(ROOT, 'site/static');
const pw = process.env.PLAYWRIGHT_CORE;
const chrome = process.env.CHROME;
if (!pw || !chrome) {
  console.error(
    'render-cards: set PLAYWRIGHT_CORE (a playwright-core folder) and CHROME (a Chromium binary).',
  );
  process.exit(2);
}
const { chromium } = await import(pathToFileURL(path.join(pw, 'index.mjs')).href);
const browser = await chromium.launch({
  executablePath: chrome,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

// Inlined: a page made with setContent cannot load file: URLs.
const font = (w) =>
  'data:font/woff2;base64,' +
  fs
    .readFileSync(
      path.join(ROOT, `node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-${w}-normal.woff2`),
    )
    .toString('base64');
const fav = fs.readFileSync(path.join(out, 'favicon.svg'), 'utf8');

if (only !== 'mission') {
  // 1. The scene: Earth's belts and field from slightly above, every interface element hidden.
  const scene = await (
    await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 })
  ).newPage();
  const q = new URLSearchParams({
    focus: 'earth',
    dist: String((11 * 6371) / 1.495978707e8),
    az: '205',
    el: '18',
    pause: '1',
    hint: '0',
  });
  await scene.goto(url + '?' + q + '&preset=Radiation%20belts', { waitUntil: 'load' });
  await scene.addStyleTag({
    content:
      'body > *:not(canvas):not(#labels) { display: none !important; } #labels { display: none !important; }',
  });
  await scene.waitForTimeout(4000);
  const sceneSrc = 'data:image/png;base64,' + (await scene.screenshot({ type: 'png' })).toString('base64');

  // 2. The card: the scene, a dark wash on the left, the title.
  const card = await (
    await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  ).newPage();
  await card.setContent(`<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Plex; src: url(${font(400)}); font-weight: 400; }
  @font-face { font-family: Plex; src: url(${font(600)}); font-weight: 600; }
  @font-face { font-family: Plex; src: url(${font(700)}); font-weight: 700; }
  html, body { margin: 0; width: 1200px; height: 630px; background: #05070b; overflow: hidden; }
  .bg { position: absolute; top: 0; bottom: 0; left: 330px; width: 1200px; background: url(${sceneSrc}) center / cover; }
  .wash { position: absolute; inset: 0; background: linear-gradient(90deg, #05070bf2 0%, #05070bd9 38%, #05070b00 72%); }
  .t { position: absolute; left: 72px; top: 150px; width: 560px; font-family: Plex; color: #e8edf5; }
  .brand { display: flex; align-items: center; gap: 18px; font-size: 54px; font-weight: 700; letter-spacing: -0.5px; }
  .brand svg { width: 64px; height: 64px; }
  h2 { font-size: 30px; font-weight: 600; line-height: 1.25; margin: 34px 0 18px; color: #e8edf5; }
  p { font-size: 22px; line-height: 1.45; margin: 0; color: #a9b4c4; }
  .live { display: inline-flex; align-items: center; gap: 10px; margin-top: 30px; font-size: 19px; color: #c8d2e0; }
  .live i { width: 11px; height: 11px; border-radius: 50%; background: #ff5a4f; box-shadow: 0 0 10px #ff5a4f; }
</style>
<div class="bg"></div><div class="wash"></div>
<div class="t">
  <div class="brand">${fav}radiation.space</div>
  <h2>Space radiation in 3D, from interstellar space to low Earth orbit</h2>
  <p>Particle spectra, shielding and dose at any point, every number traced to its source.</p>
  <div class="live"><i></i>Live space weather from NOAA</div>
</div>`);
  await card.evaluate(() => document.fonts.ready);
  await card.screenshot({ path: path.join(out, 'og.jpg'), type: 'jpeg', quality: 86 });

  // 3. Icons, from the favicon at full bleed (iOS rounds the corners itself).
  for (const [name, px] of [
    ['apple-touch-icon.png', 180],
    ['icon-512.png', 512],
  ]) {
    const p = await (await browser.newContext({ viewport: { width: px, height: px } })).newPage();
    const svg = fav.replace('rx="14"', 'rx="0"');
    await p.setContent(
      `<!doctype html><style>html,body{margin:0;background:#05070b}svg{display:block;width:${px}px;height:${px}px}</style>${svg}`,
    );
    await p.screenshot({ path: path.join(out, name), type: 'png' });
  }
}

// 4. The game's card: its title art (the orbits, the transfer arc, a ship on it) and its name.
async function missionCard() {
  const page = await (
    await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 })
  ).newPage();
  await page.goto(new URL('mission/', url).href, { waitUntil: 'load' });
  await page.addStyleTag({ content: '.title-in { display: none !important; }' });
  await page.waitForTimeout(1500);
  const art = 'data:image/png;base64,' + (await page.screenshot({ type: 'png' })).toString('base64');
  const card = await (
    await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  ).newPage();
  await card.setContent(`<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Plex; src: url(${font(400)}); font-weight: 400; }
  @font-face { font-family: Plex; src: url(${font(600)}); font-weight: 600; }
  @font-face { font-family: Plex; src: url(${font(700)}); font-weight: 700; }
  html, body { margin: 0; width: 1200px; height: 630px; background: #05070b; overflow: hidden; }
  .bg { position: absolute; inset: 0; background: url(${art}) center / cover; }
  .t { position: absolute; left: 72px; top: 132px; width: 680px; font-family: Plex; color: #f0efec; }
  .k { font-size: 20px; letter-spacing: 0.14em; text-transform: uppercase; color: #8fd0ff; }
  h1 { font-size: 92px; font-weight: 700; letter-spacing: -1.5px; line-height: 1; margin: 14px 0 22px; }
  p { font-size: 27px; line-height: 1.4; margin: 0; color: #b9b7b0; max-width: 600px; }
  .s { margin-top: 30px; font-size: 20px; color: #ffcf7a; }
</style>
<div class="bg"></div>
<div class="t">
  <div class="k">radiation.space</div>
  <h1>Fly to Mars</h1>
  <p>Get a crew to Mars through real solar storms without spending their careers on the way.</p>
  <div class="s">Pick the window, the speed and the wall. Shelter the crew. Brake at Mars.</div>
</div>`);
  await card.evaluate(() => document.fonts.ready);
  await card.screenshot({ path: path.join(out, 'og-mission.jpg'), type: 'jpeg', quality: 86 });
}
await missionCard();
await browser.close();
for (const f of only === 'mission'
  ? ['og-mission.jpg']
  : ['og.jpg', 'og-mission.jpg', 'apple-touch-icon.png', 'icon-512.png'])
  console.log(`wrote site/static/${f} (${(fs.statSync(path.join(out, f)).size / 1024).toFixed(0)} kB)`);
