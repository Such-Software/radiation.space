#!/usr/bin/env node
/**
 * Build the static site: the 3D explorer at the root (two scripts: a small first one with the live
 * Now card, then the scene), the spectrum explorer under explorer/, the Fly to Mars game under
 * mission/, the collision replay under collisions/, the nuclear collision lab under lab/, the
 * wiki under wiki/, static reference pages under isotopes/, lessons/ and storms/, one-file offline copies of the apps under download/, and the service worker
 * sw.js with this build's files (tools/lib/sw.mjs).
 *
 *   node tools/build-site.mjs [--out DIR] [--dev]
 *
 * The output is a plain folder of files with relative links only. It can be served by any static
 * host, opened from disk, or used as the web root of a mobile app shell. Nothing in it loads a
 * resource from another origin; tools/site-check.mjs enforces that.
 */
import { lessons } from '../apps/particles/src/guide/index.js';
import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { buildWiki } from './lib/wiki.mjs';
import { buildPages } from './lib/pages.mjs';
import { repoRoot, walk } from './lib/files.mjs';
import { serviceWorker, precacheList } from './lib/sw.mjs';
import { loadAnalytics, loadSignup, sharedHead as buildHead, sitemap, SITE_URL } from './lib/site.mjs';
import { minify, hostedTable, inlineTable, putTable } from './lib/table-slot.mjs';
import { DATA_ELEMENT as MISSION_DATA } from '../apps/mission/src/data.js';

const ROOT = repoRoot(import.meta.url);
const args = process.argv.slice(2);
const dev = args.includes('--dev');
const outArg = args.indexOf('--out');
const OUT = path.resolve(outArg >= 0 ? args[outArg + 1] : process.env.SITE_OUT || path.join(ROOT, 'dist'));

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const pkg = JSON.parse(read('package.json'));

/** Short commit id of the source tree, or "dev" when the tree is not a clean commit. */
function sourceRevision() {
  try {
    const git = (...a) =>
      execFileSync('git', a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim();
    const head = git('rev-parse', '--short=12', 'HEAD');
    return git('status', '--porcelain') ? `${head}+local` : head;
  } catch {
    return 'dev';
  }
}

const site = {
  name: 'radiation.space',
  title: 'radiation.space',
  tagline: 'The space radiation environment, from interstellar space to low Earth orbit',
  description:
    'Explore the particles and photons of space, from interstellar space to low Earth orbit, on a live clock with ' +
    'NOAA space weather: sourced models, ' +
    'spectra, shielding and dose at any point, with every number traced to a paper, a standard or a dataset.',
  version: pkg.version,
  revision: sourceRevision(),
};

/** Write a file under OUT, creating directories as needed. Returns its size in bytes. */
function emit(rel, content) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return Buffer.byteLength(content);
}

/** Write content under assets/ with a content hash in its name. Returns the path relative to OUT. */
function emitHashed(name, ext, content) {
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 10);
  const rel = `assets/${name}-${hash}.${ext}`;
  emit(rel, content);
  return rel;
}

/**
 * Size budgets, printed with every build and a warning above them, never a failure (yet). See
 * "Size" in docs/architecture/charts.md.
 * - sizeBudgets: bytes of an app script that come from files under a folder. The chart measured
 *   41 kB minified when the spectrum explorer adopted it (the design estimated 20 to 28 kB); the
 *   budget holds it near that until it is trimmed.
 * - SPARK: the sparkline entry the live Now card's first script will import, bundled on its own
 *   only to be measured, in gzip bytes because that script's budget is in gzip.
 */
const sizeBudgets = [{ dir: 'apps/shared/chart/', label: 'chart', warn: 45 * 1024 }];
const SPARK = { entry: 'apps/shared/chart/spark.js', warnGzip: 5 * 1024 };
/**
 * The 3D page's first script (`now`: the live poll and the Now card) must stay under this many
 * gzip bytes, so the measured space weather is on screen before the scene downloads
 * (docs/architecture/overview.md, "The page's two scripts"). Over it, the build fails.
 */
const FIRST_SCRIPT_GZIP = 20 * 1024;

async function bundle(entry) {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, entry)],
    bundle: true,
    format: 'iife',
    minify: !dev,
    sourcemap: dev ? 'inline' : false,
    target: ['es2020'],
    loader: { '.glb': 'binary' }, // 3D models, inlined so the one-file copies keep them
    legalComments: 'eof',
    write: false,
    metafile: true,
    logLevel: 'warning',
    // The public address, for share links (apps/shared/share.js): never built from the page's own
    // origin, which in a native shell is a bundled one.
    define: {
      __VERSION__: JSON.stringify(site.version),
      __REVISION__: JSON.stringify(site.revision),
      __SITE_URL__: JSON.stringify(SITE_URL),
    },
  });
  const inputs = Object.values(result.metafile.outputs)[0]?.inputs ?? {};
  const parts = sizeBudgets.map((b) => ({
    ...b,
    bytes: Object.entries(inputs)
      .filter(([file]) => path.relative(ROOT, path.resolve(ROOT, file)).startsWith(b.dir))
      .reduce((n, [, v]) => n + v.bytesInOutput, 0),
  }));
  return { text: result.outputFiles[0].text, parts };
}

/** Minified and gzip bytes of an entry bundled on its own, nothing written. */
async function measure(entry) {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, entry)],
    bundle: true,
    format: 'esm',
    minify: true,
    target: ['es2020'],
    write: false,
    logLevel: 'warning',
  });
  const out = result.outputFiles[0].contents;
  return { bytes: out.length, gzip: gzipSync(out, { level: 9 }).length };
}

const analytics = loadAnalytics(ROOT);
/** Head elements for a hosted page, with this build's analytics setting applied. */
const signup = loadSignup(ROOT);
const sharedHead = (root, page) =>
  buildHead(root, page, analytics, signup) +
  `\n<link rel="stylesheet" href="${root}${navCss}">\n<script defer src="${root}${navJs}" data-site-root="${root || './'}"></script>`;

function fill(html, values) {
  let out = html;
  for (const [key, value] of Object.entries(values)) {
    const token = `{{${key}}}`;
    if (!out.includes(token)) throw new Error(`build: template is missing the placeholder ${token}`);
    out = out.split(token).join(value);
  }
  const left = out.match(/\{\{[a-z_]+\}\}/);
  if (left) throw new Error(`build: unfilled placeholder ${left[0]}`);
  return out;
}

/** Script text that can sit inside a <script> element: no "</script" can end it early. */
const scriptSafe = (js) => js.replace(/<\/(script)/gi, '<\\/$1');

/**
 * Inline a stylesheet and a script into a page, for the one-file offline copies. Blocks marked
 * <!--online--> hold links to the rest of the site and are dropped; web fonts fall back to the
 * system's. `engine`, when given, is the model engine's script, carried as an inert text block
 * (id rs-engine) that apps/shared/engine/client.js starts as a blob: worker.
 */
function singleFile(html, css, js, { engine = null, firstJs = null } = {}) {
  const inline = (code) => `<script>${scriptSafe(code)}</script>`;
  const engineBlock = engine
    ? `<script type="text/plain" id="rs-engine">${scriptSafe(engine)}</script>\n`
    : '';
  let out = html
    .replace(/<!--online-->[\s\S]*?<!--\/online-->\n?/g, '')
    .replace('{{head}}', '')
    .replace(/<link rel="stylesheet" href="\{\{css\}\}"\s*\/?>/, () => `<style>\n${css}</style>`)
    .replace(/<script src="\{\{js\}\}"><\/script>/, () => `${engineBlock}${inline(js)}`);
  if (firstJs) out = out.replace(/<script src="\{\{now_js\}\}"><\/script>/, () => inline(firstJs));
  return out;
}

/**
 * An app's own stylesheet: its styles.css, or, for an app whose styles are split by component,
 * its css/ folder: base.css first, then the other files in name order, each owned by one part of
 * the interface.
 */
function ownCss(dir) {
  const folder = path.join(ROOT, dir, 'css');
  if (!fs.existsSync(folder)) return [read(`${dir}/styles.css`)];
  const files = fs
    .readdirSync(folder)
    .filter((f) => f.endsWith('.css') && f !== 'base.css')
    .sort();
  return [read(`${dir}/css/base.css`), ...files.map((f) => read(`${dir}/css/${f}`))];
}

/**
 * Build one app. Its stylesheet is the site tokens, then the shared stylesheets it lists in `css`
 * (site check rejects @import), then its own styles.css. `image` and `imageAlt` name its own link
 * preview card in place of the site's. `engine`: the app runs the model in the engine
 * (apps/shared/engine), named on the hosted page by a meta element and carried whole by its
 * one-file copy.
 */
async function buildApp({
  id,
  dir,
  outDir,
  title,
  description,
  css: shared = [],
  image,
  imageAlt,
  first,
  engine: usesEngine = false,
  section = '',
}) {
  const root = outDir ? '../' : '';
  const tokens = read('site/styles/tokens.css');
  const css = [tokens, ...[...UI_CSS, ...shared].map(read), ...ownCss(dir)].join('\n');
  const { text: js, parts } = await bundle(`${dir}/src/main.js`);
  // A first script, loaded before the main one and sharing nothing with it but globalThis.
  const firstJs = first ? (await bundle(`${dir}/${first}`)).text : null;
  const firstGzip = firstJs ? gzipSync(firstJs, { level: 9 }).length : 0;
  if (firstGzip > FIRST_SCRIPT_GZIP)
    throw new Error(
      `build: ${id}'s first script ${first} is ${(firstGzip / 1024).toFixed(1)} kB gzip, over its ` +
        `${FIRST_SCRIPT_GZIP / 1024} kB budget: move what the first paint does not need into the main script`,
    );
  const template = siteHeader(
    read(`${dir}/index.html`).replaceAll('{{siteMenu}}', siteMenu),
    '{{root}}',
    section,
  );
  const values = { root, version: site.version, revision: site.revision, title };
  const engineMeta = usesEngine
    ? `\n<meta name="radiation-space-engine" content="${root}${engine.path}">`
    : '';
  const page = fill(template.replace(/<!--\/?online-->\n?/g, ''), {
    ...values,
    head:
      sharedHead(root, { title, description, image, imageAlt, path: outDir ? `${outDir}/` : '' }) +
      engineMeta,
    css: root + emitHashed(id, 'css', css),
    ...(firstJs ? { now_js: root + emitHashed(`${id}-now`, 'js', firstJs) } : {}),
    js: root + emitHashed(id, 'js', js),
  });
  const bytes = emit(path.join(outDir, 'index.html'), page);
  const { root: _unused, ...offlineValues } = values;
  const offline = fill(
    singleFile(template, css.replace(/@font-face[^}]*\}\n?/g, ''), js, {
      engine: usesEngine ? engine.text : null,
      firstJs,
    }),
    offlineValues,
  );
  const offlineBytes = emit(`download/radiation-space-${id}.html`, offline);
  return {
    id,
    bytes,
    js: Buffer.byteLength(js),
    firstJs: firstJs ? firstJs.length : 0,
    firstGzip,
    offlineBytes,
    parts,
    engine: usesEngine,
  };
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const siteMenu = read('site/templates/menu.html');
/**
 * The shared header (site/styles/ui.css): {{siteBrand}}, the mark that leads home, and {{siteNav}},
 * Learn, Play and the site menu. A page writes its name and its own actions between them.
 */
const [, brandHtml, navHtml] = read('site/templates/header.html').split(/<!-- (?:brand|nav) -->\n/);
const siteHeader = (html, root, section = '') =>
  html
    .replaceAll('{{siteBrand}}', brandHtml.trim())
    .replaceAll(
      '{{siteNav}}',
      navHtml
        .trim()
        .replace(/ data-section="(\w+)"/g, (_, s) => (s === section ? ' aria-current="true"' : '')),
    )
    .replaceAll('{{root}}', root);
const UI_CSS = ['site/styles/ui.css', 'apps/shared/terms/terms.css'];
const navCss = emitHashed('navigation', 'css', read('site/styles/navigation.css'));
const navJs = emitHashed('navigation', 'js', (await bundle('site/scripts/navigation.js')).text);

// The model engine (apps/shared/engine): the model and the shielding table in one script, run as
// a Web Worker by the apps that use it, so the page stays responsive while an orbit is averaged.
const engine = await (async () => {
  const { text } = await bundle('apps/shared/engine/entry.js');
  return { text, path: emitHashed('engine', 'js', text), gzip: gzipSync(text, { level: 9 }).length };
})();

const apps = [];
apps.push(
  await buildApp({
    id: 'silicon',
    image: 'og-silicon.jpg',
    imageAlt: 'The silicon lab: photons crossing a silicon wafer',
    dir: 'apps/silicon',
    outDir: 'silicon',
    title: 'Silicon lab · radiation.space',
    description: 'Compare photon attenuation, induced charge and atomic displacement in silicon.',
  }),
);
apps.push(
  await buildApp({
    id: 'particles',
    image: 'og-particles.jpg',
    imageAlt: 'The particle primer: a copper atom with its electron shells',
    dir: 'apps/particles',
    section: 'learn',
    outDir: 'particles',
    title: 'Particle primer · radiation.space',
    description:
      'Compare particles in a magnetic field, follow photon interactions and explore silicon lattice damage.',
  }),
);
emit(
  'particles/lessons.json',
  JSON.stringify({
    schema: 1,
    lessons: lessons.map(({ id, name, title, body, detail, variants, caption, refs }) => ({
      id,
      chapter: name,
      title,
      body,
      detail,
      variants: variants.map((label, v) => ({
        label,
        caption: caption[v],
        url: '/particles/?lesson=' + id + '&v=' + v,
        film: 'guide-' + id + '-' + (v + 1),
      })),
      sources: refs.map(([label, url]) => ({ label, url })),
    })),
  }),
);
emit('particles/catalog.json', read('apps/particles/data/catalog.json'));
apps.push(
  await buildApp({
    id: 'collisions',
    image: 'og-collisions.jpg',
    imageAlt: 'A cosmic ray striking a spacecraft wall',
    dir: 'apps/collisions',
    outDir: 'collisions',
    title: 'Cosmic ray collisions · radiation.space',
    description:
      'Replay a single simulated cosmic ray striking the atmosphere or an aluminum spacecraft wall. Scrub through the particle tracks in three dimensions.',
  }),
);
apps.push(
  await buildApp({
    id: 'lab',
    image: 'og-lab.jpg',
    imageAlt: 'The products of a simulated nuclear collision',
    dir: 'apps/lab',
    outDir: 'lab',
    title: 'Nuclear collision lab · radiation.space',
    description:
      'Follow the products of a simulated nuclear reaction, compare beam energies and explore nuclear overlap.',
  }),
);
apps.push(
  await buildApp({
    id: '3d',
    dir: 'apps/viz3d',
    outDir: '',
    title: 'radiation.space: space radiation in 3D',
    description: site.description,
    css: ['apps/shared/chart/chart.css'],
    first: 'src/now/entry.js',
    engine: true,
  }),
);
apps.push(
  await buildApp({
    id: 'explorer',
    image: 'og-explorer.jpg',
    imageAlt: 'Proton spectra in the orbit of the Space Station',
    dir: 'apps/explorer',
    outDir: 'explorer',
    title: 'Spectrum explorer: radiation.space',
    description:
      'Particle and photon spectra for any Earth orbit or heliocentric distance, outside or inside a spacecraft wall, ' +
      'with energy bins you choose and CSV export.',
    css: ['apps/shared/chart/chart.css'],
    engine: true,
  }),
);
apps.push(
  await buildApp({
    id: 'mission',
    dir: 'apps/mission',
    section: 'play',
    outDir: 'mission',
    title: 'Fly to Mars: radiation.space',
    description:
      'Plan and fly a crewed cruise to Mars through real solar storms: pick the window, the speed ' +
      'and the wall, shelter the crew, fly the course corrections and the aerocapture, and see the dose the model gives them.',
    image: 'og-mission.jpg',
    imageAlt: 'Fly to Mars: a transfer orbit from Earth to Mars around the Sun, and the game title',
  }),
);
addTable(apps.at(-1), 'mission', { id: MISSION_DATA, file: 'data/mission.json' });

/**
 * Give a built app the JSON table it loads at run time instead of bundling (tools/lib/table-slot.mjs):
 * a preload link to the hashed file on its hosted page, the table inline in its one-file copy,
 * both under element `id`, which the app names itself (so the two cannot drift apart).
 */
function addTable(app, outDir, { id, file }) {
  const json = minify(read(file));
  const href = `${outDir ? '../' : ''}${emitHashed(id, 'json', json)}`;
  const put = (rel, element) => emit(rel, putTable(fs.readFileSync(path.join(OUT, rel), 'utf8'), element));
  app.bytes = put(path.join(outDir, 'index.html'), hostedTable(id, href));
  app.offlineBytes = put(`download/radiation-space-${app.id}.html`, inlineTable(id, json));
}

// Self-hosted fonts: the files named in site/styles/tokens.css, copied next to the stylesheets.
const fontFiles = [
  ...read('site/styles/tokens.css').matchAll(
    /url\(["']fonts\/(ibm-plex-(sans|mono)-[a-z0-9-]+\.woff2)["']\)/g,
  ),
];
if (!fontFiles.length) throw new Error('build: site/styles/tokens.css names no font files');
for (const m of fontFiles) {
  const from = path.join(ROOT, 'node_modules/@fontsource', `ibm-plex-${m[2]}`, 'files', m[1]);
  fs.mkdirSync(path.join(OUT, 'assets/fonts'), { recursive: true });
  fs.copyFileSync(from, path.join(OUT, 'assets/fonts', m[1]));
}

const wikiCss = emitHashed(
  'wiki',
  'css',
  ['site/styles/tokens.css', ...UI_CSS, 'site/styles/wiki.css'].map(read).join('\n'),
);
const wikiJs = emitHashed('wiki', 'js', (await bundle('site/scripts/wiki.js')).text);
const wiki = buildWiki({
  root: ROOT,
  site,
  siteMenu,
  siteHeader,
  cssHref: wikiCss,
  jsHref: wikiJs,
  sharedHead,
  emit,
  analytics,
  signup,
});
// The static reference pages: isotopes, lessons and storms (tools/lib/pages.mjs).
const pagesCss = emitHashed(
  'pages',
  'css',
  ['site/styles/tokens.css', ...UI_CSS, 'site/styles/wiki.css', 'site/styles/pages.css'].map(read).join('\n'),
);
const stormJs = emitHashed('storm', 'js', (await bundle('site/scripts/storm.js')).text);
const pages = buildPages({
  root: ROOT,
  site,
  siteMenu,
  siteHeader,
  cssHref: pagesCss,
  stormJs,
  sharedHead,
  emit,
});
// Every hosted page, for search engines. The one-file copies under download/ are not listed.
emit(
  'sitemap.xml',
  sitemap([
    ...['', 'particles/', 'explorer/', 'mission/', 'collisions/', 'lab/', 'silicon/'].map((p) => ({
      path: p,
    })),
    ...wiki.sitemap,
    ...pages.sitemap,
  ]),
);

fs.cpSync(path.join(ROOT, 'site/static'), OUT, { recursive: true });
emit(
  'version.json',
  `${JSON.stringify({ name: site.name, version: site.version, revision: site.revision }, null, 2)}\n`,
);
// The service worker, with this build's own files to precache (tools/lib/sw.mjs).
const precache = precacheList(walk(OUT, '.', () => true).map((f) => f.replace(/^\.\//, '')));
emit('sw.js', serviceWorker(precache, { revision: site.revision }));

const kb = (n) => `${(n / 1024).toFixed(0)} kB`;
console.log(`site ${site.version} (${site.revision}) -> ${OUT}`);
for (const a of apps) {
  const parts = a.parts
    .filter((p) => p.bytes)
    .map((p) => `   ${p.label} ${kb(p.bytes)}${p.bytes > p.warn ? ` (over its ${kb(p.warn)} budget)` : ''}`)
    .join('');
  console.log(
    `  ${a.id.padEnd(9)} script ${kb(a.js).padStart(8)}   one-file copy ${kb(a.offlineBytes).padStart(8)}${parts}`,
  );
  if (a.firstJs)
    console.log(
      `            first script ${(a.firstJs / 1024).toFixed(1)} kB, ${(a.firstGzip / 1024).toFixed(1)} kB gzip ` +
        `(budget ${FIRST_SCRIPT_GZIP / 1024} kB gzip)`,
    );
  for (const p of a.parts)
    if (p.bytes > p.warn)
      console.warn(
        `build: warning: ${a.id} carries ${kb(p.bytes)} of ${p.dir}, over the ${kb(p.warn)} budget`,
      );
}
console.log(
  `  engine    script ${kb(Buffer.byteLength(engine.text)).padStart(8)}   ${kb(engine.gzip)} gzip, a worker for ${apps
    .filter((a) => a.engine)
    .map((a) => a.id)
    .join(', ')}`,
);
const spark = await measure(SPARK.entry);
const kb1 = (n) => `${(n / 1024).toFixed(1)} kB`;
console.log(
  `  spark     entry ${kb1(spark.bytes)}, ${kb1(spark.gzip)} gzip (budget ${kb1(SPARK.warnGzip)} gzip)`,
);
if (spark.gzip > SPARK.warnGzip)
  console.warn(
    `build: warning: ${SPARK.entry} is ${kb1(spark.gzip)} gzip, over its ${kb1(SPARK.warnGzip)} budget`,
  );
console.log(`  pages     ${pages.sitemap.length} isotope, lesson and storm pages`);
console.log(`  wiki      ${wiki.pages} pages, ${wiki.citations} citations resolved`);
console.log(
  `  signup ${signup ? `${signup.app} at ${signup.origin}` : 'none'}`,
  `  analytics ${analytics ? `${analytics.provider} at ${analytics.origin}, reporting from ${analytics.domains.join(', ')}` : 'none'}`,
);
