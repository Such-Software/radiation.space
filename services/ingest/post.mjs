/**
 * Steps run by run.mjs after the feeds, in order, before the summary is written. Each is isolated:
 * its own try/catch, its own entry in status.json (steps.<id>), and its own operator alert
 * (radiation-space:live:<id>) while it keeps failing. A failing step never stops the feeds, the
 * other steps or the summary.
 *
 * ctx: { out, now, touched, docs, log }
 *   touched  { [feed]: { 'YYYY-MM-DD': rows appended } } by this run
 *   docs     the feed documents of this run, { [feed]: latest/<feed>.json content or null }
 *
 * A later step that derives products from the feeds (the dose model) is one more entry here.
 */
import { updateIndex } from './index.mjs';
import { updateStorms } from './storms.mjs';

export const POST_STEPS = [
  { id: 'index', title: 'archive index and rollups', run: (ctx) => updateIndex(ctx) },
  { id: 'storms', title: 'storm episodes', run: (ctx) => updateStorms(ctx) },
];

/** Run the steps; st is status.steps, updated in place. Returns { [id]: result | undefined }. */
export async function runPost(ctx, st, steps = POST_STEPS) {
  const results = {};
  for (const step of steps) {
    const s = (st[step.id] ||= {});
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
