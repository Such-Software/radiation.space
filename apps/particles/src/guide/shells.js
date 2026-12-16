import { orbitals, sample as sampleOrbital } from './orbitals.js';

// Use the same occupied orbitals for count markers, density and inspection.
// Shuffle the samples so the animated buildup represents every subshell.
let cache;
export function shells(z, sample) {
  if (cache?.z === z && cache.sample === sample) return cache;
  let seed = 4357 + Math.imul(sample, 374761393);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
  const list = orbitals(z);
  const outer = Math.max(...list.map((o) => o.n));
  const points = [],
    levels = [];
  for (const [orbital, o] of list.entries()) {
    for (let e = 0; e < o.electrons; e++) levels.push({ n: o.n, orbital });
    const count = Math.round((6000 * levels.length) / z) - points.length;
    const group = sampleOrbital(o, count, (o.n + 0.6) / (outer + 0.6), orbital, sample);
    for (let i = 0; i < group.points.length; i += 4) {
      const p = group.points;
      points.push({ x: p[i], y: -p[i + 2], z: p[i + 1], orbital });
    }
  }
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [points[i], points[j]] = [points[j], points[i]];
  }
  // Count markers are offset for legibility, not measured positions.
  const markers = levels.map(({ n, orbital }, i) => {
    const u = 1 - (2 * (i + 0.5)) / z;
    const a = (z <= 12 ? (i * 2 * Math.PI) / z : i * 2.399963) + sample * 1.73 + 0.42;
    const radius = 0.44 + (0.46 * n) / outer;
    const depth = 0.55 * u;
    const d = radius * Math.sqrt(1 - depth * depth);
    return { x: d * Math.cos(a), y: d * Math.sin(a), z: radius * depth, orbital };
  });
  return (cache = { points, markers, sample, z });
}
