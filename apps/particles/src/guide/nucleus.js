// Horowitz, Pérez-García & Piekarewicz, Phys. Rev. C 69, 045804 (2004),
// eqs. 1–3, table I. Use the isolated-nucleus limit (no electron screening).
// This is a semiclassical potential for a drawing. Never use its value as a
// nuclear mass, separation energy, decay Q value or stability classifier.
const lambda = 1.25; // fm²
const coulomb = 1.4399645; // MeV fm
const repulsive = 110,
  like = -26 + 24,
  unlike = -26 - 24; // MeV

// x is a flat xyz array in fm. Charge is 1 for a proton and 0 for a neutron.
// Return total pair potential in MeV, optionally its gradient in MeV/fm.
export function potential(x, charge, g) {
  g?.fill(0);
  let total = 0;
  for (let i = 1; i < charge.length; i++) {
    const a = 3 * i,
      xi = x[a],
      yi = x[a + 1],
      zi = x[a + 2],
      p = charge[i];
    let gx = 0,
      gy = 0,
      gz = 0;
    for (let j = 0; j < i; j++) {
      const b = 3 * j,
        dx = xi - x[b],
        dy = yi - x[b + 1],
        dz = zi - x[b + 2];
      const r2 = dx * dx + dy * dy + dz * dz;
      const f = Math.exp(-r2 / (2 * lambda));
      const core = repulsive * f * f,
        tail = (p === charge[j] ? like : unlike) * f;
      const electric = p && charge[j] ? coulomb / Math.sqrt(r2) : 0;
      total += core + tail + electric;
      if (!g) continue;
      const k = -(2 * core + tail) / lambda - (electric ? electric / r2 : 0);
      gx += k * dx;
      gy += k * dy;
      gz += k * dz;
      g[b] -= k * dx;
      g[b + 1] -= k * dy;
      g[b + 2] -= k * dz;
    }
    if (g) {
      g[a] += gx;
      g[a + 1] += gy;
      g[a + 2] += gz;
    }
  }
  return total;
}

// Minimize over species assignments at fixed positions before moving the
// centers. Represent the charge-dependent energy as h·q + sum_{i<j} W_ij q_i q_j.
// A swap preserves Z and N. The pair being swapped contributes no change.
function mix(x, q) {
  const n = q.length,
    w = new Float64Array(n * n),
    h = new Float64Array(n);
  for (let i = 1; i < n; i++)
    for (let j = 0; j < i; j++) {
      const d2 =
        (x[3 * i] - x[3 * j]) ** 2 + (x[3 * i + 1] - x[3 * j + 1]) ** 2 + (x[3 * i + 2] - x[3 * j + 2]) ** 2;
      const delta = (like - unlike) * Math.exp(-d2 / (2 * lambda));
      const k = 2 * delta + coulomb / Math.sqrt(d2);
      w[n * i + j] = w[n * j + i] = k;
      h[i] += k * q[j] - delta;
      h[j] += k * q[i] - delta;
    }
  let swaps = 0;
  while (true) {
    let best = -1e-9,
      from = -1,
      to = -1;
    for (let i = 0; i < n; i++)
      if (q[i])
        for (let j = 0; j < n; j++)
          if (!q[j]) {
            const diff = h[j] - h[i] - w[n * i + j];
            if (diff < best) {
              best = diff;
              from = i;
              to = j;
            }
          }
    if (from < 0) return swaps;
    q[from] = 0;
    q[to] = 1;
    for (let k = 0; k < n; k++) h[k] += w[n * to + k] - w[n * from + k];
    swaps++;
  }
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}
function add(a, b, k) {
  for (let i = 0; i < a.length; i++) a[i] += k * b[i];
}
function difference(a, b) {
  const d = a.slice();
  add(d, b, -1);
  return d;
}

// Limited-memory BFGS with backtracking. Keep the configuration compact
// even for unbound isotopes; a sphere is only a bound on the search domain,
// never an extra attractive term in the reported potential.
function minimize(x, q) {
  const radius = 1.35 * Math.cbrt(q.length) + 1.5;
  const g = new Float64Array(x.length),
    next = g.slice(),
    trial = x.slice();
  let energy = potential(x, q, g);
  const history = [];
  let bounded = false;
  for (let iter = 0; iter < 640; iter++) {
    const direction = g.slice();
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      h.alpha = dot(h.s, direction) / h.sy;
      add(direction, h.y, -h.alpha);
    }
    const last = history.at(-1);
    const factor = last ? last.sy / dot(last.y, last.y) : 0.012;
    for (let i = 0; i < x.length; i++) direction[i] *= factor;
    for (const h of history) add(direction, h.s, h.alpha - dot(h.y, direction) / h.sy);
    let value, hit;
    for (let step = 1; step >= 1 / 1024; step *= 0.5) {
      hit = false;
      trial.set(x);
      add(trial, direction, -step);
      for (let k = 0; k < trial.length; k += 3) {
        const r2 = trial[k] ** 2 + trial[k + 1] ** 2 + trial[k + 2] ** 2;
        if (r2 > radius ** 2) {
          const f = radius / Math.sqrt(r2);
          trial[k] *= f;
          trial[k + 1] *= f;
          trial[k + 2] *= f;
          hit = true;
        }
      }
      value = potential(trial, q, next);
      if (value < energy) break;
    }
    if (!(value < energy)) {
      if (!history.length) break;
      history.length = 0;
      continue;
    }
    const s = difference(trial, x),
      y = difference(next, g);
    const sy = dot(s, y);
    if (sy > 1e-12) {
      history.push({ s, y, sy });
      if (history.length > 6) history.shift();
    }
    x.set(trial);
    g.set(next);
    bounded = hit;
    const change = energy - value;
    energy = value;
    if (change < 1e-8 * q.length && dot(g, g) < 1e-5 * q.length) break;
  }
  return { energy, bounded, residual: Math.sqrt(dot(g, g) / q.length) };
}

// Relax a seeded, isotropic cluster under a weak central pull. Pairwise
// contact corrections keep the seed clear of the Coulomb singularity.
function relax(a) {
  const sites = Array.from({ length: a }, (_, i) => {
    const t = i * 2.399963,
      u = 2 * ((i * 0.754877666 + 0.5) % 1) - 1;
    const r = Math.cbrt(i) * 1.22,
      d = r * Math.sqrt(1 - u * u);
    return { x: d * Math.cos(t), y: d * Math.sin(t), z: r * u };
  });
  for (let step = 0; step < 80; step++) {
    const pull = step < 55 ? 0.987 : 1;
    for (const p of sites) {
      p.x *= pull;
      p.y *= pull;
      p.z *= pull;
    }
    for (let i = 1; i < a; i++) {
      const p = sites[i];
      for (let j = 0; j < i; j++) {
        const q = sites[j],
          x = p.x - q.x,
          y = p.y - q.y,
          z = p.z - q.z;
        const d = x * x + y * y + z * z;
        if (d >= 4) continue;
        const k = 1 / Math.sqrt(d) - 0.5;
        p.x += x * k;
        p.y += y * k;
        p.z += z * k;
        q.x -= x * k;
        q.y -= y * k;
        q.z -= z * k;
      }
    }
  }
  for (const key of ['x', 'y', 'z']) {
    const mean = sites.reduce((sum, p) => sum + p[key], 0) / a;
    for (const p of sites) p[key] -= mean;
  }
  return sites;
}

let last;
export function nucleusModel({ a, z }) {
  if (last?.a === a && last.z === z) return last;
  const seed = relax(a);
  const x = new Float64Array(seed.flatMap((p) => [p.x, p.y, p.z]));
  const q = Uint8Array.from(seed, (_, i) => Math.round(((i + 1) * z) / a) - Math.round((i * z) / a));
  const start = potential(x, q);
  let swaps = mix(x, q);
  let result = minimize(x, q);
  // Moving centers can make a previously unfavorable exchange worthwhile.
  for (let pass = 0; pass < 3; pass++) {
    const changed = mix(x, q);
    if (!changed) break;
    swaps += changed;
    result = minimize(x, q);
  }
  // Spheres are count markers. A common scale fits their diameters to the
  // closest pair, leaving all relative distances and angles intact.
  let min = Infinity;
  for (let i = 1; i < a; i++)
    for (let j = 0; j < i; j++) {
      const d2 =
        (x[3 * i] - x[3 * j]) ** 2 + (x[3 * i + 1] - x[3 * j + 1]) ** 2 + (x[3 * i + 2] - x[3 * j + 2]) ** 2;
      min = Math.min(min, d2);
    }
  const scale = a === 1 ? 1 : 2 / Math.sqrt(min);
  const sites = seed.map((_, i) => ({
    x: x[i * 3] * scale,
    y: x[i * 3 + 1] * scale,
    z: x[i * 3 + 2] * scale,
    kind: q[i] ? 'proton' : 'neutron',
  }));
  last = { a, z, sites, scale, start, swaps, ...result };
  return last;
}
export function packing(atom) {
  return nucleusModel(atom).sites;
}
