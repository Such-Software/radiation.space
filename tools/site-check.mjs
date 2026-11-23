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
 *   - The one-file offline copies never carry analytics.
 *   - Every local link and resource in a page exists in the output.
 *   - The service worker sw.js exists, leaves live/ to the network (no handler answers for it),
 *     names no other origin, and precaches only files of this build.
 */
import fs from 'node:fs';
import path from 'node:path';
import { walk, repoRoot } from './lib/files.mjs';
import { loadAnalytics, contentSecurityPolicy } from './lib/site.mjs';

const ROOT = repoRoot(import.meta.url);
const OUT = path.resolve(process.argv[2] || process.env.SITE_OUT || path.join(ROOT, 'dist'));
if (!fs.existsSync(path.join(OUT, 'index.html'))) {
  console.error(`site-check: no built site at ${OUT}; run \`npm run build\` first`);
  process.exit(1);
}

const analytics = loadAnalytics(ROOT);
const policy = contentSecurityPolicy(analytics);
const errors = [];
const files = walk(OUT, '.', () => true).map((f) => f.replace(/^\.\//, ''));
const RESOURCE =
  /<(script|link|img|iframe|source|video|audio|embed|object)\b[^>]*?\b(src|href|data)=["']([^"']+)["'][^>]*>/gi;

for (const rel of files.filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(OUT, rel), 'utf8');
  const offline = rel.startsWith('download/');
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
    // The one cross-origin resource a page may load is this deployment's configured analytics script.
    if (analytics && name === 'script' && url === analytics.script_url) {
      if (offline) errors.push(`${rel}: a one-file copy must not carry analytics`);
    } else if (/^(https?:)?\/\//.test(url)) errors.push(`${rel}: <${name}> loads ${url} from another origin`);
    else if (!/^(data:|blob:|#)/.test(url) && !(name === 'link' && /rel=["']canonical/.test(tag)))
      local(rel, url);
  }
  for (const m of markup.matchAll(/<a\b[^>]*?\bhref=["']([^"']+)["']/gi)) {
    const url = m[1];
    if (!/^(https?:|mailto:|#|data:)/.test(url)) local(rel, url);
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

function local(from, url) {
  const clean = url.split('#')[0].split('?')[0];
  if (!clean) return;
  let target = path.normalize(path.join(path.dirname(from), clean));
  if (
    clean.endsWith('/') ||
    (fs.existsSync(path.join(OUT, target)) && fs.statSync(path.join(OUT, target)).isDirectory())
  )
    target = path.join(target, 'index.html');
  if (!fs.existsSync(path.join(OUT, target)))
    errors.push(`${from}: "${url}" points at ${target}, which is not in the built site`);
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
  `site-check: ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB, ${crossOrigin}, all local links resolve`,
);
