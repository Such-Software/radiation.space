/**
 * Render the site's link-preview card, app icons and install screenshots from a built site and
 * the favicon.
 *
 * Writes into site/static/ (copied to the site root by build-site.mjs):
 *   og.jpg                1200 x 630   shared-link preview: the explorer near Earth, with the title
 *   og-mission.jpg        1200 x 630   preview of the Fly to Mars game: its title art and name
 *   og-<app>.jpg          1200 x 630   previews of the primer and the labs (`--only apps`, or one id)
 *   apple-touch-icon.png  180 x 180    home-screen icon on iOS, from favicon.svg
 *   icon-192.png          192 x 192    install icon for the web manifest, from favicon.svg
 *   icon-512.png          512 x 512    install icon for the web manifest, from favicon.svg
 *   icon-maskable-512.png 512 x 512    the same artwork inside the maskable safe circle (80 %)
 *   screen-phone.png      780 x 1688   manifest screenshot, narrow: the live view on a phone
 *   screen-wide.png       2880 x 1800  manifest screenshot, wide: the live view on a desktop
 *
 * The outputs are committed; rerun this after a visual change worth showing in previews or the
 * install dialog. The pages render with `shot=1` on the visual harness's fake clock, with the frozen
 * live data of tools/visual/fixtures/live, so a rerun of the same code gives the same pictures and
 * never shows the network's conditions of the day. It needs playwright-core and a Chromium, which
 * are not dependencies of the site (tools/visual/browser.mjs finds them). `--only mission` renders
 * the game's card alone:
 *
 *   SITE_OUT=~/Build/radiation.space/site node tools/build-site.mjs
 *   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core [CHROME=/path/to/chrome] \
 *     node tools/render-cards.mjs --site ~/Build/radiation.space/site [--only og,icons,screens,mission]
 *
 * --site defaults to SITE_OUT, then dist/. --out writes somewhere other than site/static/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './lib/files.mjs';
import { launch, openView, serveSite } from './visual/browser.mjs';
import { resolveView, VIEWS } from './visual/views.mjs';

const ROOT = repoRoot(import.meta.url);
const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : def;
};
const site = path.resolve(arg('--site', process.env.SITE_OUT || path.join(ROOT, 'dist')));
const out = path.resolve(arg('--out', path.join(ROOT, 'site/static')));
const only = new Set(arg('--only', 'og,icons,screens,mission').split(','));
const fav = fs.readFileSync(path.join(ROOT, 'site/static/favicon.svg'), 'utf8');
if (!fs.existsSync(path.join(site, 'index.html'))) {
  console.error(`render-cards: no built site at ${site}; build it first (node tools/build-site.mjs)`);
  process.exit(2);
}
fs.mkdirSync(out, { recursive: true });

const written = [];
const { browser } = await launch({ tool: 'render-cards' });
const server = await serveSite(site);

/**
 * A page of the built site, settled on the fake clock, at twice the CSS pixel density. The footer's
 * build revision is hidden: it would date the picture and differ on every rerun.
 */
const shoot = async (view, file) => {
  const { page, context } = await openView(browser, server.url, resolveView(view), { deviceScaleFactor: 2 });
  await page.evaluate(() =>
    document.querySelectorAll('.rev').forEach((el) => {
      const before = el.previousSibling;
      if (before && before.nodeType === Node.TEXT_NODE) before.nodeValue = before.nodeValue.trimEnd();
      el.remove();
    }),
  );
  const png = await page.screenshot({ type: 'png' });
  await context.close();
  if (file) {
    fs.writeFileSync(path.join(out, file), png);
    written.push(file);
  }
  return png;
};

// Inlined: a page made with setContent cannot load file: URLs.
const font = (w) =>
  'data:font/woff2;base64,' +
  fs
    .readFileSync(
      path.join(ROOT, `node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-${w}-normal.woff2`),
    )
    .toString('base64');

// 1. The card: Earth's belts and field from slightly above, then a dark wash on the left and the title.
if (only.has('og')) {
  // The visual check's belts view: the same address, camera and clock.
  const belts = VIEWS.find((v) => v.name === 'belts');
  const scene = await shoot(
    { ...belts, name: 'og', viewport: { width: 1200, height: 630 }, hideUi: true },
    null,
  );
  const card = await (
    await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  ).newPage();
  await card.setContent(`<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Plex; src: url(${font(400)}); font-weight: 400; }
  @font-face { font-family: Plex; src: url(${font(600)}); font-weight: 600; }
  @font-face { font-family: Plex; src: url(${font(700)}); font-weight: 700; }
  html, body { margin: 0; width: 1200px; height: 630px; background: #05070b; overflow: hidden; }
  .bg { position: absolute; top: 0; bottom: 0; left: 330px; width: 1200px; background: url(data:image/png;base64,${scene.toString('base64')}) center / cover; }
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
  await card.context().close();
  written.push('og.jpg');
}

// 2. Icons from the favicon. "any" icons are full bleed (iOS and launchers round the corners
// themselves). The maskable icon may be cropped to any shape down to the centered circle of 80 %
// of its width, so its artwork (25 + 1.25 of 32 units from the center, 82 %) is scaled by 0.8 to
// about 66 %, on a full-bleed background.
if (only.has('icons')) {
  const bg = fav.match(/<rect\b[^>]*\/>/)[0];
  const fullBleed = fav.replace(bg, bg.replace(/\s*rx="[^"]*"/, ''));
  const maskable = fav
    .replace(
      bg,
      bg.replace(/\s*rx="[^"]*"/, '') + '<g transform="translate(32 32) scale(0.8) translate(-32 -32)">',
    )
    .replace('</svg>', '</g></svg>');
  for (const [name, px, svg] of [
    ['apple-touch-icon.png', 180, fullBleed],
    ['icon-192.png', 192, fullBleed],
    ['icon-512.png', 512, fullBleed],
    ['icon-maskable-512.png', 512, maskable],
  ]) {
    const p = await (await browser.newContext({ viewport: { width: px, height: px } })).newPage();
    await p.setContent(
      `<!doctype html><style>html,body{margin:0;background:#05070b}svg{display:block;width:${px}px;height:${px}px}</style>${svg}`,
    );
    await p.screenshot({ path: path.join(out, name), type: 'png' });
    await p.context().close();
    written.push(name);
  }
}

// 3. Install screenshots: the live first screen, with the frozen live strip, at device scale 2.
if (only.has('screens')) {
  const live = { v: '2', nohl: '1', shot: '1' };
  await shoot(
    { name: 'screen-phone', path: '', query: live, viewport: { width: 390, height: 844 }, touch: true },
    'screen-phone.png',
  );
  await shoot(
    { name: 'screen-wide', path: '', query: live, viewport: { width: 1440, height: 900 } },
    'screen-wide.png',
  );
}

// 4. The game's card: its title art (the orbits, the transfer arc, a ship on it) and its name.
if (only.has('mission')) {
  const { page, context } = await openView(
    browser,
    server.url,
    resolveView({ name: 'og-mission', path: 'mission/', query: {}, viewport: { width: 1200, height: 630 } }),
    { deviceScaleFactor: 2 },
  );
  // The art alone, at the size of the card's right half; the labels are drawn with it.
  await page.addStyleTag({
    content: `.rs-head, .title-in > :not(.transfer), figcaption { display: none !important; }
      .title-in { display: block !important; }
.transfer { position: fixed !important; transform: none !important; inset: 0 auto auto 560px !important; margin: 0 !important;
        width: 620px !important; height: 630px !important; max-width: none !important; }
      #title-bg { position: static !important; display: block !important; width: 620px !important;
        height: 630px !important; max-width: none !important; max-height: none !important; }`,
  });
  await page.evaluate(() => dispatchEvent(new Event('resize')));
  await page.clock.runFor(1500);
  const art = 'data:image/png;base64,' + (await page.screenshot({ type: 'png' })).toString('base64');
  await context.close();
  const card = await (
    await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  ).newPage();
  await card.setContent(`<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Plex; src: url(${font(400)}); font-weight: 400; }
  @font-face { font-family: Plex; src: url(${font(600)}); font-weight: 600; }
  @font-face { font-family: Plex; src: url(${font(700)}); font-weight: 700; }
  html, body { margin: 0; width: 1200px; height: 630px; background: #05070b; overflow: hidden; }
  .bg { position: absolute; inset: 0; background: url(${art}) center / cover; }
  .t { position: absolute; left: 72px; top: 150px; width: 520px; font-family: Plex; color: #f0efec; }
  .k { font-size: 20px; font-weight: 600; color: #83f6d7; }
  h1 { font-size: 84px; font-weight: 700; letter-spacing: -1.5px; line-height: 1; margin: 14px 0 22px; }
  p { font-size: 27px; line-height: 1.4; margin: 0; color: #b9b7b0; max-width: 600px; }
  .s { margin-top: 30px; font-size: 20px; color: #ffcf7a; }
</style>
<div class="bg"></div>
<div class="t">
  <div class="k">radiation.space</div>
  <h1>Fly to Mars</h1>
  <p>Get a crew to Mars through real solar storms without spending their careers on the way.</p>
  <div class="s">Shelter them when a storm hits.</div>
</div>`);
  await card.evaluate(() => document.fonts.ready);
  await card.screenshot({ path: path.join(out, 'og-mission.jpg'), type: 'jpeg', quality: 86 });
  await card.context().close();
  written.push('og-mission.jpg');
}

// 5. One card for each lab and the primer: its name on the left and, on the right, the part of its
// page that is the picture (`clip`, in CSS pixels of a 1440 x 900 window), faded at the edges.
const APP_CARDS = [
  {
    id: 'particles',
    path: 'particles/',
    query: { lesson: 'atom', isotope: 'Cu-63' },
    clip: { x: 640, y: 80, width: 640, height: 610 },
    title: 'Particle primer',
    text: 'From one atom to a solar storm, in 21 interactive lessons.',
  },
  {
    id: 'collisions',
    path: 'collisions/',
    query: { scene: 'wall', moment: 'impact' },
    clip: { x: 570, y: 100, width: 640, height: 680 },
    title: 'Cosmic ray collisions',
    text: 'Replay one cosmic ray striking a spacecraft wall, track by track.',
  },
  {
    id: 'lab',
    path: 'lab/',
    query: {},
    clip: { x: 640, y: 140, width: 640, height: 560 },
    title: 'Nuclear collision lab',
    text: 'Aim one nucleus at another and count what comes out.',
  },
  {
    id: 'silicon',
    path: 'silicon/',
    query: { mode: 'sweep' },
    clip: { x: 60, y: 62, width: 910, height: 730 },
    title: 'Silicon lab',
    text: 'See how light and particles leave energy in a chip.',
  },
  {
    id: 'explorer',
    path: 'explorer/',
    query: {},
    viewport: { width: 1000, height: 1100 },
    clip: { x: 36, y: 175, width: 586, height: 460 },
    title: 'Spectrum explorer',
    text: 'Particle spectra for any orbit, outside or behind a spacecraft wall.',
  },
];
for (const spec of APP_CARDS) {
  if (!only.has('apps') && !only.has(spec.id)) continue;
  const { page, context } = await openView(
    browser,
    server.url,
    resolveView({
      name: `og-${spec.id}`,
      path: spec.path,
      query: spec.query,
      viewport: spec.viewport || { width: 1440, height: 900 },
    }),
    { deviceScaleFactor: 2 },
  );
  await page.clock.runFor(1500);
  if (process.env.CARD_DEBUG)
    await page.screenshot({ path: path.join(out, `page-${spec.id}.png`), scale: 'css' });
  const art =
    'data:image/png;base64,' + (await page.screenshot({ type: 'png', clip: spec.clip })).toString('base64');
  await context.close();
  const card = await (
    await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  ).newPage();
  await card.setContent(`<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Plex; src: url(${font(400)}); font-weight: 400; }
  @font-face { font-family: Plex; src: url(${font(600)}); font-weight: 600; }
  @font-face { font-family: Plex; src: url(${font(700)}); font-weight: 700; }
  html, body { margin: 0; width: 1200px; height: 630px; background: #05070b; overflow: hidden; }
  .bg { position: absolute; top: 0; bottom: 0; left: 540px; width: 660px; background: url(${art}) center / contain no-repeat; }
  .wash { position: absolute; top: 0; bottom: 0; left: 540px; width: 660px; box-shadow: inset 0 0 50px 30px #05070b; }
  .t { position: absolute; left: 72px; top: 170px; width: 450px; font-family: Plex; color: #f0efec; }
  .k { display: flex; align-items: center; gap: 12px; font-size: 26px; font-weight: 600; color: #83f6d7; }
  .k svg { width: 36px; height: 36px; }
  h1 { font-size: 62px; font-weight: 700; letter-spacing: -1px; line-height: 1.05; margin: 22px 0 22px; }
  p { font-size: 27px; line-height: 1.4; margin: 0; color: #b9b7b0; }
</style>
<div class="bg"></div><div class="wash"></div>
<div class="t">
  <div class="k">${fav}radiation.space</div>
  <h1>${spec.title}</h1>
  <p>${spec.text}</p>
</div>`);
  await card.evaluate(() => document.fonts.ready);
  await card.screenshot({ path: path.join(out, `og-${spec.id}.jpg`), type: 'jpeg', quality: 86 });
  await card.context().close();
  written.push(`og-${spec.id}.jpg`);
}

await browser.close();
server.close();
for (const f of written) {
  const file = path.join(out, f);
  const shown = file.startsWith(ROOT + path.sep) ? path.relative(ROOT, file) : file;
  console.log(`wrote ${shown} (${(fs.statSync(file).size / 1024).toFixed(0)} kB)`);
}
