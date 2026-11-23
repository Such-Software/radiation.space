#!/usr/bin/env node
/**
 * Import the storm library into a live directory now, without the five-minute job's time budget:
 * for development, for checking a new importer or storm, and for a local preview.
 *
 *   node services/ingest/backfill.mjs --out DIR [--storm ID] [--fixtures DIR] [--derive]
 *
 * --out       the live directory
 * --storm     one storm of services/ingest/library/storms.json (default: every requested storm)
 * --fixtures  read upstream files from DIR by their upstream names instead of the network
 * --derive    then build the dose-now history of the storms (history.mjs), without a budget: about
 *             25 minutes for the four storms of the first release
 *
 * Runs the same code as the job's library step (library/run.mjs), then the archive index, the
 * storm episodes and archive/events.json, and prints the checks of library/verify.mjs: each proton
 * peak the curated entry quotes from SWPC's event list, and the Kp maximum, against what was
 * imported. Exits nonzero when a job failed or a check did not pass. It is not run on the server:
 * there the job fills the library by itself.
 */
import { runLibrary, loadLibrary, fixtureFetcher } from './library/run.mjs';
import { verifyStorm } from './library/verify.mjs';
import { updateIndex } from './index.mjs';
import { updateStorms } from './storms.mjs';
import { updateEvents } from './events.mjs';
import { updateHistory } from './history.mjs';

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    if (a === '--derive') o.derive = true;
    else o[a.slice(2)] = argv[++i];
  }
  return o;
}

export async function backfill({
  out,
  storm = null,
  fixtures = null,
  derive = false,
  now = Date.now(),
  log = console.log,
}) {
  if (!out) throw new Error('--out is required');
  const library = loadLibrary();
  if (storm && !library.storms.some((s) => s.id === storm))
    throw new Error(`no storm ${storm} in storms.json`);
  const touched = {};
  const t0 = Date.now();
  const r = await runLibrary(
    { out, now, touched, log },
    { budgetMs: Infinity, only: storm, library, ...(fixtures ? { getText: fixtureFetcher(fixtures) } : {}) },
  );
  updateIndex({ out, now, touched });
  updateStorms({ out, now });
  let events = updateEvents({ out, now, library });
  if (derive) {
    const h = await updateHistory({ out, now, log }, { budgetMs: Infinity, library, only: storm });
    log(`history: ${h.built.length} days built (${Math.round(h.ms / 1e3)} s), rev ${h.rev}`);
    updateIndex({ out, now });
    events = updateEvents({ out, now, library });
  }
  log(`backfill: ${r.done.length} jobs done, ${r.failed.length} failed (${Date.now() - t0} ms)`);
  let bad = r.failed.length;
  for (const s of events.storms) {
    if (storm && s.id !== storm) continue;
    log(
      `${s.id} ${s.title}: ${s.status}; ${Object.entries(s.feeds)
        .map(([f, c]) => `${f} ${c.days}/${c.of}`)
        .join(', ')}`,
    );
    const st = library.storms.find((x) => x.id === s.id);
    for (const c of verifyStorm(out, st)) {
      log(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.what}: expected ${c.expected}, found ${c.found}`);
      if (!c.ok) bad++;
    }
  }
  return { ...r, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o = args(process.argv.slice(2));
  backfill({ out: o.out, storm: o.storm || null, fixtures: o.fixtures || null, derive: !!o.derive }).then(
    (r) => process.exit(r.bad ? 1 : 0),
    (e) => {
      console.error(`backfill: ${e.message}`);
      process.exit(1);
    },
  );
}
