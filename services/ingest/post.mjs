/**
 * Steps run by run.mjs after the feeds, in order, before the summary is written. Each is isolated:
 * its own try/catch, its own entry in status.json (steps.<id>), and its own operator alert
 * (radiation-space:live:<id>) while it keeps failing. A failing step never stops the feeds, the
 * other steps or the summary.
 *
 * ctx: { out, now, touched, docs, revision, fixtures, log, deadline }
 *   touched   { [feed]: { 'YYYY-MM-DD': rows appended } } by this run
 *   docs      the feed documents of this run, { [feed]: latest/<feed>.json content or null }
 *   revision  the deployed code's revision (derive.mjs revision())
 *   fixtures  run.mjs --fixtures: the run is offline; the library reads <fixtures>/library/ or
 *             does nothing
 *   deadline  when the run must be done (ms since epoch; run.mjs RUN_MS). A step with `needsMs` is
 *             skipped, and recorded as skipped, when less than that is left; a step with its own
 *             budget gets at most what is left less the needsMs of the steps after it.
 *
 * A step with `enabled: false` is skipped: no status entry, no alert, no summary entry. A step's
 * optional summary(ctx) returns members for summary.json, read after all steps ran, also when the
 * step failed this run (its previous result may still be valid).
 *
 * The library step (library/run.mjs) imports a little of the historical storm library each run,
 * within its own time budget, and reports the days it wrote in ctx.touched like a feed does. The
 * events step (events.mjs) then writes archive/events.json, the curated storms with what the
 * archive holds for each.
 *
 * The dose step (derive.mjs with physics.mjs) runs every run. Architecture 7.1 set what a "now"
 * number needs before it ships, and each is met: phi is the newest published monthly value with
 * its month and age, the belt epoch is stated as assumed with its reason, and a solar particle
 * event in progress enters as a spectrum fitted to GOES, or a flag says why it does not.
 *
 * The history step (history.mjs) then runs the same model over the past: the library storms once
 * imported, days the job missed, and everything again after a deploy changes the model revision,
 * a little each run.
 */
import { updateIndex } from './index.mjs';
import { updateStorms } from './storms.mjs';
import { updateEvents } from './events.mjs';
import { updateDerived, derivedEntry } from './derive.mjs';
import { updateHistory, BUDGET_MS as HISTORY_MS } from './history.mjs';
import { runLibrary, BUDGET_MS as LIBRARY_MS } from './library/run.mjs';

/** Time the history step needs to be worth starting; the library leaves it this much. */
const HISTORY_NEEDS_MS = 60e3;

/** A step's own budget, cut to what the run has left (ctx.deadline) less `reserve`. */
export function budgetFor(ctx, ms, reserve = 0) {
  if (!ctx.deadline) return ms;
  return Math.max(0, Math.min(ms, ctx.deadline - Date.now() - reserve));
}

export const POST_STEPS = [
  // First, so the days it imports are indexed, rolled up and searched for storms in the same run.
  // Its own time budget (30 s) bounds what it adds to a run.
  {
    id: 'library',
    title: 'storm library import',
    needsMs: 60e3,
    run: (ctx) => runLibrary(ctx, { budgetMs: budgetFor(ctx, LIBRARY_MS, HISTORY_NEEDS_MS) }),
  },
  { id: 'index', title: 'archive index and rollups', run: (ctx) => updateIndex(ctx) },
  { id: 'storms', title: 'storm episodes', run: (ctx) => updateStorms(ctx) },
  { id: 'events', title: 'storm library list', run: (ctx) => updateEvents(ctx) },
  {
    id: 'derive',
    title: 'dose now',
    run: (ctx) => updateDerived(ctx),
    summary: (ctx) => {
      const derived = derivedEntry(ctx.out, ctx.now);
      return derived ? { derived } : {};
    },
  },
  // Last: the model over the past the archive holds, within its own time budget (30 s).
  {
    id: 'history',
    title: 'dose-now history',
    needsMs: HISTORY_NEEDS_MS,
    run: (ctx) => updateHistory(ctx, { budgetMs: budgetFor(ctx, HISTORY_MS) }),
  },
];

/** The steps that run. */
export const activeSteps = (steps = POST_STEPS) => steps.filter((s) => s.enabled !== false);

/** Run the steps; st is status.steps, updated in place. Returns { [id]: result | undefined }. */
export async function runPost(ctx, st, steps = POST_STEPS) {
  const results = {};
  for (const step of activeSteps(steps)) {
    const s = (st[step.id] ||= {});
    if (step.needsMs && ctx.deadline && ctx.deadline - Date.now() < step.needsMs) {
      // Out of time this run: not a failure, and the step's last result and alert state stand.
      s.skipped = new Date(ctx.now).toISOString();
      (ctx.log || console.error)(`${step.id}: skipped, too little time left in the run`);
      continue;
    }
    delete s.skipped;
    s.attempted = new Date(ctx.now).toISOString();
    const t0 = Date.now();
    try {
      results[step.id] = await step.run(ctx);
      Object.assign(s, { ok: s.attempted, error: null });
    } catch (e) {
      s.error = String((e && e.message) || e).slice(0, 300);
      (ctx.log || console.error)(`${step.id}: ${s.error}`);
    }
    s.ms = Date.now() - t0;
  }
  return results;
}

/** Fire when a step fails (again each hour while it keeps failing); resolve once it succeeds. */
export function stepAlertAction(st, now, realertMs) {
  if (st.error && (!st.alerting || now - Date.parse(st.alerting) >= realertMs)) return 'fire';
  if (!st.error && st.alerting) return 'resolve';
  return null;
}
