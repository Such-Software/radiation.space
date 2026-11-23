import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLRU, createDiskCache } from '../series/cache.js';
import { memoryCaches } from './live-dir.js';

test('the memory cache evicts the least recently used chunk past its budget, never a pinned one', () => {
  const lru = createLRU(250);
  lru.set('today', { bytes: 100 }, { pinned: true });
  lru.set('a', { bytes: 100 });
  lru.get('today');
  lru.set('b', { bytes: 100 });
  assert.equal(lru.has('a'), false, 'a was least recently used');
  assert.equal(lru.has('today'), true);
  assert.equal(lru.has('b'), true);
  lru.set('c', { bytes: 100 });
  assert.equal(lru.has('today'), true, 'pinned survives');
  assert.equal(lru.bytes, 200);
  lru.pin('today', false);
  lru.set('d', { bytes: 100 });
  assert.equal(lru.has('today'), false);
  assert.ok(lru.bytes <= 250);
});

test('Cache Storage answers only for the fingerprint it stored, and is silent without Cache Storage', async () => {
  const caches = memoryCaches();
  const disk = createDiskCache({ caches, base: 'https://radiation.space/' });
  assert.equal(await disk.get('live/archive/wind/2026/2026-11-20.ndjson', 'b10'), null);
  assert.equal(await disk.put('live/archive/wind/2026/2026-11-20.ndjson', 'rows\n', 'b10'), true);
  assert.equal(await disk.get('live/archive/wind/2026/2026-11-20.ndjson', 'b10'), 'rows\n');
  assert.equal(await disk.get('live/archive/wind/2026/2026-11-20.ndjson', 'b11'), null, 'the file changed');
  assert.equal(await disk.put('x', 'y', null), false, 'an open file is never stored');
  assert.ok(caches.stores.has('rs-archive-v1'));

  const none = createDiskCache({ caches: null });
  assert.equal(await none.put('x', 'y', 'b1'), false);
  assert.equal(await none.get('x', 'b1'), null);
  const broken = createDiskCache({ caches: { open: () => Promise.reject(new Error('SecurityError')) } });
  assert.equal(await broken.get('x', 'b1'), null);
});
