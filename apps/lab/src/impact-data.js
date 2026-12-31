import data from '../../../site/static/impact.json';
export const impactRuns = new Map(data.runs.map((run) => [run.key, run]));
export function eventOffset(key, index) {
  const run = impactRuns.get(key);
  return run?.galleryFm[index] ?? run?.replays.find((e) => e.id === index)?.bFm;
}
export const metrics = new Map([
  ['neutrons', 'Free neutrons'],
  ['protons', 'Free protons'],
  ['multiplicity', 'All products'],
  ['largest', 'Largest nucleus'],
  ['fragments', 'Fragments'],
  ['photons', 'Photons'],
]);

export function interval(offset) {
  // The rightmost slider endpoint selects the adjacent interval, never the overflow.
  return Math.min(14, Math.floor(offset * 10));
}

export function nearestExample(run, offset) {
  const index = interval(offset);
  let best = null;
  run.galleryFm.forEach((fm, i) => {
    const b = fm / run.nominalFm;
    if (b < 1.5 && interval(b) === index && (!best || Math.abs(b - offset) < Math.abs(best.b - offset)))
      best = { event: i + 1, b, fm };
  });
  for (const { id, bFm: fm } of run.replays) {
    const b = fm / run.nominalFm;
    if (interval(b) === index && (!best || Math.abs(b - offset) < Math.abs(best.b - offset)))
      best = { event: id + 1, b, fm };
  }
  return best;
}

// Keep the gallery denominator independent of extra examples in sparse columns.
export function examples(run, gallery, offset) {
  return [...gallery.events, ...run.replays]
    .filter((e) => {
      const b = eventOffset(run.key, e.id) / run.nominalFm;
      return b < 1.5 && interval(b) === interval(offset);
    })
    .sort((a, b) => a.id - b.id);
}
