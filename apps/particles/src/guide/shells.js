import { configuration, orbitals, orbitalScale, sample as sampleOrbital } from './orbitals.js';
import { sampleCount } from './timeline.js';

// Use the same occupied orbitals for count markers, density and inspection.
// Shuffle the samples so the animated buildup represents every subshell.
let cache;
export function shells(z, sample, shellTurn = 0) {
  if (cache?.z === z && cache.sample === sample && cache.shellTurn === shellTurn) return cache;
  let seed = 4357 + Math.imul(sample, 374761393);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
  const list = orbitals(z);
  const outer = Math.max(...list.map((o) => o.n));
  const points = [];
  let electrons = 0;
  for (const [orbital, o] of list.entries()) {
    electrons += o.electrons;
    const count = Math.round((sampleCount * electrons) / z) - points.length;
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
  // A shell is a row of a counting diagram wrapped around the nucleus.
  // Each orbital gets one slot. Paired electrons share it.
  const { shells: rows } = configuration(z);
  const inner = z === 2 ? 0.48 : 0.34 * overviewScale(z);
  const step = (1 - inner) / rows.length;
  const markers = [];
  const bands = [];
  // A single size per atom, limited by the tightest occupied shell.
  const rings = rows.map(({ n, groups }) => {
    const d = rows.length === 1 ? 0.76 : inner + step * (n - 0.5);
    const slots = groups.flatMap((g) => g.indices);
    const angle = (2 * Math.PI) / slots.length;
    return { n, d, slots, angle };
  });
  const r = Math.min(0.084, step * 0.3, ...rings.map(({ d, angle }) => (d * Math.sin(angle / 8)) / 1.33));
  for (const { n, d, slots, angle } of rings) {
    // Keep the counting diagram still when the cloud is resampled.
    let a = -Math.PI / 2 + shellTurn * 0.63;
    for (const orbital of slots) {
      const { l, electrons } = list[orbital];
      const offset = electrons === 2 ? Math.asin((1.13 * r) / d) : 0;
      bands.push({ d, a, angle, l, n, orbital });
      for (let i = 0; i < electrons; i++) {
        const t = a + (i ? offset : -offset);
        markers.push({ x: d * Math.cos(t), y: d * Math.sin(t), z: 0, r, l, n, orbital });
      }
      a += angle;
    }
  }
  return (cache = { points, markers, bands, sample, shellTurn, z });
}

// The outer cloud stays framed as the enlarged nucleus recedes.
export function overviewScale(z) {
  return 1 / (1 + 0.07 * Math.max(0, Math.sqrt(z) - Math.SQRT2));
}
