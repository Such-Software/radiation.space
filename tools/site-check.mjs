#!/usr/bin/env node
/**
 * Checks on the built site.
 *
 *   node tools/site-check.mjs [DIR]     DIR defaults to SITE_OUT or dist
 *
 *   - No page loads a script, stylesheet, image, font or frame from another origin. Ordinary
 *     links to papers and standards are fine; resources are not. The one exception is the
 *     analytics script, and only when site/analytics.json configures it.
 *   - Every hosted page declares exactly the content security policy that enforces the same thing.
 *   - The one-file offline copies never carry analytics or depend on sibling files.
 *   - Every local link and resource in a page exists in the output.
 *   - An app that can start the model engine ships it: its hosted page names the engine script
 *     in a meta element that points at a file in the output, and its one-file copy carries
 *     exactly one inert engine block (apps/shared/engine).
 *   - The service worker sw.js exists, leaves live/ to the network (no handler answers for it),
 *     names no other origin, and precaches only files of this build.
 */
import fs from 'node:fs';
import path from 'node:path';
import { walk, repoRoot } from './lib/files.mjs';
import { loadAnalytics, loadSignup, contentSecurityPolicy } from './lib/site.mjs';

const ROOT = repoRoot(import.meta.url);
const OUT = path.resolve(process.argv[2] || process.env.SITE_OUT || path.join(ROOT, 'dist'));
if (!fs.existsSync(path.join(OUT, 'index.html'))) {
  console.error(`site-check: no built site at ${OUT}; run \`npm run build\` first`);
  process.exit(1);
}

const analytics = loadAnalytics(ROOT);
const signup = loadSignup(ROOT);
const policy = contentSecurityPolicy(analytics, signup);
const errors = [];
const anchors = new Map();
const fragments = [];
const files = walk(OUT, '.', () => true).map((f) => f.replace(/^\.\//, ''));
const RESOURCE =
  /<(script|link|img|iframe|source|video|audio|embed|object)\b[^>]*?\b(src|href|data)=["']([^"']+)["'][^>]*>/gi;

// The engine client names these two; the engine script defines RSEngine (apps/shared/engine).
const ENGINE_META = 'radiation-space-engine';
const ENGINE_BLOCK = /<script type="text\/plain" id="rs-engine">([\s\S]*?)<\/script>/g;
const isEngine = (js) => js.includes('RSEngine') && js.includes('WorkerGlobalScope');
let engines = 0;

function checkEngine(rel, html, offline) {
  // The page's own scripts: inline in a one-file copy, by src on a hosted page.
  const own = offline
    ? [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    : [...html.matchAll(/<script src="([^"]+)"><\/script>/g)]
        .map((m) => path.join(path.dirname(rel), m[1]))
        .filter((f) => fs.existsSync(path.join(OUT, f)))
        .map((f) => fs.readFileSync(path.join(OUT, f), 'utf8'));
  const startsEngine = own.some((js) => js.includes(ENGINE_META));
  if (offline) {
    const blocks = [...html.matchAll(ENGINE_BLOCK)];
    if (blocks.length > 1) errors.push(`${rel}: ${blocks.length} engine blocks, at most one is allowed`);
    if (startsEngine && blocks.length !== 1)
      errors.push(`${rel}: the app starts the engine but carries none`);
    if (blocks.length && !startsEngine) errors.push(`${rel}: carries an engine its app never starts`);
    for (const [, text] of blocks)
      if (!isEngine(text)) errors.push(`${rel}: the engine block is not the engine`);
    engines += blocks.length;
    return;
  }
  const meta = html.match(new RegExp(`<meta name="${ENGINE_META}" content="([^"]+)">`));
  if (startsEngine && !meta) errors.push(`${rel}: the app starts the engine but names none`);
  if (!meta) return;
  const file = path.normalize(path.join(path.dirname(rel), meta[1]));
  if (!fs.existsSync(path.join(OUT, file)))
    errors.push(`${rel}: the engine "${meta[1]}" points at ${file}, which is not in the built site`);
  else if (!isEngine(fs.readFileSync(path.join(OUT, file), 'utf8')))
    errors.push(`${rel}: "${meta[1]}" is not the engine script`);
  else engines++;
}

for (const rel of files.filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(OUT, rel), 'utf8');
  const offline = rel.startsWith('download/');
  checkEngine(rel, html, offline);
  if (!offline && !html.includes(`<meta http-equiv="Content-Security-Policy" content="${policy}"`))
    errors.push(`${rel}: does not declare the expected content security policy`);
  if (offline && analytics && html.includes(analytics.script_url))
    errors.push(`${rel}: a one-file copy must not carry analytics`);
  // Inline scripts and styles hold bundled library code; only markup is scanned for resources.
  const markup = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (s) => s.match(/^<script\b[^>]*>/i)[0])
    .replace(/<style>[\s\S]*?<\/style>/gi, '');
  for (const m of markup.matchAll(RESOURCE)) {
    const [tag, name, , url] = m;
    // A canonical link names the page's own public address; it loads nothing.
    if (name === 'link' && /rel=["']canonical/.test(tag)) continue;
    // The one cross-origin resource a page may load is this deployment's configured analytics script.
    if (analytics && name === 'script' && url === analytics.script_url) {
      if (offline) errors.push(`${rel}: a one-file copy must not carry analytics`);
    } else if (/^(https?:)?\/\//.test(url)) errors.push(`${rel}: <${name}> loads ${url} from another origin`);
    else if (!/^(data:|blob:|#)/.test(url)) {
      if (offline) errors.push(`${rel}: a one-file copy must inline <${name}> resource ${url}`);
      else local(rel, url);
    }
  }
  anchors.set(rel, new Set(Array.from(markup.matchAll(/\sid=["']([^"']+)["']/gi), (m) => m[1])));
  for (const m of markup.matchAll(/<a\b[^>]*?\bhref=["']([^"']+)["']/gi)) {
    const url = m[1];
    if (/^(https?:|mailto:|data:)/.test(url)) continue;
    const target = local(rel, url);
    const hash = url.indexOf('#');
    if (hash >= 0 && hash < url.length - 1 && target.endsWith('.html'))
      fragments.push({ rel, target, url, id: url.slice(hash + 1) });
  }
}
// Resolve section links after indexing the destination pages, including same-page jumps.
for (const { rel, target, url, id } of fragments) {
  try {
    if (!anchors.get(target)?.has(decodeURIComponent(id)))
      errors.push(`${rel}: "${url}" has no matching section in ${target}`);
  } catch {
    errors.push(`${rel}: malformed fragment in "${url}"`);
  }
}
for (const rel of files.filter((f) => f.endsWith('.css'))) {
  const css = fs.readFileSync(path.join(OUT, rel), 'utf8');
  if (/@import|url\(\s*["']?(https?:)?\/\//i.test(css))
    errors.push(`${rel}: stylesheet loads a resource from another origin`);
  for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g))
    if (!m[1].startsWith('data:')) local(rel, m[1]);
}

// The service worker (tools/lib/sw.mjs): there, served from this origin only, never answering
// for the live data, and precaching only files of this build.
const swFile = path.join(OUT, 'sw.js');
if (!fs.existsSync(swFile)) errors.push('sw.js: the service worker is missing');
else {
  const sw = fs.readFileSync(swFile, 'utf8');
  if (/importScripts|https?:\/\//.test(sw)) errors.push('sw.js: loads or names another origin');
  const skip = sw.match(/^const SKIP = (\[.*\]);$/m);
  if (!skip || !JSON.parse(skip[1]).includes('live/'))
    errors.push('sw.js: does not leave live/ to the network (SKIP)');
  if (sw.split('live/').length - 1 !== 1) errors.push('sw.js: names live/ outside its SKIP list');
  const pre = sw.match(/^const PRECACHE = (\[.*\]);$/m);
  for (const f of pre ? JSON.parse(pre[1]) : []) if (f !== './') local('sw.js', f);
  if (!pre) errors.push('sw.js: no precache list');
}

// The sitemap lists every hosted page once and nothing else, and robots.txt points at it.
const mapFile = path.join(OUT, 'sitemap.xml');
if (!fs.existsSync(mapFile)) errors.push('sitemap.xml: missing');
else {
  const listed = [...fs.readFileSync(mapFile, 'utf8').matchAll(/<loc>https:\/\/[^/]+\/([^<]*)<\/loc>/g)].map(
    (m) => (m[1] === '' || m[1].endsWith('/') ? `${m[1]}index.html` : m[1]),
  );
  const hosted = files.filter((f) => f.endsWith('.html') && !f.startsWith('download/'));
  for (const f of hosted) if (!listed.includes(f)) errors.push(`sitemap.xml: does not list ${f}`);
  for (const f of listed)
    if (!hosted.includes(f)) errors.push(`sitemap.xml: lists ${f}, which is not a hosted page`);
  if (!/^Sitemap: https:\/\/\S+\/sitemap\.xml$/m.test(fs.readFileSync(path.join(OUT, 'robots.txt'), 'utf8')))
    errors.push('robots.txt: does not name the sitemap');
}

function local(from, url) {
  const clean = url.split('#')[0].split('?')[0];
  if (!clean) return from;
  let target = path.normalize(path.join(path.dirname(from), clean));
  if (
    clean.endsWith('/') ||
    (fs.existsSync(path.join(OUT, target)) && fs.statSync(path.join(OUT, target)).isDirectory())
  )
    target = path.join(target, 'index.html');
  if (!fs.existsSync(path.join(OUT, target)))
    errors.push(`${from}: "${url}" points at ${target}, which is not in the built site`);
  return target;
}

if (errors.length) {
  for (const e of errors) console.error(`site-check: ${e}`);
  console.error(`site-check: ${errors.length} problem(s)`);
  process.exit(1);
}
const bytes = files.reduce((n, f) => n + fs.statSync(path.join(OUT, f)).size, 0);
const crossOrigin = analytics
  ? `one cross-origin resource (analytics at ${analytics.origin})`
  : 'no cross-origin resources';
console.log(
  `site-check: ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB, ${crossOrigin}, all local links resolve (including ${fragments.length} section links), ` +
    `${engines} app page${engines === 1 ? '' : 's'} with the engine`,
);
