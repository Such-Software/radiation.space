/**
 * Reading a summary.json entry as the present: shared by the 3D view's live poll (apps/viz3d/src/
 * live.js), the series client's tests and Fly to Mars's live chip. Pure.
 */

/** A feed's entry if it still describes the present at `now`, else null. */
export function fresh(summary, id, now = Date.now()) {
  const f = summary && summary.feeds[id];
  if (!f || !f.newest) return null;
  if (f.valid_until && now > Date.parse(f.valid_until)) return null;
  return f;
}

/** "3 min ago", "2 h ago". */
export function ago(iso, now = Date.now()) {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60e3));
  return m < 90 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}
