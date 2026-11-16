#!/usr/bin/env node
/**
 * Build the static site: the 3D explorer at the root, the spectrum explorer under explorer/, the
 * wiki under wiki/, and one-file offline copies of both apps under download/.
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
import { buildWiki } from './lib/wiki.mjs';
import { repoRoot } from './lib/files.mjs';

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
  tagline: 'The space radiation environment, from the heliosphere down to low Earth orbit',
  description:
    'Explore the particles and photons of space, from the heliosphere down to low Earth orbit: sourced models, ' +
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

async function bundle(entry) {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, entry)],
    bundle: true,
    format: 'iife',
    minify: !dev,
    sourcemap: dev ? 'inline' : false,
    target: ['es2020'],
    legalComments: 'eof',
    write: false,
    logLevel: 'warning',
    define: { __VERSION__: JSON.stringify(site.version), __REVISION__: JSON.stringify(site.revision) },
  });
  return result.outputFiles[0].text;
}

/**
 * Head elements shared by every hosted page. `root` is the relative path from the page to the
 * site root ('' or '../'). The content security policy allows this origin only.
 */
function sharedHead(root, { title, description }) {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return [
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    `<meta name="description" content="${description}">`,
    '<meta name="theme-color" content="#05070b">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    '<meta property="og:type" content="website">',
    `<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">`,
    `<link rel="manifest" href="${root}manifest.webmanifest">`,
  ].join('\n');
}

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

async function buildApp({ id, dir, outDir, title, description }) {
  const root = outDir ? '../' : '';
  const tokens = read('site/styles/tokens.css');
  const css = `${tokens}\n${read(`${dir}/styles.css`)}`;
  const js = await bundle(`${dir}/src/main.js`);
  const template = read(`${dir}/index.html`);
  const values = { root, version: site.version, revision: site.revision, title };
  const page = fill(template.replace(/<!--\/?online-->\n?/g, ''), {
    ...values,
    head: sharedHead(root, { title, description }),
    css: root + emitHashed(id, 'css', css),
    js: root + emitHashed(id, 'js', js),
  });
  const bytes = emit(path.join(outDir, 'index.html'), page);
  const { root: _unused, ...offlineValues } = values;
  const offline = fill(singleFile(template, css.replace(/@font-face[^}]*\}\n?/g, ''), js), offlineValues);
  const offlineBytes = emit(`download/radiation-space-${id}.html`, offline);
  return { id, bytes, js: Buffer.byteLength(js), offlineBytes };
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
const wiki = buildWiki({ root: ROOT, site, cssHref: wikiCss, sharedHead, emit });

for (const name of fs.readdirSync(path.join(ROOT, 'site/static')))
  fs.copyFileSync(path.join(ROOT, 'site/static', name), path.join(OUT, name));
emit(
  'version.json',
  `${JSON.stringify({ name: site.name, version: site.version, revision: site.revision }, null, 2)}\n`,
);

const kb = (n) => `${(n / 1024).toFixed(0)} kB`;
console.log(`site ${site.version} (${site.revision}) -> ${OUT}`);
for (const a of apps)
  console.log(
    `  ${a.id.padEnd(9)} script ${kb(a.js).padStart(8)}   one-file copy ${kb(a.offlineBytes).padStart(8)}`,
  );
console.log(`  wiki      ${wiki.pages} pages, ${wiki.citations} citations resolved`);
