// Partition the catalog by stride so each worker gets light and heavy nuclei.
import assert from 'node:assert/strict';
import { workerData, parentPort } from 'node:worker_threads';
import { isotopes } from '../src/guide/nuclides.js';
import { nucleusModel, packing } from '../src/guide/nucleus.js';

const { offset, stride } = workerData;
let index = 0,
  count = 0;
for (const row of isotopes.values()) {
  if (index++ % stride !== offset) continue;
  const sites = packing(row);
  const fit = nucleusModel(row);
  assert.equal(sites.length, row.a, row.id);
  assert.equal(sites.filter((p) => p.kind === 'proton').length, row.z, row.id);
  assert.ok(
    sites.every((p) => Number.isFinite(p.x + p.y + p.z)),
    row.id,
  );
  assert.ok(Number.isFinite(fit.energy) && fit.energy <= fit.start, row.id);
  assert.ok(fit.residual < 0.004, row.id + ' RMS force ' + fit.residual + ' MeV/fm');
  assert.equal(fit.bounded, false, row.id + ' reached the compactness bound');
  count++;
}
parentPort.postMessage(count);
