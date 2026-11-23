import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { FEEDS } from '../feeds.mjs';
import { checkRows } from '../store.mjs';
import { HERE as LIBRARY, loadLibrary, readManifest, daysBetween } from '../library/run.mjs';

// The GOES-R seed (engine/scripts/build_library_seed.py, regenerated, never edited by hand).
const SEED = path.join(LIBRARY, 'seed');
const man = readManifest(SEED);

test('the seed manifest lists every file with its hash, and each holds valid rows of its day', () => {
  assert.equal(man.v, 1);
  assert.equal(man.generator, 'engine/scripts/build_library_seed.py');
  const on = new Set();
  for (const f of man.files) {
    const gz = fs.readFileSync(path.join(SEED, f.path));
    assert.equal(crypto.createHash('sha256').update(gz).digest('hex'), f.sha256, f.path);
    assert.equal(gz.length, f.bytes, f.path);
    const rows = gunzipSync(gz)
      .toString('utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    checkRows(
      FEEDS.find((x) => x.id === f.feed),
      rows,
    );
    assert.equal(rows.length, f.rows, f.path);
    assert.ok(
      rows.every((r) => r[0].startsWith(f.day)),
      f.path,
    );
    assert.ok(f.upstream.every((u) => /^[0-9a-f]{64}$/.test(u.sha256)));
    on.add(f.path);
  }
  // No file on disk the manifest does not name.
  const disk = fs
    .readdirSync(SEED, { recursive: true })
    .filter((p) => p.endsWith('.ndjson.gz'))
    .map((p) => p.split(path.sep).join('/'));
  assert.deepEqual(disk.sort(), [...on].sort());
});

test('the seed covers each seeded storm window for every feed it names, with provenance', () => {
  const { storms, requests } = loadLibrary();
  const seeded = requests.filter((r) => r.sources.some((s) => s.importer === 'seed'));
  assert.ok(seeded.length);
  for (const r of seeded) {
    const st = storms.find((s) => s.id === r.storm);
    const feeds = r.sources.find((s) => s.importer === 'seed').feeds;
    for (const feed of feeds) {
      const days = man.files.filter((f) => f.storm === st.id && f.feed === feed).map((f) => f.day);
      assert.deepEqual(days.sort(), daysBetween(st.from, st.to), `${st.id} ${feed}`);
      assert.ok(man.provenance[feed].source && man.provenance[feed].license, feed);
    }
    assert.equal(man.storms[st.id].satellite, 'GOES-16');
  }
  // Small enough to keep in the repository: under 0.5 MB for the storm.
  assert.ok(man.files.reduce((a, f) => a + f.bytes, 0) < 0.5e6);
});
