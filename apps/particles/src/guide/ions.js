// These are explanatory diagrams. Time, track density, radii and angles
// are chosen for visibility and do not come from a transport calculation.
const mint = '#88f7d5';
const gold = '#ffd283';
const coral = '#ff9886';
const ivory = '#f6ebd1';
const iris = '#c4abff';
const blue = '#89c9ff';
const pearl = '#dae8fa';
const tau = 2 * Math.PI;
const clamp = (n) => Math.max(0, Math.min(1, n));

function disk(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

function glow(c, x, y, r, color, opacity = '5c') {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color + opacity);
  g.addColorStop(1, color + '00');
  disk(c, x, y, r, g);
}

function line(c, x, y, a, b, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.stroke();
}

function track(c, x, y, a, b, color, s) {
  line(c, x, y, a, b, color + '13', 14 * s);
  line(c, x, y, a, b, color + '45', 5 * s);
  line(c, x, y, a, b, color, 1.8 * s);
}

function arrow(c, x, y, radians, size, color) {
  c.save();
  c.translate(x, y);
  c.rotate(radians);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(-size, -size * 0.55);
  c.lineTo(-size * 0.75, 0);
  c.lineTo(-size, size * 0.55);
  c.fillStyle = color;
  c.fill();
  c.restore();
}

function diagram(paint) {
  return (c, w, h, t, v) => {
    const s = Math.min(w / 320, h / 246);
    const size = Math.max(14, Math.min(24, 13 * s));
    c.save();
    c.lineCap = 'round';
    c.font = '600 ' + size + 'px "IBM Plex Sans", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    function label(text, x, y, color = pearl) {
      const half = c.measureText(text).width / 2 + 6;
      x = Math.max(half, Math.min(w - half, x));
      c.strokeStyle = '#071323';
      c.lineWidth = 4;
      c.lineJoin = 'round';
      c.strokeText(text, x, y);
      c.fillStyle = color;
      c.fillText(text, x, y);
    }
    paint({ c, w, h, s, label }, t, v);
    c.restore();
  };
}

// A plus mark distinguishes a proton even without color. A negative
// charge is a blue sphere with a minus, a neutron has no mark.
function sphere(c, x, y, r, color, sign = 0) {
  const light = c.createRadialGradient(x - 0.34 * r, y - 0.42 * r, 0, x, y, r);
  light.addColorStop(0, '#fff');
  light.addColorStop(0.25, color);
  light.addColorStop(0.63, sign > 0 ? '#f46554' : sign < 0 ? '#459eea' : '#c6b494');
  light.addColorStop(0.93, sign > 0 ? '#803529' : sign < 0 ? '#233d62' : '#605653');
  light.addColorStop(1, color);
  disk(c, x, y, r, light);
  if (!sign || r < 5) return;
  const a = 0.38 * r;
  const weight = Math.max(1.2, r * 0.13);
  line(c, x - a, y, x + a, y, '#142035', weight);
  if (sign > 0) line(c, x, y - a, x, y + a, '#142035', weight);
}

const orders = new Map();
function order(a) {
  if (!orders.has(a)) {
    const indices = Array.from({ length: a }, (_, i) => i);
    // Mix the constituents without putting the same charge along every
    // spiral of the spherical layout. Scrubbing never reshuffles them.
    indices.sort((i, j) => Math.sin(i * 136.3) - Math.sin(j * 136.3));
    orders.set(a, indices);
  }
  return orders.get(a);
}

// Use a shallow tilt for helium so all four constituents stay visible.
// Larger nuclei rotate as a depth-sorted cluster of A spheres, Z marked +.
function nucleus(c, x, y, radius, z, a, angle, spread = 0) {
  glow(c, x, y, 1.6 * radius, a === 4 ? gold : a > 4 ? iris : coral, '48');
  if (a === 1) return sphere(c, x, y, radius, z ? coral : ivory, z);
  const r = radius * (a === 4 ? 0.44 : 1.07 / Math.cbrt(a));
  const points = [];
  for (let i = 0; i < a; i++) {
    const latitude = a === 4 ? 0 : (2 * i + 1) / a - 1;
    const phi = a === 4 ? (i * tau) / 4 + 0.5 + 0.25 * Math.sin(angle) : i * 2.39996 + angle;
    const ring = Math.sqrt(1 - latitude ** 2);
    const side = ring * Math.cos(phi);
    const up = a === 4 ? Math.sin(phi) : latitude;
    const depth = a === 4 ? 0.25 * (i % 2) : ring * Math.sin(phi);
    const proton = a === 4 ? i % 2 === 0 : order(a)[i] < z;
    points.push({ side, up, depth, proton, index: i });
  }
  for (const p of points.sort((u, v) => u.depth - v.depth)) {
    let px = x + (radius - r) * p.side;
    let py = y + (radius - r) * p.up;
    // Unpack iron into two countable arrays. Preserve the identity of
    // every constituent through the change from nucleus to diagram.
    if (spread) {
      const i = order(a)[p.index] - (p.proton ? 0 : z);
      const step = radius * 0.337;
      const column = (i % 5) + (p.proton ? -5.25 : 1.25);
      const row = Math.floor(i / 5) - 2.5;
      px += (x + column * step - px) * spread;
      py += (y + row * step - py) * spread;
    }
    const size = r * (1 - 0.46 * spread);
    sphere(c, px, py, size, p.proton ? coral : ivory, +p.proton);
    if (p.depth < 0 && spread < 0.65) disk(c, px, py, size, '#07132454');
  }
}

const identity = diagram(({ c, w, h, s, label }, t, v) => {
  const [z, a, symbol] = [
    [1, 1, 'Hydrogen-1'],
    [2, 4, 'Helium-4'],
    [26, 56, 'Iron-56'],
  ][v];
  const x = w / 2,
    y = h / 2;
  const r = [43, 58, 72][v] * s;
  const beams = [8, 16, 32][v];
  const f = v === 2 ? clamp((t - 0.32) / 0.42) : 0;
  const spread = f * f * (3 - 2 * f);
  c.save();
  c.globalAlpha = 1 - spread;
  // Arrows point away from positive charge. The count is illustrative.
  glow(c, x, y, 142 * s, gold, '25');
  for (let i = 0; i < beams; i++) {
    const angle = (tau * (i + 0.5)) / beams;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const end = Math.min((w * 0.455) / Math.abs(dx), (h * 0.32) / Math.abs(dy));
    const start = r + s * 6;
    if (end - start < 10 * s) continue;
    const dist = start + (end - start) * (0.64 + 0.16 * Math.sin(tau * t));
    const g = c.createLinearGradient(x + start * dx, y + start * dy, x + end * dx, y + end * dy);
    g.addColorStop(0, gold + '16');
    g.addColorStop(0.5, gold + 'a3');
    g.addColorStop(1, gold + '00');
    line(c, x + start * dx, y + start * dy, x + end * dx, y + end * dy, g, 1.3 * s);
    arrow(c, x + dist * dx, y + dist * dy, angle, 7 * s, gold);
  }
  c.restore();
  nucleus(c, x, y, r, z, a, t * tau, spread);
  label(symbol + '   ·   Charge +' + z, x, h * 0.105, mint);
  label(z + (z === 1 ? ' proton' : ' protons'), w * 0.29, h * 0.895, coral);
  label(a - z + ' neutrons', w * 0.71, h * 0.895, ivory);
});

function atomCloud(c, x, y, radius) {
  glow(c, x, y, radius, blue, '7e');
  for (let i = 0; i < 210; i++) {
    const d = radius * Math.sqrt((i + 1) / 210);
    const angle = i * 2.39996;
    disk(c, x + Math.cos(angle) * d, y + Math.sin(angle) * d, radius / 86, blue + '55');
  }
}

const accelerator = diagram(({ c, w, h, s, label }, t, v) => {
  const y = h * 0.5;
  if (v === 0) {
    const x = 0.42 * w;
    const q = clamp((t - 0.15) / 0.72);
    const xp = x + q * q * w * 0.39;
    for (const z of [1, 2]) {
      const row = (z === 1 ? 0.285 : 0.715) * h;
      const color = z === 1 ? coral : gold;
      c.save();
      c.globalAlpha = 1 - q;
      atomCloud(c, x, row, 42 * s);
      c.restore();
      for (let i = 0; i < z; i++) {
        const from = x - 29 * s;
        const xe = from - q * (from - w * 0.1);
        const dy = z === 1 ? 0 : (i ? 1 : -1) * s;
        const ye = row + dy * (11 + 12 * q);
        track(c, from, row + dy * 11, xe, ye, blue, s);
        glow(c, xe, ye, 21 * s, blue);
        sphere(c, xe, ye, 7 * s, blue, -1);
      }
      track(c, x, row, xp, row, color, s);
      nucleus(c, xp, row, (z === 1 ? 14 : 22) * s, z, z === 1 ? 1 : 4, t * tau);
    }
    label('Hydrogen-1', x, h * 0.09);
    label('Proton', w * 0.81, h * 0.09, coral);
    label('Electrons', w * 0.16, h * 0.47, blue);
    label('Helium-4', x, h * 0.91);
    label('Alpha', w * 0.81, h * 0.91, gold);
    return;
  }
  const bend = v === 2;
  const distance = (u) => (bend ? u : u * (0.55 + 0.45 * u));
  const progress = distance(t);
  const turn = Math.min(1.2, 2 * Math.atan((0.48 * h) / (0.84 * w)));
  const radius = (0.84 * w) / Math.sin(turn);
  const reach = (radius * (1 - Math.cos(turn))) / 2;
  const point = (f) => {
    if (!bend) return [w * (0.07 + 0.86 * f), y];
    return [w * 0.08 + radius * Math.sin(turn * f), y + reach - radius * (1 - Math.cos(turn * f))];
  };
  if (bend) {
    // Crosses indicate a magnetic field into the page. A positive
    // charge moving right bends upward, with constant speed.
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 5; j++) {
        const px = w * (0.1 + 0.1 * i),
          py = h * (0.23 + 0.134 * j),
          a = 2.5 * s;
        disk(c, px, py, a * 3, blue + '15');
        line(c, px - a, py - a, px + a, py + a, blue + '85', 1.5 * s);
        line(c, px - a, py + a, px + a, py - a, blue + '85', 1.5 * s);
      }
    }
    label('Magnetic field', w * 0.5, h * 0.1, blue);
    label('Same speed', w * 0.5, h * 0.9, coral);
  } else {
    for (let i = 0; i < 3; i++) {
      const x = (0.23 + i * 0.27) * w;
      const active = Math.abs(point(progress)[0] - x) < w * 0.11;
      const color = active ? mint : blue;
      glow(c, x, y, 63 * s, color, active ? '72' : '21');
      for (const side of [-1, 1]) {
        const a = x - w * 0.103,
          b = x + w * 0.103;
        const y0 = y + 20 * side * s,
          y1 = y + 66 * side * s;
        const fill = c.createLinearGradient(x, y0, x, y1);
        fill.addColorStop(0, color);
        fill.addColorStop(0.16, '#416282');
        fill.addColorStop(0.55, '#1a344f');
        fill.addColorStop(1, '#587692');
        c.beginPath();
        c.roundRect(a, Math.min(y0, y1), b - a, Math.abs(y1 - y0), 7 * s);
        c.fillStyle = fill;
        c.fill();
        line(c, a + 13 * s, (y1 + y0) / 2, b - 13 * s, (y1 + y0) / 2, color, 1.8 * s);
        arrow(c, b - 10 * s, (y1 + y0) / 2, 0, 8 * s, color);
      }
    }
    label('Electric field', w * 0.5, h * 0.1, mint);
    label('Increasing speed', w * 0.5, h * 0.9, coral);
  }
  for (const [extent, color, thickness] of [
    [1, pearl + '70', 1],
    [progress, coral + '33', 10],
    [progress, coral, 2],
  ]) {
    c.beginPath();
    for (let i = 0; i <= 60; i++) c.lineTo(...point((i / 60) * extent));
    c.lineWidth = thickness * s;
    c.strokeStyle = color;
    c.stroke();
  }
  // Mark equal time intervals on both trajectories.
  for (let i = 0; i < 10; i++) {
    const [px, py] = point(distance(i / 10));
    disk(c, px, py, 3.8 * s, '#071324');
    disk(c, px, py, 2.5 * s, i / 10 <= t ? pearl : '#627997');
  }
  arrow(c, ...point(1), bend ? -turn : 0, 9 * s, pearl);
  const [x, py] = point(progress);
  glow(c, x, py, 25 * s, coral);
  sphere(c, x, py, 8 * s, coral, 1);
});

const decays = [
  ['Americium-241', 'Neptunium-237', 95, 241],
  ['Thorium-232', 'Radium-228', 90, 232],
  ['Polonium-210', 'Lead-206', 84, 210],
];

const decay = diagram(({ c, w, h, s, label }, t, v) => {
  const [parent, daughter, z, a] = decays[v];
  const y = h / 2,
    x = w * 0.29;
  // The entire scene is a magnified region inside a solid. No boundary
  // or external transmission through a sealed source is depicted.
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 5; j++) {
      const px = (0.05 + 0.11 * i + 0.03 * (j % 2)) * w,
        py = (0.24 + 0.13 * j) * h;
      glow(c, px, py, s * 11, blue, '24');
      disk(c, px, py, s * 2, blue + '40');
    }
  }
  const q = clamp((t - 0.23) / 0.68);
  const recoil = 6 * s * (1 - Math.exp(-q * 20));
  if (q > 0) {
    const end = x + 0.55 * w * q;
    track(c, x, y, end, y, gold, s);
    glow(c, x + 40 * s, y, s * (16 + 56 * Math.exp(-q * 8)), gold);
    nucleus(c, end, y, 17 * s, 2, 4, t * tau);
    label('Alpha', 0.81 * w, h * 0.16, gold);
    label('2 p + 2 n', 0.81 * w, h * 0.84, gold);
  }
  nucleus(c, x - recoil, y, 54 * s, q ? z - 2 : z, q ? a - 4 : a, 0.33 * t);
  label(q ? daughter : parent, x, h * 0.16, mint);
  label((q ? z - 2 : z) + ' p + ' + (q ? a - z - 2 : a - z) + ' n', x, h * 0.84, ivory);
});

const stopping = diagram(({ c, w, h, s, label }, t, v) => {
  const x0 = w * 0.07,
    x = w * 0.47;
  if (v === 0) {
    const y = h * 0.45,
      q = clamp((t - 0.45) / 0.48);
    const end = x0 + w * 0.86 * t;
    const ey = y - s * (10 + q * 49),
      ex = x + w * 0.3 * q;
    c.save();
    c.globalAlpha = 1 - q;
    atomCloud(c, x, y + 33 * s, 63 * s);
    c.restore();
    track(c, x0, y, end, y, coral, s);
    nucleus(c, end, y, 11 * s, 1, 1, 0);
    nucleus(c, x, y + 33 * s, 11 * s, 1, 1, 0);
    if (q) track(c, x, y - 10 * s, ex, ey, blue, s);
    glow(c, ex, ey, 26 * s, blue);
    sphere(c, ex, ey, 7 * s, blue, -1);
    label('Proton', w * 0.17, h * 0.13, coral);
    label('Electron', w * 0.76, h * 0.105, blue);
    label(q ? 'Hydrogen ion' : 'Hydrogen atom', x, h * 0.89, mint);
    return;
  }

  // The two energy settings share a depth axis. A proton slows and
  // leaves a denser trail near its endpoint. The envelope underneath
  // represents many protons, separate from the single animated track.
  const y = h * 0.36,
    base = h * 0.8;
  const length = (v === 1 ? 0.47 : 0.8) * w;
  const f = 1 - (1 - clamp(t / 0.91)) ** 1.65;
  const end = x0 + f * length;
  const n = v === 1 ? 31 : 50;
  line(c, x0, y, 0.92 * w, y, blue + '45');
  track(c, x0, y, end, y, coral, s);
  for (let i = 1; i <= n; i++) {
    const u = 1 - (1 - i / n) ** 1.7;
    if (u > f) break;
    const a = x0 + u * length;
    const b = Math.min(a + 8 * s, a + (f - u) * w);
    const dy = (i % 2 ? 1 : -1) * (8 + 31 * Math.sin(i * 7) ** 2);
    const py = y + dy * s * clamp((f - u) * 15);
    line(c, a, y, b, py, blue + '9c', 1.2 * s);
    disk(c, b, py, 1.8 * s, blue);
    disk(c, a, y, 1.65 * s, '#fff');
  }
  glow(c, end, y, 24 * s, coral);
  sphere(c, end, y, 7 * s, coral, 1);
  label('Proton in water', w / 2, h * 0.1, coral);
  line(c, x0, base, w * 0.93, base, pearl + 'b0');
  arrow(c, w * 0.93, base, 0, 7 * s, pearl);
  const curveY = (u) => {
    const height =
      (0.24 + 0.18 * u ** 2 + 0.63 * Math.exp(-(((u - 0.974) / 0.042) ** 2))) *
      (1 - clamp((u - 0.985) / 0.055));
    return base - height * 0.19 * h;
  };
  for (const active of [false, true]) {
    c.beginPath();
    const span = active ? length : (v === 1 ? 0.8 : 0.47) * w;
    for (let i = 0; i <= 140; i++) {
      const u = (i * 1.06) / 140;
      c.lineTo(x0 + u * span, curveY(u));
    }
    c.strokeStyle = active ? mint : pearl + '92';
    c.setLineDash(active ? [] : [4 * s, 4 * s]);
    c.lineWidth = (active ? 2 : 1.4) * s;
    c.stroke();
    if (active) {
      c.lineTo(x0, base);
      c.fillStyle = mint + '24';
      c.fill();
    }
  }
  line(c, end, y + 8 * s, end, curveY(f), coral + 'aa', 1.5 * s);
  glow(c, end, curveY(f), 13 * s, coral);
  disk(c, end, curveY(f), 4 * s, coral);
  label('Beam dose', w * 0.22, h * 0.62, mint);
  label('Depth', w * 0.84, h * 0.89);
});

const fragments = diagram(({ c, w, h, s, label }, t, v) => {
  if (v === 2) {
    label('Same speed in aluminum', w / 2, h * 0.09);
    const start = w * 0.29,
      end = start + 0.62 * w * t;
    // Relative density only. The display deliberately compresses the
    // large range of ionization densities into three visible tracks.
    for (const [name, row, count, z, a, color] of [
      ['Proton', 0.29, 9, 1, 1, coral],
      ['Alpha', 0.55, 23, 2, 4, gold],
      ['Iron-56', 0.81, 90, 26, 56, iris],
    ]) {
      const y = h * row;
      label(name, w * 0.126, y, color);
      track(c, start, y, end, y, color, s);
      for (let i = 0; i < count * t; i++) {
        const px = start + w * 0.62 * (i / count);
        const py = y + (i % 2 ? -1 : 1) * (4 + Math.sin(i * 4.1) ** 2 * 16) * s;
        line(c, px, y, px + s * 6, py, blue + '70', s);
        disk(c, px + s * 6, py, s * 1.6, blue);
      }
      nucleus(c, end, y, s * (a === 1 ? 8 : a === 4 ? 13 : 18), z, a, t * 2);
    }
    return;
  }
  const x = w * 0.445,
    y = h / 2;
  const hit = v === 0,
    q = clamp((t - 0.42) / 0.58);
  const beamY = hit ? y : y - s * 42;
  const end = w * 0.09 + (x - w * 0.09) * clamp(t / 0.42) + (hit ? 0.285 : 0.445) * w * q;
  const alY = y + (hit ? 28 * s * q : 15 * s);
  const alX = x + (hit ? 22 * s * q : 0);
  atomCloud(c, x, y, 78 * s);
  nucleus(c, alX, alY, 19 * s, 13, 27, 0.2 * t);
  track(c, w * 0.09, beamY, end, beamY, iris, s);
  for (let i = 1; i < 31; i++) {
    const px = w * (0.09 + (i / 31) * 0.8);
    if (px > end) break;
    const py = beamY + (i % 2 ? 1 : -1) * (4 + Math.sin(i * 15) ** 2 * 19) * s;
    line(c, px, beamY, px + s * 6, py, blue + '78', s);
    disk(c, px + s * 6, py, 1.6 * s, blue);
  }
  if (hit && q) {
    // One possible channel. Fe-56 → Mn-54 + p + n conserves charge
    // and nucleon count. The recoiling Al nucleus remains intact.
    const py = y - 0.19 * h * q,
      ny = y + 0.19 * h * q;
    glow(c, x, y, (12 + 69 * Math.exp(-q * 12)) * s, mint);
    track(c, x, y, end, py, coral, s * 0.6);
    sphere(c, end, py, 6.5 * s, coral, 1);
    c.setLineDash([4 * s, 5 * s]);
    line(c, x, y, end, ny, pearl + 'ce', 1.4 * s);
    c.setLineDash([]);
    sphere(c, end, ny, 6.5 * s, ivory);
    label('Proton', w * 0.89, h * 0.31, coral);
    label('Neutron', w * 0.89, h * 0.69, ivory);
    label('Mn-54', w * 0.89, h * 0.5, mint);
  }
  const split = hit && q > 0;
  nucleus(c, end, beamY, 24 * s, split ? 25 : 26, split ? 54 : 56, t * 1.5);
  label(split ? 'Fe-56  →  Mn-54 + p + n' : 'Iron-56', split ? w / 2 : w * 0.19, h * 0.13, iris);
  label('Aluminum', w * 0.39, h * 0.88, blue);
});

export const ions = [
  {
    id: 'protons',
    title: 'What is a proton?',
    short: 'Protons',
    body: 'A proton is a particle with one positive charge. Every atomic nucleus contains protons.',
    detail:
      'These are bare nuclei with no surrounding electrons. Neutrons add mass without changing the charge. The 56 in iron-56 counts protons and neutrons together. We sort them into rows of five so you can count them. The arrows show which way a nearby positive charge would be pushed.',
    refs: [
      ['DOE nuclei', 'https://www.energy.gov/science/doe-explainsnuclei'],
      ['EPA radiation basics', 'https://www.epa.gov/radiation/radiation-basics'],
      ['NIST iron isotopes', 'https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ele=Fe'],
      ['NASA heavy ions', 'https://osdr.nasa.gov/bio/repo/data/payloads/Heavy_Ion_HZE_Irradiation'],
    ],
    variants: ['Proton', 'Alpha', 'Iron-56'],
    caption: [
      'One proton forms the nucleus of hydrogen-1.',
      'An alpha particle is a helium-4 nucleus.',
      'Count 26 protons and 30 neutrons.',
    ],
    draw: identity,
  },
  {
    id: 'beams',
    title: 'How to make a beam',
    short: 'Beams',
    body: 'Accelerators use electric fields to speed up particles and magnets to steer them.',
    detail:
      'An ion source can supply protons by removing one electron from each hydrogen-1 atom. For an alpha beam, it strips both electrons from each helium-4 atom. Timed electric fields push the particles forward. Dots mark equal time steps. Crosses mark a magnetic field pointing into the screen.',
    refs: [
      ['CERN accelerators', 'https://home.cern/science/accelerators/how-accelerator-works'],
      ['NIST helium', 'https://physics.nist.gov/PhysRefData/Handbook/Tables/heliumtable1.htm'],
      ['Brookhaven ion beams', 'https://www.bnl.gov/nsrl/userguide/beam-ion-species-and-energies.php'],
    ],
    variants: ['Source', 'Boost', 'Steer'],
    caption: [
      'Remove one electron for protons, two for alphas.',
      'Equal time steps cover more distance.',
      'The path bends. Dot spacing stays constant.',
    ],
    draw: accelerator,
  },
  {
    id: 'alpha-sources',
    title: 'Inside an alpha source',
    short: 'Alpha decay',
    body: 'A nucleus in a solid source can emit an alpha particle, changing the element.',
    detail:
      'A sealed source holds radioactive material in a capsule or binds it into a solid. We zoom in on one decay. The alpha carries away two protons and two neutrons. The remaining nucleus recoils. Each isotope has its own decay rate.',
    refs: [
      ['IAEA sealed sources', 'https://www.iaea.org/sites/default/files/gc/gc56inf-3-att6_en.pdf'],
      ['EPA americium', 'https://semspub.epa.gov/work/HQ/176297.pdf'],
      [
        'EPA thorium series',
        'https://www.epa.gov/system/files/documents/2022-07/FinalRecommendations.pdf#page=117',
      ],
      ['Berkeley Lab polonium', 'https://abc.lbl.gov/wallchart/chapters/03/1.html'],
    ],
    variants: ['Am-241', 'Th-232', 'Po-210'],
    caption: decays.map(([parent, daughter]) => parent + ' becomes ' + daughter.toLowerCase() + '.'),
    before: (t) => t <= 0.23 && 'Count the protons and neutrons before decay.',
    draw: decay,
  },
  {
    id: 'stopping',
    title: 'Where the energy goes',
    short: 'Stopping',
    body: 'A proton loses energy as it knocks electrons loose.',
    detail:
      'A slowing proton generally leaves more energy per unit distance near the end of its path. Across a beam of similar protons this produces a dose maximum called the Bragg peak. The dashed line shows the other beam energy. Both curves are schematic.',
    refs: [
      ['Brookhaven Bragg curves', 'https://www.bnl.gov/nsrl/userguide/bragg-curves-and-peaks.php'],
      ['NIST stopping powers', 'https://physics.nist.gov/PhysRefData/Star/Text/intro.html'],
    ],
    variants: ['One atom', 'Lower energy', 'More energy'],
    caption: [
      'The departing electron leaves a positive ion behind.',
      'Dose peaks near the track’s end.',
      'More energy moves the peak deeper.',
    ],
    before: (t, v) =>
      v
        ? t < 0.48 && 'Track the proton’s depth on the curve.'
        : t < 0.45 && 'The electron is bound to hydrogen.',
    draw: stopping,
  },
  {
    id: 'fragments',
    title: 'When nuclei collide',
    short: 'Fragments',
    body: 'Fast ions can ionize aluminum or break apart in nuclear collisions.',
    detail:
      'At the same high speed in aluminum, alphas ionize more densely than protons. Bare iron nuclei leave even denser tracks. In one possible collision, iron-56 loses one proton and one neutron, leaving manganese-54. Angles and track densities are illustrative.',
    refs: [
      ['Brookhaven fragmentation', 'https://www.bnl.gov/nsrl/userguide/beam-fragmentation.php'],
      ['Brookhaven measurements', 'https://www.bnl.gov/nsrl/docs/pdf/Fragmentation_Physics.pdf'],
      [
        'Particle Data Group stopping power',
        'https://pdg.lbl.gov/2025/reviews/rpp2025-rev-passage-particles-matter.pdf',
      ],
    ],
    variants: ['Breakup', 'Pass', 'Compare'],
    caption: [
      'A proton and a neutron separate from iron.',
      'Iron can also pass intact while knocking electrons loose.',
      'Greater charge leaves denser ionization at the same speed.',
    ],
    before: (t, v) => v !== 2 && t <= 0.42 && 'Will the iron nucleus stay intact?',
    draw: fragments,
  },
];
