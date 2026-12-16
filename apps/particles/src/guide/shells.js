// A spherical teaching model. Fill subshells in idealized n+l order and
// sample hydrogenic radial shapes. Display radii are compressed by shell.
// See the primer methods for limitations, especially many-electron atoms.
const distributions = new Map();
function radial(n, l) {
  const key = n * 10 + l;
  if (distributions.has(key)) return distributions.get(key);
  const bins = 1024;
  const sum = new Float64Array(bins);
  const alpha = 2 * l + 1;
  let total = 0;
  for (let i = 0; i < bins; i++) {
    const x = ((i + 0.5) * (6 * n + 12)) / bins;
    let prev = 0,
      L = 1;
    for (let k = 1; k <= n - l - 1; k++) {
      const next = ((2 * k - 1 + alpha - x) * L - (k - 1 + alpha) * prev) / k;
      prev = L;
      L = next;
    }
    total += x ** (2 * l + 2) * Math.exp(-x) * L * L;
    sum[i] = total;
  }
  const sample = (u) => {
    let lo = 0,
      hi = bins - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sum[mid] < u * total) lo = mid + 1;
      else hi = mid;
    }
    return ((lo + (u * total - (sum[lo - 1] ?? 0)) / (sum[lo] - (sum[lo - 1] ?? 0))) * (6 * n + 12)) / bins;
  };
  distributions.set(key, sample);
  return sample;
}

let cache;
export function shells(z, sample) {
  if (cache?.z === z && cache.sample === sample) return cache;
  let seed = 4357 + Math.imul(sample, 374761393);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
  const levels = [];
  let outer = 1;
  for (let order = 1; levels.length < z; order++) {
    for (let n = Math.floor(order / 2) + 1; n <= order && levels.length < z; n++) {
      const l = order - n;
      outer = Math.max(outer, n);
      for (let i = 0; i < 4 * l + 2 && levels.length < z; i++) levels.push({ n, radius: radial(n, l) });
    }
  }
  const points = Array.from({ length: 6000 }, () => {
    const { n, radius } = levels[Math.floor(random() * z)];
    const r = (0.225 * radius(random())) / outer;
    const a = random() * Math.PI * 2,
      u = 2 * random() - 1;
    const d = r * Math.sqrt(1 - u * u);
    return { x: d * Math.cos(a), y: d * Math.sin(a), z: r * u };
  });
  // Distribute count markers in staggered bands, clear of the nucleus.
  const markers = levels.map(({ n }, i) => {
    const u = 1 - (2 * (i + 0.5)) / z;
    const a = (z <= 12 ? (i * 2 * Math.PI) / z : i * 2.399963) + sample * 1.73 + 0.42;
    const radius = 0.44 + (0.46 * n) / outer;
    const depth = 0.55 * u;
    const d = radius * Math.sqrt(1 - depth * depth);
    return { x: d * Math.cos(a), y: d * Math.sin(a), z: radius * depth };
  });
  return (cache = { points, markers, sample, z });
}
