// Track IDs are sparse and repeat across events. Mesh attributes use array indices.
export function indexEvent({ tracks }) {
  const ids = new Map(tracks.map((t, i) => [t.id, i]));
  const parents = tracks.map((t) => ids.get(t.parent) ?? -1);
  const children = tracks.map(() => []);
  parents.forEach((p, i) => {
    if (p >= 0) children[p].push(i);
  });
  for (const list of children) list.sort((a, b) => tracks[a].points[0][0] - tracks[b].points[0][0]);
  return { ids, parents, children };
}
export function lineage(tree, index) {
  const path = [];
  for (let n = index; n >= 0; n = tree.parents[n]) path.unshift(n);
  const offspring = tree.children[index];
  const roles = new Float32Array(tree.parents.length);
  // A shower can have thousands of descendants. Keep distant generations faint.
  const visit = (i, depth) => {
    roles[i] = depth === 1 ? 0.45 : 0.035;
    for (const j of tree.children[i]) visit(j, depth + 1);
  };
  for (const i of offspring) visit(i, 1);
  const parent = tree.parents[index];
  if (parent >= 0) for (const i of tree.children[parent]) roles[i] = 0.23;
  for (const i of path) roles[i] = 0.76;
  roles[index] = 1;
  return { path, offspring, roles };
}

// Allocate extra screen time around each birth, retaining a monotonic physics clock.
// Prompt decays can occupy less than one render frame even at extreme slow motion.
export function chainClock(event, path) {
  const points = path.map((i) => event.tracks[i].points);
  const stop = points.at(-1).at(-1)[0];
  const ends = [...points.map((p) => p[0][0]), stop].map((t) => t / event.durationNs);
  const spans = ends.slice(1).map((t, i) => 0.62 + 5 * Math.sqrt(Math.max(0, t - ends[i])));
  const duration = spans.reduce((a, b) => a + b, 0);
  return {
    duration,
    at(seconds) {
      let t = Math.max(0, seconds);
      for (let i = 0; i < spans.length; i++) {
        if (t <= spans[i]) {
          const u = t / spans[i];
          return ends[i] + (ends[i + 1] - ends[i]) * u * u * (3 - 2 * u);
        }
        t -= spans[i];
      }
      return ends.at(-1);
    },
  };
}

// Before t=0 the entry is illustrative. Match the slope of the first saved
// step at the join, keeping the leader and the luminous head in lockstep.
export const lead = 0.13;
export function entryHeight(event, u) {
  const [start, next] = event.tracks[0].points;
  const f = Math.min(1, Math.max(0, -u / lead));
  // A reciprocal approach starts beyond even the widest camera view.
  const distance = event.id === 'atmosphere' ? 18000 : 0.52;
  const slope = ((start[2] - next[2]) * lead * event.durationNs) / (next[0] - start[0]);
  return start[2] + f * (slope + (distance * f) / Math.max(0.01, 1 - f));
}

export function samplePath(event, path, u) {
  if (u < 0 && path[0] === 0) return [0, entryHeight(event, u), 0];
  const time = u * event.durationNs;
  let index = path[0];
  for (const next of path) if (event.tracks[next].points[0][0] <= time) index = next;
  const pts = event.tracks[index].points;
  let lo = 0,
    hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (pts[mid][0] <= time) lo = mid;
    else hi = mid;
  }
  const a = pts[lo],
    b = pts[hi];
  const f = Math.max(0, Math.min(1, (time - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * f);
}
