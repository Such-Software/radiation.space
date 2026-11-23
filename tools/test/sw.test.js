/**
 * The generated service worker (tools/lib/sw.mjs), run in a sandbox with fake caches and fetch:
 * it never answers for live/ or download/, serves hashed assets from its cache, opens a page with
 * a query offline from the copy kept without it, and keeps the series client's own cache.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { serviceWorker, precacheList, cacheName, SKIP } from '../lib/sw.mjs';

const ORIGIN = 'https://radiation.space';
const BUILD = [
  'index.html',
  'assets/3d-0123456789.css',
  'assets/3d-now-abcdef0123.js',
  'assets/3d-9876543210.js',
  'assets/explorer-1111111111.js',
  'assets/fonts/ibm-plex-sans-latin-400-normal.woff2',
  'download/radiation-space-3d.html',
  'favicon.svg',
  'manifest.webmanifest',
  'og.jpg',
  'sw.js',
  'wiki/index.html',
];

/** A Cache Storage with string keys, enough for the worker. */
function fakeCaches() {
  const stores = new Map();
  const keyOf = (r) => (typeof r === 'string' ? r : r.url);
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      async addAll(list) {
        for (const p of list) m.set(new URL(p, ORIGIN + '/').href, { ok: true, body: `precached ${p}` });
      },
      async put(r, res) {
        m.set(keyOf(r), res);
      },
      async match(r, { ignoreSearch = false } = {}) {
        const k = keyOf(r);
        if (m.has(k)) return m.get(k);
        if (ignoreSearch) {
          const bare = k.split('?')[0];
          for (const [key, v] of m) if (key.split('?')[0] === bare) return v;
        }
        return undefined;
      },
    };
  };
  return {
    stores,
    open,
    keys: async () => [...stores.keys()],
    delete: async (n) => stores.delete(n),
  };
}

/** Load the worker: returns its listeners, the fake caches and the fetch log. */
function load(src, { online = true } = {}) {
  const listeners = {};
  const caches = fakeCaches();
  const fetched = [];
  const self = {
    location: { origin: ORIGIN },
    registration: { scope: ORIGIN + '/' },
    addEventListener: (type, fn) => (listeners[type] = fn),
  };
  const fetch = async (req) => {
    const url = typeof req === 'string' ? req : req.url;
    fetched.push(url);
    if (!online) throw new TypeError('offline');
    return {
      ok: true,
      type: 'basic',
      body: `net ${url}`,
      clone() {
        return { ...this };
      },
    };
  };
  // the pages' three-second timeout never holds the test process open
  const later = (fn, ms) => setTimeout(fn, ms).unref();
  vm.runInNewContext(src, { self, caches, fetch, URL, setTimeout: later, Promise, console });
  return { listeners, caches, fetched };
}

/** Dispatch a fetch event; resolves to the response, or null when the worker did not answer. */
async function dispatch(w, url, { mode = 'no-cors', method = 'GET' } = {}) {
  let answer = null;
  w.listeners.fetch({
    request: { url: new URL(url, ORIGIN + '/').href, method, mode },
    respondWith: (p) => (answer = p),
  });
  return answer ? await answer : null;
}

test('the precache list is the 3D page, its own assets and fonts, the icon and the manifest', () => {
  assert.deepEqual(precacheList(BUILD), [
    './',
    'assets/3d-0123456789.css',
    'assets/3d-9876543210.js',
    'assets/3d-now-abcdef0123.js',
    'assets/fonts/ibm-plex-sans-latin-400-normal.woff2',
    'favicon.svg',
    'manifest.webmanifest',
  ]);
  const src = serviceWorker(precacheList(BUILD));
  assert.ok(src.includes(JSON.stringify(cacheName(precacheList(BUILD)))));
  assert.notEqual(cacheName(['a']), cacheName(['b']), 'a new build gets a new cache');
});

test('live/ and download/ are never answered by the worker', async () => {
  assert.deepEqual([...SKIP], ['live/', 'download/']);
  const w = load(serviceWorker(precacheList(BUILD)));
  for (const u of [
    'live/latest/summary.json',
    'live/archive/index.json',
    'live/archive/protons/2026/2026-11-22.ndjson',
    'download/radiation-space-3d.html',
  ]) {
    assert.equal(await dispatch(w, u, { mode: u.endsWith('.html') ? 'navigate' : 'cors' }), null, u);
  }
  assert.equal(w.fetched.length, 0, 'and fetches nothing for them');
  assert.equal(await dispatch(w, 'https://example.org/x.js'), null, 'other origins pass');
  assert.equal(await dispatch(w, 'assets/3d-9876543210.js', { method: 'POST' }), null, 'only GET');
});

test('assets come from the cache first; pages from the network, else offline without their query', async () => {
  const w = load(serviceWorker(precacheList(BUILD)));
  await new Promise((resolve) => w.listeners.install({ waitUntil: (p) => p.then(resolve) }));
  const a = await dispatch(w, 'assets/3d-9876543210.js');
  assert.equal(a.body, 'precached assets/3d-9876543210.js');
  assert.equal(w.fetched.length, 0);
  const b = await dispatch(w, 'assets/explorer-1111111111.js');
  assert.match(b.body, /^net /, 'cached on first visit, not precached');
  assert.equal((await dispatch(w, 'assets/explorer-1111111111.js')).body, b.body);
  assert.equal(w.fetched.length, 1);

  const page = await dispatch(w, '?v=2&f=iss', { mode: 'navigate' });
  assert.match(page.body, /^net /, 'online: the network');
  // offline: the copy of the page, whatever its query
  const off = load(serviceWorker(precacheList(BUILD)), { online: false });
  off.caches.stores.set(cacheName(precacheList(BUILD)), w.caches.stores.get(cacheName(precacheList(BUILD))));
  const p2 = await dispatch(off, '?v=2&t=20261120T0310Z&u=time', { mode: 'navigate' });
  assert.ok(p2, 'a shared link opens offline');
  assert.equal(p2.body, page.body);
});

test('activation drops older site caches and keeps the series client cache', async () => {
  const w = load(serviceWorker(precacheList(BUILD)));
  await w.caches.open('rs-site-old');
  await w.caches.open('rs-archive-v1');
  await w.caches.open(cacheName(precacheList(BUILD)));
  await new Promise((resolve) => w.listeners.activate({ waitUntil: (p) => p.then(resolve) }));
  assert.deepEqual((await w.caches.keys()).sort(), ['rs-archive-v1', cacheName(precacheList(BUILD))].sort());
});
