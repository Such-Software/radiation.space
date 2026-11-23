#!/usr/bin/env node
/**
 * Build the static site: the 3D explorer at the root, the spectrum explorer under explorer/, the
 * Fly to Mars game under mission/, the wiki under wiki/, and one-file offline copies of the apps
 * under download/.
 *
 *   node tools/build-site.mjs [--out DIR] [--dev]
 *
 * The output is a plain folder of files with relative links only. It can be served by any static
 * host, opened from disk, or used as the web root of a mobile app shell. Nothing in it loads a
 * resource from another origin; tools/site-check.mjs enforces that.
 */
import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { buildWiki } from './lib/wiki.mjs';
import { repoRoot } from './lib/files.mjs';
import { loadAnalytics, sharedHead as buildHead, SITE_URL } from './lib/site.mjs';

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
const sharedHead = (root, page) => buildHead(root, page, analytics);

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

/**
 * Inline a stylesheet and a script into a page, for the one-file offline copies. Blocks marked
 * <!--online--> hold links to the rest of the site and are dropped; web fonts fall back to the
 * system's.
 */
function singleFile(html, css, js) {
  return html
    .replace(/<!--online-->[\s\S]*?<!--\/online-->\n?/g, '')
    .replace('{{head}}', '')
    .replace(/<link rel="stylesheet" href="\{\{css\}\}"\s*\/?>/, () => `<style>\n${css}</style>`)
    .replace(
      /<script src="\{\{js\}\}"><\/script>/,
      () => `<script>${js.replace(/<\/script>/g, '<\\/script>')}</script>`,
    );
}

/**
 * A JSON table an app loads at run time instead of bundling, in the page's {{data}} slot, under the
 * element id the app looks for: on a hosted page a preload link to the hashed file (the app
 * fetches its href), in the one-file copy the table itself, inline. Minified; `<` is escaped so
 * the inline copy cannot close its script element.
 */
function dataSlot(id, rel) {
  const json = JSON.stringify(JSON.parse(read(rel)));
  const hosted = (root) =>
    `<link rel="preload" id="${id}" href="${root}${emitHashed(id, 'json', json)}" as="fetch" type="application/json" crossorigin />`;
  const inline = `<script type="application/json" id="${id}">${json.replace(/</g, '\\u003c')}</script>`;
  return { hosted, inline };
}

/**
 * Build one app. Its stylesheet is the site tokens, then the shared stylesheets it lists in `css`
 * (site check rejects @import), then its own styles.css. `image` and `imageAlt` name its own link
 * preview card in place of the site's. `data` is { elementId: 'data/file.json' }, a table the app
 * loads at run time (dataSlot), filled into the template's {{data}}.
 */
async function buildApp({ id, dir, outDir, title, description, css: shared = [], image, imageAlt, data }) {
  const root = outDir ? '../' : '';
  const tokens = read('site/styles/tokens.css');
  const css = [tokens, ...shared.map(read), read(`${dir}/styles.css`)].join('\n');
  const { text: js, parts } = await bundle(`${dir}/src/main.js`);
  const template = read(`${dir}/index.html`);
  const values = { root, version: site.version, revision: site.revision, title };
  const slots = Object.entries(data || {}).map(([elId, rel]) => dataSlot(elId, rel));
  const page = fill(template.replace(/<!--\/?online-->\n?/g, ''), {
    ...values,
    ...(data && { data: slots.map((d) => d.hosted(root)).join('\n    ') }),
    head: sharedHead(root, { title, description, image, imageAlt }),
    css: root + emitHashed(id, 'css', css),
    js: root + emitHashed(id, 'js', js),
  });
  const bytes = emit(path.join(outDir, 'index.html'), page);
  const { root: _unused, ...offlineValues } = values;
  const offline = fill(singleFile(template, css.replace(/@font-face[^}]*\}\n?/g, ''), js), {
    ...offlineValues,
    ...(data && { data: slots.map((d) => d.inline).join('\n') }),
  });
  const offlineBytes = emit(`download/radiation-space-${id}.html`, offline);
  return { id, bytes, js: Buffer.byteLength(js), offlineBytes, parts };
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const apps = [];
apps.push(
  await buildApp({
    id: '3d',
    dir: 'apps/viz3d',
    outDir: '',
    title: 'radiation.space: space radiation in 3D',
    description: site.description,
    css: ['apps/shared/chart/chart.css'],
  }),
);
apps.push(
  await buildApp({
    id: 'explorer',
    dir: 'apps/explorer',
    outDir: 'explorer',
    title: 'Spectrum explorer: radiation.space',
    description:
      'Particle and photon spectra for any Earth orbit or heliocentric distance, outside or inside a spacecraft wall, ' +
      'with energy bins you choose and CSV export.',
    css: ['apps/shared/chart/chart.css'],
  }),
);
apps.push(
  await buildApp({
    id: 'mission',
    dir: 'apps/mission',
    outDir: 'mission',
    title: 'Fly to Mars: radiation.space',
    description:
      'Plan and fly a crewed cruise to Mars through real solar storms: pick the window, the speed ' +
      'and the wall, shelter the crew, fly the course corrections and the aerocapture, and see the dose the model gives them.',
    image: 'og-mission.jpg',
    imageAlt: 'Fly to Mars: a transfer orbit from Earth to Mars around the Sun, and the game title',
    data: { 'mission-data': 'data/mission.json' },
  }),
);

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
  `${read('site/styles/tokens.css')}\n${read('site/styles/wiki.css')}`,
);
const wikiJs = emitHashed('wiki', 'js', read('site/scripts/wiki.js'));
const wiki = buildWiki({ root: ROOT, site, cssHref: wikiCss, jsHref: wikiJs, sharedHead, emit, analytics });

for (const name of fs.readdirSync(path.join(ROOT, 'site/static')))
  fs.copyFileSync(path.join(ROOT, 'site/static', name), path.join(OUT, name));
emit(
  'version.json',
  `${JSON.stringify({ name: site.name, version: site.version, revision: site.revision }, null, 2)}\n`,
);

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
  for (const p of a.parts)
    if (p.bytes > p.warn)
      console.warn(
        `build: warning: ${a.id} carries ${kb(p.bytes)} of ${p.dir}, over the ${kb(p.warn)} budget`,
      );
}
const spark = await measure(SPARK.entry);
const kb1 = (n) => `${(n / 1024).toFixed(1)} kB`;
console.log(
  `  spark     entry ${kb1(spark.bytes)}, ${kb1(spark.gzip)} gzip (budget ${kb1(SPARK.warnGzip)} gzip)`,
);
if (spark.gzip > SPARK.warnGzip)
  console.warn(
    `build: warning: ${SPARK.entry} is ${kb1(spark.gzip)} gzip, over its ${kb1(SPARK.warnGzip)} budget`,
  );
console.log(`  wiki      ${wiki.pages} pages, ${wiki.citations} citations resolved`);
console.log(
  `  analytics ${analytics ? `${analytics.provider} at ${analytics.origin}, reporting from ${analytics.domains.join(', ')}` : 'none'}`,
);
