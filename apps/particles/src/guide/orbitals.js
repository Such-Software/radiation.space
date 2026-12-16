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
  [[41, 42, 44, 45, 46], '5s', '4d'],
  [[46], '5s', '4d'],
  [[57, 58, 64], '4f', '5d'],
  [[78, 79], '6s', '5d'],
  [[89, 90, 91, 92], '5f', '6d'],
  [[90], '5f', '6d'],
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
  const result = { quantile, signs, fit };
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
let focus;
// Reuse the same projection in the menu and on the atom.
export function orbitalIcon(orb, index) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d');
  const { points } = sample(orb, 3600, 1, index);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < points.length; i += 4) {
    const x = points[i],
      y = points[i + 1],
      z = points[i + 2];
    const u = x * Math.cos(0.58) + y * Math.sin(0.58);
    const v = (y * Math.cos(0.58) - x * Math.sin(0.58)) * Math.sin(0.37) - z * Math.cos(0.37);
    c.fillStyle = points[i + 3] > 0 ? '#20caff34' : '#ff674734';
    c.fillRect(63 + 61 * u, 63 + 61 * v, 2.6, 2.6);
  }
  return canvas;
}

// Accumulate a soft, exposure-compressed density layer beneath the
// individually resolved flecks. Fixed raster cost even on a dense display.
const size = 176;
const positive = new Float32Array(size * size),
  negative = new Float32Array(size * size);
let layer, pixels;
function soften(buffer, i) {
  return (4 * buffer[i] + buffer[i - 1] + buffer[i + 1] + buffer[i - size] + buffer[i + size]) / 8;
}
function density(c, cx, cy, r) {
  if (!layer) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    layer = canvas.getContext('2d');
    pixels = layer.createImageData(size, size);
  }
  const data = pixels.data;
  for (let i = size; i < positive.length - size; i++) {
    const p = soften(positive, i),
      m = soften(negative, i),
      v = p + m;
    if (!v) {
      data[4 * i + 3] = 0;
      continue;
    }
    const t = p / v,
      hot = v / (v + 9);
    data[4 * i] = 250 - 230 * t + hot * 150;
    data[4 * i + 1] = 67 + 107 * t + hot * 105;
    data[4 * i + 2] = 68 + 180 * t + hot * 95;
    data[4 * i + 3] = (222 * v) / (v + 2);
  }
  layer.putImageData(pixels, 0, 0);
  c.drawImage(layer.canvas, cx - r, cy - r, r * 2, r * 2);
}

export function drawOrbitals(c, w, h, view, selectedIndex) {
  const { atom, yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0 } = view;
  const cx = w / 2 + panX,
    cy = h / 2 + panY,
    r = Math.min(w, h) * 0.46 * zoom;
  const ca = Math.cos(yaw + 0.58),
    sa = Math.sin(yaw + 0.58);
  const cb = Math.cos(pitch + 0.37),
    sb = Math.sin(pitch + 0.37);
  const paths = Array.from({ length: 6 }, () => new Path2D());
  positive.fill(0);
  negative.fill(0);
  const orb = orbitals(atom.z)[selectedIndex];
  if (!orb) return;
  if (focus?.orb !== orb || focus.variation !== view.sample)
    focus = { orb, variation: view.sample, ...sample(orb, 26000, 1, selectedIndex, view.sample) };
  const { points } = focus;
  for (let i = 0; i < points.length; i += 4) {
    const x = points[i],
      y = points[i + 1],
      z = points[i + 2];
    const depth = y * ca - x * sa;
    const u = x * ca + y * sa,
      v = depth * sb - z * cb,
      front = depth * cb + z * sb;
    const X = cx + r * u,
      Y = cy + r * v;
    if (X < 0 || X > w || Y < 0 || Y > h) continue;
    const plus = points[i + 3] > 0;
    if (u * u + v * v > 1) continue;
    const gx = ((u + 1) * size) / 2 - 0.5,
      gy = ((v + 1) * size) / 2 - 0.5;
    const ix = Math.floor(gx),
      iy = Math.floor(gy);
    if (ix < 0 || iy < 0 || ix >= size - 1 || iy >= size - 1) continue;
    const buf = plus ? positive : negative,
      k = iy * size + ix;
    const dx = gx - ix,
      dy = gy - iy,
      light = Math.max(0.2, 1 + front);
    buf[k] += (1 - dx) * (1 - dy) * light;
    buf[k + 1] += dx * (1 - dy) * light;
    buf[k + size] += (1 - dx) * dy * light;
    buf[k + size + 1] += dx * dy * light;
    if (i % 12 === 0) {
      const dot = Math.max(0.72, r * 0.005) * (0.6 + light * 0.5);
      const bin = i % 156 === 0 ? 5 : (plus ? 1 : 3) + (front > 0.1 ? 1 : 0);
      paths[bin].rect(X - dot / 2, Y - dot / 2, dot, dot);
    }
  }
  c.save();
  density(c, cx, cy, r);
  const colors = ['#83b7ed35', '#36d9ff65', '#a9faffbb', '#ff705863', '#ffd3abc2', '#ffffffdc'];
  paths.forEach((path, i) => {
    c.fillStyle = colors[i];
    c.fill(path);
  });
  c.restore();
}
