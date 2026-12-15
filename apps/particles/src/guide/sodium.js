// Orthographic view of an ideal, unreconstructed Na (001) face with the
// outward normal along +y in this scene (cubic axes interchangeable).
// Source for the 300 K spacing in the lesson's references.
export const cellPm = 428.8;
export const workEV = 2.46;
export function sodiumSites(nx, ny, nz) {
  const sites = [];
  // Half-cell coordinates. All three indices have the same parity.
  for (let i = 0; i <= 2 * nx; i++)
    for (let j = i % 2; j <= 2 * ny; j += 2)
      for (let k = i % 2; k <= 2 * nz; k += 2)
        sites.push({ x: (i - nx) / 2, y: (j - ny) / 2, z: (k - nz) / 2 });
  return sites;
}
export function photoemission(v) {
  if (v === 3) return null;
  const nm = v === 2 ? 440 : 660;
  const energyEV = 1239.841984 / nm;
  return {
    nm,
    photons: v === 1 ? 3 : 1,
    energyEV,
    workEV,
    maximumKineticEV: energyEV < workEV ? null : energyEV - workEV,
  };
}
const slab = sodiumSites(8, 2, 4),
  cell = sodiumSites(1, 1, 1);
const clamp = (x) => Math.max(0, Math.min(x, 1)),
  tau = Math.PI * 2;
const ruby = '#ff7669',
  azure = '#87adff',
  mint = '#81ffdb',
  white = '#eaf6ff',
  gold = '#ffd289';

// Render a reusable orthographic sphere impostor. Normals, key, rim,
// softbox reflections and grazing response are all in view coordinates.
// Equal-radius, nonintersecting spheres permit exact center-depth sorting.
let sprite;
function silver() {
  if (sprite) return sprite;
  const n = 192;
  sprite = document.createElement('canvas');
  sprite.width = sprite.height = n;
  const ctx = sprite.getContext('2d'),
    pixels = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const x = (2 * ((i % n) + 0.5)) / n - 1,
      y = 1 - (2 * (Math.floor(i / n) + 0.5)) / n;
    const r = Math.hypot(x, y);
    if (r > 1) continue;
    const z = Math.sqrt(1 - r * r);
    const sky = clamp(0.44 + 0.54 * y - 0.22 * x);
    const edge = (1 - z) ** 2;
    const key = Math.max(0, -0.38 * x + 0.52 * y + 0.765 * z);
    const strip = Math.exp(-((x + 0.39) ** 2 / 0.01 + (y - 0.44) ** 2 / 0.055));
    const rim = Math.exp(-((z - 0.32) ** 2 / 0.02)) * clamp(0.4 + x * 0.75 + y * 0.25);
    const v = 12 + 89 * sky ** 2 + 30 * key ** 2 + 82 * key ** 19 + 105 * strip + 53 * edge;
    pixels.data.set(
      [v + 30 * rim, v * 1.06 + 10 + 68 * rim, v * 1.1 + 26 + 105 * rim, 255 * clamp((n * (1 - r)) / 2)],
      i * 4,
    );
  }
  ctx.putImageData(pixels, 0, 0);
  return sprite;
}
export function sodium(c, w, h, t, v, view = {}) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0 } = view;
  const model = photoemission(v),
    single = !model;
  // In the unit-cell replay we start along a cube axis, then reveal the
  // body center between the two sets of corner sites.
  const u = clamp(t / 0.75),
    swing = u * u * (3 - 2 * u);
  const a = (single ? 0.33 * swing : 0.255) + yaw,
    b = (single ? 0.32 * swing : 0.445) + pitch;
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b);
  const fs = Math.max(14, Math.min(w / 27, h / 16, 28)),
    pad = fs * 0.9;
  const available = Math.max(1, h - fs * 5.25);
  // Keep the front corner clear of the energy scale, even at high pitch.
  const span = 4 * Math.abs(sa) + 2 * Math.abs(ca);
  const height = 2 * (0.98 + span * sb + cb + 0.35);

  const unit =
    zoom *
    (single ? Math.min(w / 2.25, available / 2.15) : Math.min(w / 10.3, available / Math.max(7.2, height)));
  const cx = w / 2 + panX,
    cy = h / 2 + panY + (single ? 0 : 0.98 * unit + 0.1 * fs);
  function project({ x, y, z }) {
    const front = z * ca - x * sa;
    return {
      x: cx + unit * (x * ca + z * sa),
      y: cy + unit * (front * sb - y * cb),
      depth: y * sb + front * cb,
    };
  }
  function line(points, color, width, opacity = 1) {
    c.globalAlpha = clamp(opacity);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(points[0].x, points[0].y);
    for (const p of points.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
    c.globalAlpha = 1;
  }
  function glow({ x, y }, r, color, opacity) {
    c.globalAlpha = clamp(opacity);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(0.24, color + '88');
    g.addColorStop(1, color + '00');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
    c.globalAlpha = 1;
  }
  function label(text, x, y, color, align = 'left', size = fs) {
    c.font = '600 ' + size + 'px system-ui';
    c.textBaseline = 'middle';
    c.textAlign = align;
    c.lineWidth = 4;
    c.strokeStyle = '#08121dee';
    c.strokeText(text, x, y);
    c.fillStyle = color;
    c.fillText(text, x, y);
  }
  c.save();
  c.lineCap = 'round';
  c.imageSmoothingQuality = 'high';
  const sites = single ? cell : slab,
    light = v === 2 ? azure : ruby;
  const radius = unit * (single ? 0.125 : 0.323);
  const center = project({ x: 0, y: 0, z: 0 });
  glow(center, unit * (single ? 1.34 : 5), '#286c94', 0.43);
  if (single) {
    for (const p of cell)
      for (const q of cell) {
        const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
        if (d === 1 && p.x + p.y + p.z < q.x + q.y + q.z)
          line([project(p), project(q)], '#8bb5d1', fs * 0.1, 0.85);
        if (p.x === 0 && d > 0) {
          c.setLineDash([fs * 0.23, fs * 0.33]);
          line([center, project(q)], mint, fs * 0.092, 0.45 + 0.4 * Math.cos(t * tau));
          c.setLineDash([]);
        }
      }
  }
  const geom = sites.map((p) => ({ ...project(p), site: p })).sort((p, q) => p.depth - q.depth);
  for (const p of geom) {
    const { site } = p;
    const special = single && site.x === 0;
    const r = radius;
    if (special) glow(p, 3 * r, mint, 0.6);
    c.drawImage(silver(), p.x - r, p.y - r, 2 * r, 2 * r);
    // Attenuate buried sites without showing rear atoms through a nearer sphere.
    const intensity = single ? 0.88 + 0.12 * p.depth : 0.65 + 0.041 * p.depth + 0.18 * site.y;
    c.fillStyle = '#041428';
    c.globalAlpha = clamp(1 - intensity);
    c.beginPath();
    c.arc(p.x, p.y, r, 0, tau);
    c.fill();
    c.globalAlpha = 1;
    if (special) {
      c.strokeStyle = mint;
      c.lineWidth = fs * 0.09;
      c.stroke();
    }
  }
  if (single) {
    label('Sodium', pad, pad, white);
    label('Body-centered cubic', w - pad, pad, mint, 'right');
    label('Cube edge   ' + cellPm + ' pm', w / 2, h - pad, gold, 'center');
    c.restore();
    return;
  }
  // The optical directions stay in the plane facing the viewer. Rotating the
  // specimen under this plane changes its azimuth. The wave and travel times
  // illustrate a single-photon process, with no implied scale or quantum yield.
  const impact = 0.45;
  const count = model.photons;
  for (let i = 0; i < count; i++) {
    const offset = i - (count - 1) / 2;
    const target = project({ x: offset * ca, y: 1.36, z: offset * sa });
    const delay = i * 0.072;
    if (t < delay) continue;
    const arrival = impact + delay;
    const f = clamp((t - delay) / impact);
    const start = { x: target.x - 2.7 * unit, y: cy - 4.24 * unit };
    const dx = target.x - start.x,
      dy = target.y - start.y,
      len = Math.hypot(dx, dy);
    const at = (u) => ({ x: start.x + u * dx, y: start.y + u * dy });
    const d = Math.max(0, t - arrival);
    const flash = t >= arrival ? Math.exp(-d * 11) : 0;
    const head = at(f);
    line([start, head], light, fs * 0.5, 0.08);
    line([start, head], light, fs * 0.085, 0.6);
    const wave = [];
    for (let k = 0; k <= 104; k++) {
      const u = k / 104;
      const amp =
        0.162 * unit * clamp(f * 4) * Math.sin(Math.PI * u) * Math.sin(tau * (v === 2 ? 6 : 4) * (u - 1) * f);
      const p = at(u * f);
      wave.push({ x: p.x - (dy * amp) / len, y: p.y + (dx * amp) / len });
    }
    line(wave, light, fs * 0.33, 0.18);
    line(wave, light, fs * 0.107, 0.94);
    glow(head, unit * (0.8 + flash), light, 0.65 + 0.35 * flash);
    glow(head, unit * 0.22, white, 0.94);
    if (t >= arrival) {
      glow(target, unit * 2, light, flash * 0.85);
      if (v === 2) {
        const k = d / (1 - arrival);
        const electron = { x: target.x + unit * 3.07 * k, y: target.y - unit * 2.87 * k };
        line([target, electron], mint, fs * 0.61, 0.12);
        line([target, electron], mint, fs * 0.098, 0.97);
        glow(electron, unit * 0.63, mint, 0.95);
        glow(electron, unit * 0.22, white, 1);
        c.fillStyle = white;
        c.beginPath();
        c.arc(electron.x, electron.y, Math.max(fs * 0.18, 0.075 * unit), 0, tau);
        c.fill();
      }
    }
  }
  label(model.nm + ' nm', pad, pad, light);
  label(model.energyEV.toFixed(2) + ' eV' + (v === 1 ? ' each' : ''), pad, pad + 1.3 * fs, white);
  label(v === 2 ? 'Electron' : 'No emission', w - pad, pad, v === 2 ? mint : white, 'right');
  label(
    v === 2
      ? '≤ ' + model.maximumKineticEV.toFixed(2) + ' eV'
      : (model.workEV - model.energyEV).toFixed(2) + ' eV short',
    w - pad,
    pad + 1.3 * fs,
    v === 2 ? white : gold,
    'right',
  );
  // The threshold belongs to the surface. Keep its marker fixed when the
  // photon energy changes and highlight the excess in the electron color.
  const width = Math.min(w - 2 * pad, fs * 22);
  const mark = (energy) => ({ x: (w - width) / 2 + (width * energy) / 3.5, y: h - pad - 1.22 * fs });
  const threshold = mark(workEV);
  line([mark(0), mark(3.5)], '#394857', fs * 0.24);
  line([mark(0), mark(Math.min(workEV, model.energyEV))], light, fs * 0.24);
  if (model.maximumKineticEV !== null) line([threshold, mark(model.energyEV)], mint, fs * 0.24);
  line(
    [
      { ...threshold, y: threshold.y - 0.32 * fs },
      { ...threshold, y: threshold.y + 0.32 * fs },
    ],
    gold,
    fs * 0.139,
  );
  label('Sodium  ·  ' + workEV + ' eV to escape', w / 2, h - pad, gold, 'center');
  c.restore();
}
