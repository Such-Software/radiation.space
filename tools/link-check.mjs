#!/usr/bin/env node
/**
 * Ask every outside address in the built site once and list those that do not answer. It needs the
 * network, so it is run by hand before a release and is not part of `make check`.
 *
 *   node tools/link-check.mjs [--match TEXT]
 *
 * A refusal (401, 403, 405, 429) is a site that answers but not to a script, and is listed apart.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, walk } from './lib/files.mjs';

const OUT = path.join(repoRoot(import.meta.url), process.env.SITE_OUT || 'dist');
const at = process.argv.indexOf('--match');
const only = at > 0 ? process.argv[at + 1] : '';
const where = new Map();
for (const f of walk(OUT, '.', (n) => /\.(html|js)$/.test(n)))
  if (!f.includes('download/'))
    for (const [, url] of fs
      .readFileSync(path.join(OUT, f), 'utf8')
      .matchAll(/(?:href=|["'`])["']?(https:\/\/[^"'`\s<>\\]+)["'`]/g))
      if (url.includes(only) && !/\$\{|radiation\.space|w3\.org|schema\.org/.test(url))
        where.set(url.replaceAll('&amp;', '&'), f);

const urls = [...where.keys()];
const dead = [],
  refused = [];
async function ask(url) {
  try {
    const r = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
      headers: { 'user-agent': 'Mozilla/5.0 (link check)' },
    });
    r.body?.cancel();
    if ([401, 403, 405, 418, 429].includes(r.status)) refused.push([url, r.status]);
    else if (!r.ok) dead.push([url, r.status]);
  } catch (e) {
    dead.push([url, e.name === 'TimeoutError' ? 'no answer' : e.cause?.code || e.message]);
  }
}
await Promise.all(
  Array.from({ length: 24 }, async () => {
    while (urls.length) await ask(urls.pop());
  }),
);
for (const [url, why] of dead) console.log(`dead     ${why}  ${url}  (${where.get(url)})`);
for (const [url, why] of refused) console.log(`refused  ${why}  ${url}`);
console.log(`link-check: ${where.size} addresses, ${dead.length} dead, ${refused.length} refuse a script`);
process.exitCode = dead.length ? 1 : 0;
