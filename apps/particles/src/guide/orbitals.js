// Real spherical harmonics on the unit sphere, scaled independently for
// rejection sampling (each magnitude <= 1). Overall phase is conventional.
const basis = [
  [['s', () => 1]],
  [
    ['p_x', (x) => x],
    ['p_y', (_, y) => y],
    ['p_z', (_, y, z) => z],
  ],
  [
    ['d_xy', (x, y) => 2 * x * y],
    ['d_xz', (x, y, z) => 2 * x * z],
    ['d_yz', (x, y, z) => 2 * y * z],
    ['d_x²−y²', (x, y) => x * x - y * y],
    ['d_z²', (x, y, z) => (3 * z * z - 1) / 2],
  ],
  [
    ['f_xyz', (x, y, z) => 3 * Math.sqrt(3) * x * y * z],
    ['f_z(x²−y²)', (x, y, z) => 1.5 * Math.sqrt(3) * z * (x * x - y * y)],
    ['f_xz²', (x, y, z) => (x * (5 * z * z - 1)) / 1.4],
    ['f_yz²', (x, y, z) => (y * (5 * z * z - 1)) / 1.4],
    ['f_z³', (x, y, z) => (z * (5 * z * z - 3)) / 2],
    ['f_x(x²−3y²)', (x, y) => x * (x * x - 3 * y * y)],
    ['f_y(3x²−y²)', (x, y) => y * (3 * x * x - y * y)],
  ],
];

// Departures from n+l order through U per NIST neutral configurations.
// https://math.nist.gov/DFTdata/atomdata/configuration.html
const transfers = [
  [[24, 29], '4s', '3d'],
  [[41, 42, 44, 45, 46, 47], '5s', '4d'],
  [[46], '5s', '4d'],
  [[57, 58, 64], '4f', '5d'],
  [[78, 79], '6s', '5d'],
  [[89, 90, 91, 92, 93, 96], '5f', '6d'],
  [[90], '5f', '6d'],
  // Relativistic ground state, https://doi.org/10.1039/C6CP02706G
  [[103], '6d', '7p'],
];
const configurations = new Map();
export function orbitals(z) {
  if (!Number.isInteger(z) || z < 1 || z > 118) return [];
  if (configurations.has(z)) return configurations.get(z);
  const levels = {};
  let left = z;
  for (const key of '1s 2s 2p 3s 3p 4s 3d 4p 5s 4d 5p 6s 4f 5d 6p 7s 5f 6d 7p'.split(' ')) {
    const l = 'spdf'.indexOf(key[1]);
    const count = Math.min(left, 2 * basis[l].length);
    levels[key] = { n: Number(key[0]), l, count };
    left -= count;
  }
  for (const [elements, from, to] of transfers)
    if (elements.includes(z)) {
      levels[from].count--;
      levels[to].count++;
    }
  const result = [];
  for (const { n, l, count } of Object.values(levels)) {
    for (let i = 0; i < Math.min(count, basis[l].length); i++) {
      const [name, angular] = basis[l][i];
      result.push({ label: n + name, n, l, electrons: count > i + basis[l].length ? 2 : 1, angular });
    }
  }
  configurations.set(z, result);
  return result;
}

export const familyColors = ['#54bdff', '#54efc5', '#ffba58', '#c899ff'];
export function configuration(z) {
  const shells = [],
    totals = [];
  for (const [index, o] of orbitals(z).entries()) {
    const shell = (shells[o.n - 1] ??= { n: o.n, count: 0, groups: [] });
    const group = (shell.groups[o.l] ??= { l: o.l, name: o.n + 'spdf'[o.l], count: 0, indices: [] });
    shell.count += o.electrons;
    totals[o.l] = (totals[o.l] ?? 0) + o.electrons;
    group.count += o.electrons;
    group.indices.push(index);
  }
  return { shells, totals };
}

// In dimensionless radius x = 2Zr/(na₀), integrate x² R² and keep
// the sign of R so that spherical nodes also reverse the displayed phase.
const radialTables = new Map();
function radial(n, l) {
  const key = 10 * n + l;
  if (radialTables.has(key)) return radialTables.get(key);
  const bins = 2048;
  const cdf = new Float64Array(bins),
    signs = new Int8Array(bins);
  let total = 0;
  for (let i = 0; i < bins; i++) {
    const x = ((i + 0.5) * (6 * n + 12)) / bins;
    let prev = 0,
      L = 1;
    for (let j = 1; j <= n - l - 1; j++) {
      const next = ((2 * j + 2 * l - x) * L - (j + 2 * l) * prev) / j;
      prev = L;
      L = next;
    }
    signs[i] = Math.sign(L);
    total += x ** (2 * l + 2) * Math.exp(-x) * L * L;
    cdf[i] = total;
  }
  function quantile(u) {
    let lo = 0,
      hi = bins - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < u * total) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  const fit = quantile(0.982) + 0.5;
  // Signed density per unit volume in display coordinates. The factor
  // fit³ accounts for the radial coordinate rescaling in all three axes.
  const density = new Float32Array(bins);
  for (let i = 0; i < bins; i++) {
    const mass = (cdf[i] - (cdf[i - 1] ?? 0)) / total;
    density[i] = (signs[i] * mass * fit ** 3) / (i + 0.5) ** 2;
  }
  const result = { quantile, signs, fit, density };
  radialTables.set(key, result);
  return result;
}

// A stable seed keeps samples attached to the atom as the camera moves.
export function sample(orb, count, scale, index, variation = 0) {
  const { quantile, signs, fit } = radial(orb.n, orb.l);
  let seed = Math.imul(index + 1, 374761393) ^ Math.imul(variation, 2246822519);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
  const points = new Float32Array(4 * count);
  for (let i = 0; i < points.length;) {
    const z = 2 * random() - 1,
      a = random() * 2 * Math.PI,
      d = Math.sqrt(1 - z * z);
    const x = d * Math.cos(a),
      y = d * Math.sin(a);
    const Y = orb.angular(x, y, z);
    if (random() > Y * Y) continue;
    const k = quantile(random()),
      r = ((k + 0.5) * scale) / fit;
    points[i++] = x * r;
    points[i++] = y * r;
    points[i++] = z * r;
    points[i++] = Math.sign(Y) * signs[k];
  }
  return { index, points };
}

// Preserve the display scale of the sampled shells during inspection.
export function orbitalScale(orb, outer) {
  return (orb.n + 0.6) / (outer + 0.6);
}

// Mean squared value on the unit sphere, in the same order as basis.
// The angular polynomials above were scaled for rejection sampling.
const means = [
  [1],
  [1 / 3, 1 / 3, 1 / 3],
  [4 / 15, 4 / 15, 4 / 15, 4 / 15, 1 / 5],
  [9 / 35, 9 / 35, 8 / 21 / 1.96, 8 / 21 / 1.96, 1 / 7, 8 / 35, 8 / 35],
];
function angularMean(orb) {
  return means[orb.l][basis[orb.l].findIndex(([, fn]) => fn === orb.angular)];
}

// A label such as 2p denotes a subshell. Only a specific spatial orbital
// such as 2p_x has a single signed wavefunction. An s subshell is both.
export function orbitalSelection(z, label) {
  if (!label) return null;
  const list = orbitals(z);
  const index = list.findIndex((orb) => orb.label === label);
  if (index >= 0) return { ...list[index], indices: [index] };
  const group = configuration(z)
    .shells.flatMap((shell) => shell.groups)
    .find((g) => g?.name === label);
  if (!group) return null;
  const { l, indices, count: electrons } = group;
  const n = list[indices[0]].n;
  // Sum occupancy-weighted probabilities, never amplitudes. Normalize per
  // electron for display. Equal occupation across all 2l+1 orientations
  // gives a spherical density by the spherical harmonic addition theorem.
  const fullSet =
    indices.length === 2 * l + 1 && (electrons === indices.length || electrons === 2 * indices.length);
  const terms = indices.map((i) => {
    const orb = list[i];
    return { angular: orb.angular, weight: orb.electrons / (electrons * angularMean(orb)) };
  });
  const density = fullSet
    ? () => 1
    : (x, y, z) => {
        let sum = 0;
        for (const { angular, weight } of terms) sum += weight * angular(x, y, z) ** 2;
        return sum;
      };
  return { label, n, l, indices, electrons, density, terms, fullSet };
}

function camera(yaw = 0, pitch = 0) {
  return {
    ca: Math.cos(yaw + 0.58),
    sa: Math.sin(yaw + 0.58),
    cb: Math.cos(pitch + 0.37),
    sb: Math.sin(pitch + 0.37),
  };
}

// The density image integrates all occupied orbitals. For an outline keep
// the maximum of each individual |R Y|² along that same sight line. Its
// level curve is the silhouette of a 3D isosurface, including the d_z² belt.
// Use the outer radial lobe only so inner nodes don't obscure the shapes.
function contours(orb, table, size) {
  if (!orb.density) return null;
  const { density, fit } = table;
  let start = Math.floor(fit),
    peak = 0;
  while (start > 0 && density[start] * density[start - 1] >= 0) start--;
  for (let k = start; k <= fit; k++) peak = Math.max(peak, Math.abs(density[k]));
  const level = (orb.l === 3 ? 0.32 : 0.185) * peak;
  const layers = orb.terms.map(({ angular, weight }) => ({
    angular,
    weight,
    highest: new Float32Array(size * size),
    depth: new Float32Array(size * size),
  }));
  return {
    start,
    level,
    layers,
    fullSet: orb.fullSet,
  };
}

function traceContours(outline, size) {
  const { level, layers } = outline;
  // Interpolate the crossings in pixel space. Stroke the paths on the
  // display canvas to keep edges sharp at high device pixel ratios.
  const lines = [new Path2D(), new Path2D(), new Path2D()];
  for (const { highest: f, depth } of layers) {
    for (let k = 0; k < f.length - size; k++) {
      const a = f[k],
        b = f[k + 1],
        d = f[k + size],
        e = f[k + size + 1];
      if (Math.max(a, b, d, e) < level || Math.min(a, b, d, e) >= level) continue;
      const x = (k % size) + 0.5,
        y = Math.floor(k / size) + 0.5;
      const z = depth[k] + depth[k + 1] + depth[k + size] + depth[k + size + 1];
      const path = lines[z < -0.35 ? 0 : z > 0.35 ? 2 : 1];
      let move = true;
      const point = (u, v) => {
        if (move) path.moveTo(x + u, y + v);
        else path.lineTo(x + u, y + v);
        move = !move;
      };
      if (a < level !== b < level) point((level - a) / (b - a), 0);
      if (b < level !== e < level) point(1, (level - b) / (e - b));
      if (e < level !== d < level) point((level - d) / (e - d), 1);
      if (a < level !== d < level) point(0, (level - a) / (d - a));
    }
  }
  return lines;
}

// Integrate on a line of sight through a sphere of unit display radius.
// Undo the shell camera transform before evaluating the real harmonic.
// In the image only, attenuate the far side to separate overlapping phases.
function integrate(u, v, cam, table, angular, steps, phase, outline, pixel) {
  const rr = u * u + v * v;
  if (rr >= 1) return 0;
  const { ca, sa, cb, sb } = cam;
  const { density, fit } = table;
  const end = Math.sqrt(1 - rr),
    dt = (2 * end) / steps;
  let sum = 0,
    signed = 0;
  for (let j = 0; j < steps; j++) {
    const t = end - (j + 0.5) * dt;
    const radius = Math.sqrt(rr + t * t),
      inv = 1 / radius;
    const d = v * sb + t * cb;
    const x = (u * ca - d * sa) * inv,
      y = (u * sa + d * ca) * inv,
      z = (t * sb - v * cb) * inv;
    const bin = Math.floor(radius * fit);
    const R = density[bin];
    const trace = outline && bin >= outline.start && Math.abs(R) >= outline.level * 0.7;
    if (outline && (trace || !outline.fullSet)) {
      let combined = 0;
      for (const layer of outline.layers) {
        const value = Math.abs(R) * layer.angular(x, y, z) ** 2;
        combined += value * layer.weight;
        if (trace && value > layer.highest[pixel]) {
          layer.highest[pixel] = value;
          layer.depth[pixel] = t;
        }
      }
      sum += outline.fullSet ? Math.abs(R) : combined;
      continue;
    }
    const Y = angular(x, y, z);
    const weight = (phase ? Y * Y * (1 + 0.92 * t) : Y) * Math.abs(R);
    sum += weight;
    if (phase) signed += R * Y > 0 ? weight : -weight;
  }
  if (phase) phase.sign = sum ? signed / sum : 0;
  return sum * dt;
}

// Map column density to translucent color. Light the gradient of the
// projected density so overlapping lobes retain a rounded silhouette.
function render(orb, yaw, pitch, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  const image = c.createImageData(size, size),
    data = image.data;
  const cam = camera(yaw, pitch),
    table = radial(orb.n, orb.l);
  const field = new Float32Array(size * size),
    phase = orb.density ? null : { sign: 0 };
  const mean = phase ? angularMean(orb) : 1;
  const outline = contours(orb, table, size);
  const tint = familyColors[orb.l]
    .slice(1)
    .match(/../g)
    .map((s) => parseInt(s, 16));
  const steps = !outline ? 64 : size <= 96 ? 36 : 56;
  for (let j = 1; j < size - 1; j++)
    for (let i = 1; i < size - 1; i++) {
      const u = (2 * i + 1) / size - 1,
        v = (2 * j + 1) / size - 1;
      const k = j * size + i;
      const value = integrate(u, v, cam, table, orb.density ?? orb.angular, steps, phase, outline, k) / mean;
      if (value <= 0) continue;
      field[k] = value / (value + 2.8);
      if (phase) data[4 * k] = 127.5 * (1 + Math.tanh(phase.sign * 1.75));
    }
  for (let k = size; k < field.length - size; k++) {
    const f = field[k];
    if (!f) continue;
    const dx = (field[k + 1] - field[k - 1]) * size * 0.09;
    const dy = (field[k + size] - field[k - size]) * size * 0.09;
    const nz = 1 / Math.sqrt(1 + dx * dx + dy * dy);
    const key = Math.max(0, (0.44 * dx + 0.65 * dy + 0.62) * nz);
    const shine = Math.max(0, (0.24 * dx + 0.36 * dy + 0.9) * nz) ** 16;
    // A thin isodensity contour defines the lobe and its nodal gaps.
    const rim = Math.exp(-(((f - 0.21) / 0.034) ** 2));
    let light = 0.49 + 0.57 * key,
      glint = 62 * shine + 42 * f * f + 46 * (1 - nz) + 70 * rim;
    if (outline) {
      // A submerged lobe stays visible through the front lobe. Keep the
      // density in the alpha channel and use the highlights as depth cues.
      let sheen = 0;
      for (const layer of outline.layers) {
        const band = layer.highest[k] / outline.level;
        if (band < 0.45) continue;
        const edge = Math.exp(-((band - 1.1) ** 2) * 12);
        sheen = Math.max(sheen, (0.55 + layer.depth[k]) * (edge + 0.21 * Math.min(1, band / 2)));
      }
      light = 0.48 * light + 0.82 * sheen;
      glint = 0.42 * glint + 51 * sheen;
    }
    const t = data[4 * k] / 255;
    data[4 * k] = (phase ? 255 - 224 * t : tint[0]) * light + glint;
    data[4 * k + 1] = (phase ? 90 + 114 * t : tint[1]) * light + glint;
    data[4 * k + 2] = (phase ? 60 + 195 * t : tint[2]) * light + glint;
    data[4 * k + 3] = (outline ? 198 : 225) * f * (2 - f) + 85 * rim;
  }
  c.putImageData(image, 0, 0);
  return { canvas, lines: outline && traceContours(outline, size) };
}

// A separate, rotatable angular plot. Radius is proportional to |Y|.
// Trace the front surface so opposite lobes never blend through one another.
function angularPlot(orb, yaw, pitch, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  const image = c.createImageData(size, size),
    pixels = image.data;
  const axis = orb.label.split('_')[1];
  const top = ['xy', 'x²−y²', 'x(x²−3y²)', 'y(3x²−y²)'].includes(axis);
  const a = yaw + (['y', 'yz', 'yz²'].includes(axis) ? 1.23 : 0.25);
  const b = pitch + (top ? 1.26 : 0.24);
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b);
  const step = 2.14 / size;
  const value = (x, y, z) => {
    const d = Math.sqrt(x * x + y * y + z * z) || 1e-8;
    const front = y * sb + z * cb;
    return orb.angular((x * ca - front * sa) / d, (x * sa + front * ca) / d, (z * sb - y * cb) / d);
  };
  const field = (x, y, z) => Math.abs(value(x, y, z)) - Math.sqrt(x * x + y * y + z * z);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5 - size / 2) * step,
        y = (j + 0.5 - size / 2) * step;
      const rr = x * x + y * y;
      if (rr >= 1) continue;
      const end = Math.sqrt(1 - rr);
      let z = end;
      if (orb.l) {
        const dz = end / 20;
        while (z >= -end && field(x, y, z) < 0) z -= dz;
        if (z < -end) continue;
        let hi = z + dz;
        for (let k = 0; k < 8; k++) {
          const mid = (hi + z) / 2;
          if (field(x, y, mid) >= 0) z = mid;
          else hi = mid;
        }
      }
      const h = 0.002;
      const nx = field(x - h, y, z) - field(x + h, y, z);
      const ny = field(x, y - h, z) - field(x, y + h, z);
      const nz = field(x, y, z - h) - field(x, y, z + h);
      const length = Math.hypot(nx, ny, nz) || 1;
      const key = Math.max(0, (-0.52 * nx - 0.62 * ny + 0.58 * nz) / length);
      const glow = Math.max(0, 1 - nz / length) ** 2;
      const shine = Math.max(0, (-0.29 * nx - 0.35 * ny + 0.89 * nz) / length) ** 26;
      const light = (0.32 + 0.79 * key + 0.5 * glow) * (0.77 + 0.23 * z + 0.17 * Math.sqrt(rr));
      const edge = 94 * shine + 58 * glow;
      const positive = value(x, y, z) > 0;
      const k = (j * size + i) * 4;
      pixels[k] = (positive ? 28 : 255) * light + edge;
      pixels[k + 1] = (positive ? 199 : 102) * light + edge;
      pixels[k + 2] = (positive ? 255 : 78) * light + edge;
      pixels[k + 3] = 247;
    }
  c.putImageData(image, 0, 0);
  return canvas;
}

export function orbitalIcon(orb) {
  const icon = angularPlot(orb, 0, 0, 64);
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

// Hover and tap use exactly the same projected density. Cache recent views
// so pinning or returning to a marker doesn't repeat line-of-sight integration.
const previews = new Map();
export function drawOrbitals(c, w, h, view, orb) {
  const { atom, yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0 } = view;
  const list = orbitals(atom.z);
  const r = 0.48 * Math.min(w, h) * zoom * orbitalScale(orb, Math.max(...list.map((o) => o.n)));
  const size = Math.min(view.dragging ? 96 : 176, Math.max(112, 2 * Math.ceil(r)));
  const key = [orb.label, orb.electrons, yaw, pitch, size].join('/');
  let image = previews.get(key);
  if (!image) {
    image = render(orb, yaw, pitch, size);
    if (previews.size >= 12) previews.delete(previews.keys().next().value);
    previews.set(key, image);
  }
  c.save();
  c.translate(w / 2 + panX - r, h / 2 + panY - r);
  c.drawImage(image.canvas, 0, 0, 2 * r, 2 * r);
  if (image.lines) {
    const scale = (2 * r) / size;
    const stroke = Math.max(0.85, Math.min(1.6, r * 0.009)) / scale;
    c.scale(scale, scale);
    c.lineCap = 'round';
    const base = c.globalAlpha;
    for (const [i, line] of image.lines.entries()) {
      c.globalAlpha = base * [0.33, 0.62, 0.95][i] * (orb.l === 3 ? 0.78 : 1);
      c.strokeStyle = i === 2 ? '#fffcf3' : familyColors[orb.l];
      c.lineWidth = stroke * (i === 2 ? 1.1 : 0.92);
      c.stroke(line);
    }
  }
  c.restore();
}
