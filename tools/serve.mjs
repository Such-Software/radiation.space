#!/usr/bin/env node
/**
 * Serve the built site on this machine only, for development.
 *
 *   node tools/serve.mjs [DIR] [--port N] [--live LIVEDIR]
 *
 * DIR defaults to SITE_OUT or dist, the port to 8080. LIVEDIR (or LIVE_DIR) is served at /live/,
 * as production serves the ingest job's directory there: fill it with
 * `node services/ingest/run.mjs --out LIVEDIR`.
 *
 * Binds to 127.0.0.1, so nothing is exposed to the network.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './lib/files.mjs';

const args = process.argv.slice(2);
const portAt = args.indexOf('--port');
const port = portAt >= 0 ? +args[portAt + 1] : +(process.env.PORT || 8080);
const liveAt = args.indexOf('--live');
const liveArg = liveAt >= 0 ? args[liveAt + 1] : process.env.LIVE_DIR;
const live = liveArg ? path.resolve(liveArg) : null;
// A flag's value is not the directory; a missing flag (-1) must not rule out the first argument.
const valueOf = (at) => (at >= 0 ? at + 1 : -1);
const dirArg = args.find((a, i) => !a.startsWith('--') && i !== valueOf(portAt) && i !== valueOf(liveAt));
const root = path.resolve(dirArg || process.env.SITE_OUT || path.join(repoRoot(import.meta.url), 'dist'));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.ndjson': 'application/x-ndjson',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error(`serve: no built site at ${root}; run \`npm run build\` first`);
  process.exit(1);
}

http
  .createServer((req, res) => {
    let rel = path
      .normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname))
      .replace(/^([/\\])+/, '');
    let base = root;
    if (live && rel.startsWith('live/')) {
      base = live;
      rel = rel.slice(5);
    }
    let file = path.join(base, rel);
    if (file !== base && !file.startsWith(base + path.sep)) {
      res.writeHead(403).end('forbidden');
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, '127.0.0.1', () =>
    console.log(`radiation.space at http://127.0.0.1:${port}/  (Ctrl-C to stop)`),
  );
