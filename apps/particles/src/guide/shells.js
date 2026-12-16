import { orbitals, orbitalScale, sample as sampleOrbital } from './orbitals.js';
import { sampleCount } from './timeline.js';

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
    const count = Math.round((sampleCount * levels.length) / z) - points.length;
    const group = sampleOrbital(o, count, orbitalScale(o, outer), orbital, sample);
    for (let i = 0; i < group.points.length; i += 4) {
      const p = group.points;
      points.push({ x: p[i], y: -p[i + 2], z: p[i + 1], orbital });
    }
  }
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [points[i], points[j]] = [points[j], points[i]];
  }
  // Distribute count markers by projected area in principal shell order.
  // These offsets are for counting, independent of the density samples.
  levels.sort((a, b) => a.n - b.n);
  const markers = levels.map(({ orbital }, i) => {
    const a = (z <= 6 ? (i * 2 * Math.PI) / z : i * 2.399963) + sample * 1.73 + 0.42;
    const inner = 0.34 * overviewScale(z) + 0.14;
    const d = z <= 2 ? 0.77 : Math.sqrt(inner ** 2 + (0.9 ** 2 - inner ** 2) * ((i + 0.5) / z));
    return { x: d * Math.cos(a), y: d * Math.sin(a), z: 0.34 * Math.cos(i * 1.68 + sample), orbital };
  });
  return (cache = { points, markers, sample, z });
}

// The outer cloud stays framed as the enlarged nucleus recedes.
export function overviewScale(z) {
  return 1 / (1 + 0.07 * Math.max(0, Math.sqrt(z) - Math.SQRT2));
}

// Resolve occlusion in the current view without changing the frozen sample.
// Starting from the original positions makes reverse scrubs reproducible.
export function projectMarkers({ markers, z }, project) {
  const radius = Math.min(0.115, 0.48 / Math.sqrt(z));
  // Allow for the larger tetrahedron in the helium illustration.
  const core = z === 2 ? 0.48 : 0.34 * overviewScale(z);
  const gap = 2.35 * radius;
  const sites = markers.map((p) => ({ ...project(p), orbital: p.orbital, r: radius }));
  for (let step = 0; step < 32; step++) {
    let moved = false;
    for (let i = 0; i < z; i++) {
      const p = sites[i];
      for (let j = 0; j < i; j++) {
        const q = sites[j];
        const dx = p.x - q.x,
          dy = p.y - q.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= gap * gap) continue;
        const k = d2 ? (gap / Math.sqrt(d2) - 1) / 2 : 0;
        const x = d2 ? dx * k : gap / 2,
          y = dy * k;
        p.x += x;
        p.y += y;
        q.x -= x;
        q.y -= y;
        moved = true;
      }
    }
    for (const p of sites) {
      const d = Math.hypot(p.x, p.y);
      const target = Math.max(core + 1.35 * radius, Math.min(1 - radius, d));
      if (d === target) continue;
      p.x = d ? (p.x * target) / d : target;
      p.y = d ? (p.y * target) / d : 0;
      moved = true;
    }
    if (!moved) break;
  }
  return sites;
}
