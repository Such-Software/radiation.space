#!/usr/bin/env node
/**
 * Provenance of the precomputed tables.
 *
 * The tables under data/ and engine/spacerad/data/ come from tools that are slow or hard to
 * install (IRBEM, Geant4), so they are checked in. data/MANIFEST.json records, for each one, what
 * it holds, which script produced it, with which tools, and its SHA-256. A table that no longer
 * matches its recorded hash was either regenerated without updating the manifest or edited by
 * hand; both stop the check.
 *
 *   node tools/data-manifest.mjs --check    verify (the default)
 *   node tools/data-manifest.mjs --write    record the current hashes and sizes after a rebuild
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { walk, repoRoot } from './lib/files.mjs';

const ROOT = repoRoot(import.meta.url);
const write = process.argv.includes('--write');
const file = path.join(ROOT, 'data/MANIFEST.json');
const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));

/** Hand-written catalogs, not generated tables: they are reviewed as source. */
const SOURCE = new Set([
  'data/MANIFEST.json',
  'data/references.json',
  'data/provenance.json',
  'data/models.json',
]);
const tables = [...walk(ROOT, 'data'), ...walk(ROOT, 'engine/spacerad/data')].filter((f) => !SOURCE.has(f));

const errors = [];
for (const rel of tables) {
  const entry = manifest.files[rel];
  if (!entry) {
    errors.push(`${rel} is not described in data/MANIFEST.json: add its description, generator and tools`);
    continue;
  }
  const bytes = fs.readFileSync(path.join(ROOT, rel));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (write) Object.assign(entry, { sha256, bytes: bytes.length });
  else if (entry.sha256 !== sha256)
    errors.push(
      `${rel} does not match its recorded hash: regenerate it with ${entry.generator} and run this tool with --write`,
    );
  for (const key of ['description', 'tools'])
    if (!entry[key]) errors.push(`${rel}: MANIFEST entry is missing "${key}"`);
  // A table is either produced by a script in this repository or transcribed from a named source.
  if (!entry.generator && !entry.source)
    errors.push(`${rel}: MANIFEST entry needs a "generator" script or a "source"`);
  if (entry.generator && !fs.existsSync(path.join(ROOT, entry.generator)))
    errors.push(`${rel}: generator ${entry.generator} does not exist`);
}
for (const rel of Object.keys(manifest.files))
  if (!tables.includes(rel)) errors.push(`MANIFEST lists ${rel}, which does not exist`);

if (errors.length) {
  for (const e of errors) console.error(`data-manifest: ${e}`);
  process.exit(1);
}
if (write) fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`data-manifest: ${tables.length} tables ${write ? 'recorded' : 'match their recorded hashes'}`);
