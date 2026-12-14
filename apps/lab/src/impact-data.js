import data from '../../../site/static/impact.json';
export const impactRuns = new Map(data.runs.map((run) => [run.key, run]));
export function eventOffset(key, index) {
  return impactRuns.get(key)?.galleryFm[index];
}
export const metrics = new Map([
  ['neutrons', 'Free neutrons'],
  ['protons', 'Free protons'],
  ['multiplicity', 'All products'],
  ['largest', 'Largest A'],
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
  return best;
}
