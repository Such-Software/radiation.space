import { response, spoken, percent, shares, fmtEnergy, sweepSources } from '../sweep.js';
const markers = [0, 0.3, 0.416, 0.68, 0.92];
export const wafer = {
  id: 'silicon',
  title: 'Light through silicon',
  short: 'Silicon',
  body: 'Whether light crosses silicon depends on its energy.',
  variants: ['Infrared', 'Visible', 'UV', 'X-ray', 'Gamma'],
  position: (i) => markers[i],
  duration: 22000,
  caption: [
    'Half pass through. Most others reflect.',
    'Most visible photons here are absorbed.',
    'Most ultraviolet (UV) here reflects. The rest barely enters.',
    'About 9 in 10 interact in this wafer.',
    'Over 99% cross without interacting.',
  ],
  detail:
    'At one attenuation length (1/e), about 37% of the direct beam remains inside silicon. The model includes internal reflections below 1 keV. From 1 keV, scattering counts as an interaction. The energy axis expands visible light.',
  refs: sweepSources,
  reading(t) {
    const r = response(t);
    return spoken(r) + ', attenuation length ' + attenuationLength(r);
  },
  draw: (c, w, h, t) => drawWafer(c, w, h, t, response(t), true),
  message(t) {
    const i = markers.findIndex((x) => Math.abs(t - x) < 1e-6);
    if (i >= 0) return this.caption[i];
    const r = response(t);
    if (t >= 0.56)
      return r.transmitted > 0.5
        ? 'Most photons cross without interacting.'
        : 'An interaction can scatter or absorb a photon.';
    if (r.transmitted > 0.5) return 'More than half of the light gets through.';
    if (r.absorbed > 0.5) return 'Most light is absorbed inside silicon.';
    if (r.reflected > 0.5) return 'Most light reflects toward the source.';
    return 'Light divides between reflection, absorption and transmission.';
  },
};
// Single-pass e-folding depth in bulk silicon, after entry. Optical
// reflection losses are applied separately in the population readout.
export function attenuationLength(r) {
  const um = 1 / r.alphaPerUm;
  if (!Number.isFinite(um)) return '∞';
  const [scale, unit] =
    um < 1
      ? [1e-3, 'nm']
      : um < 1000
        ? [1, 'µm']
        : um < 1e4
          ? [1e3, 'mm']
          : um < 1e6
            ? [1e4, 'cm']
            : [1e6, 'm'];
  return Number((um / scale).toPrecision(3)) + ' ' + unit;
}
let cache;
function curve(thicknessUm) {
  if (cache?.thicknessUm !== thicknessUm)
    cache = { thicknessUm, rows: Array.from({ length: 301 }, (_, i) => response(i / 300, thicknessUm)) };
  return cache.rows;
}
export function drawWafer(c, w, h, t, r, showLength = false) {
  const fs = Math.max(14, Math.min(w / 25, h / 18, 35)),
    pad = Math.max(20, 0.067 * w);
  function label(str, x, y, color = '#e4f2ff', size = 1, align = 'center') {
    c.font = '600 ' + Math.max(15, fs * size) + 'px system-ui';
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(str, x, y);
  }
  function line(x, y, u, v, color, width = 1) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function fill(vertices, color, stroke) {
    c.beginPath();
    vertices.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = color;
    c.fill();
    if (stroke) {
      c.lineWidth = 1;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }
  const xray = 'interaction' in r,
    readings = shares(r),
    amber = '#ffd079',
    mint = '#73f6d2',
    blue = '#a6bbff';
  label(fmtEnergy(r.energyEv), pad, h * 0.065, '#f1f8ff', 1.18, 'left');
  label((w > 520 ? 'Silicon ' : 'Si ') + r.thicknessUm + ' µm', w - pad, h * 0.065, '#b9d7ed', 1, 'right');
  // The standalone silicon lab already reports this length in its results.
  if (showLength) label('1/e  ' + attenuationLength(r), w * 0.48, h * 0.065, amber, 0.95);
  const a = w * 0.395,
    b = w * 0.605,
    y = h * 0.34,
    H = h * 0.165,
    dx = 0.078 * w,
    dy = -0.042 * h;
  const g = c.createLinearGradient(a, y - H, b, y + H);
  g.addColorStop(0, '#6985a2');
  g.addColorStop(0.18, '#263d58');
  g.addColorStop(0.62, '#101f36');
  g.addColorStop(1, '#506384');
  const cap = c.createLinearGradient(a, y - H, b + dx, y - H + dy);
  for (const [u, tone] of [
    [0, '#84bedc'],
    [0.21, '#376483'],
    [0.49, '#84adbc'],
    [0.58, '#daeafa'],
    [0.66, '#a1bbda'],
    [1, '#294768'],
  ])
    cap.addColorStop(u, tone);
  fill(
    [
      [a, y - H],
      [a + dx, y - H + dy],
      [b + dx, y - H + dy],
      [b, y - H],
    ],
    cap,
    '#b6d6ef',
  );
  fill(
    [
      [b, y - H],
      [b + dx, y - H + dy],
      [b + dx, y + H + dy],
      [b, y + H],
    ],
    '#1b314a',
    '#718caf',
  );
  fill(
    [
      [a, y - H],
      [b, y - H],
      [b, y + H],
      [a, y + H],
    ],
    g,
    '#96b3cb',
  );
  // A faint profile shows the surviving direct beam on the first pass.
  // Retain the sharp entrance edge even for sub-pixel UV attenuation.
  const depth = r.alphaPerUm * r.thicknessUm;
  const profile = c.createLinearGradient(a, 0, b, 0);
  for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
    const pos = Math.min(1, 5 / depth) * fraction;
    profile.addColorStop(pos, 'rgba(255,196,95,' + 0.27 * Math.exp(-depth * pos) + ')');
  }
  profile.addColorStop(1, 'rgba(255,196,95,' + 0.27 * Math.exp(-depth) + ')');
  c.fillStyle = profile;
  c.fillRect(a, y - H, b - a, H * 2);
  if (depth >= 1) {
    const marker = a + (b - a) / depth;
    line(marker, y - H, marker, y + H, amber + 'ba', 1.5);
    fill(
      [
        [marker - 4, y - H - 4],
        [marker + 4, y - H - 4],
        [marker, y - H + 2],
      ],
      amber,
    );
  }
  for (let i = 1; i < 12; i++)
    line(a + ((b - a) * i) / 12, y - H, a + ((b - a) * i) / 12, y + H, '#c4edff13');
  for (let j = 0; j <= 6; j++) {
    const X = a + (dx * j) / 6,
      Y = y - H + (dy * j) / 6;
    line(X, Y, X + b - a, Y, '#b9f2ff50');
  }
  for (let j = 0; j <= 10; j++) {
    const X = a + ((b - a) * j) / 10;
    line(X, y - H, X + dx, y - H + dy, '#b9f2ff55');
  }
  c.shadowColor = '#86def4';
  c.shadowBlur = fs * 0.55;
  line(a, y - H, a, y + H, '#aaecff', fs * 0.1);
  c.shadowBlur = 0;
  function beam(x0, x1, Y, color, phase) {
    const dir = Math.sign(x1 - x0),
      s = fs * 0.3;
    if (!dir) return;
    const x = x0 + (x1 - x0) * (phase % 1);
    line(x0, Y, x1, Y, color + '65', fs * 0.065);
    c.shadowBlur = fs * 0.5;
    c.shadowColor = color;
    line(x, Y, x - dir * Math.min(Math.abs(x - x0), w * 0.047), Y, color, fs * 0.12);
    fill(
      [
        [x, Y],
        [x - dir * s, Y - s * 0.54],
        [x - dir * s, Y + s * 0.54],
      ],
      color,
    );
    c.shadowBlur = 0;
  }
  const n = Math.max(9, Math.min(31, Math.floor((H * 2) / (fs * 0.57)))) | 1;
  for (let i = 0; i < n; i++) {
    const q = (((i * ((n - 1) / 2)) % n) + 0.5) / n,
      Y = y + 1.78 * H * ((i + 0.5) / n - 0.5),
      phase = t * 15 + i * 0.618;
    const back = !xray && q < r.reflected;
    const through = q > 1 - r.transmitted;
    beam(pad, a, Y, '#d8eeff', phase);
    if (back) {
      beam(a, pad, Y + H / n, blue, phase + 0.5);
      continue;
    }
    if (through) {
      beam(a, w - pad, Y, mint, phase + 0.24);
      continue;
    }
    // Illustrate the first absorption pass with conditional exponential
    // depth quantiles. Optical paths do not resolve internal bounces.
    const fraction = (i * 0.381966 + 0.51) % 1;
    const end = a + (b - a) * (depth === 0 ? fraction : -Math.log1p(-fraction * -Math.expm1(-depth)) / depth);
    beam(a, end, Y, amber, phase + 0.13);
    c.shadowColor = amber;
    c.shadowBlur = fs * 0.6;
    c.fillStyle = amber;
    c.beginPath();
    c.arc(end, Y, fs * 0.125, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
  }
  readings.forEach(([name, v, color], i) => {
    const x = (w * (i + 0.5)) / readings.length;
    label(name, x, 0.568 * h, color);
    label(percent(v), x, 0.65 * h, '#edf5ff', 1.07);
  });
  // Transmission curve provides context for the moving probe.
  const axis = Math.max(46, 3.45 * fs),
    top = 0.74 * h,
    base = 0.892 * h,
    px = (u) => axis + u * (w - pad - axis),
    py = (f) => base - (base - top) * f;
  label('100%', axis - fs * 0.45, top, mint, 0.88, 'right');
  label('0%', axis - fs * 0.45, base, mint, 0.88, 'right');
  line(axis, top, w - pad, top, '#72ceb844');
  line(axis, base, w - pad, base, '#72ceb844');
  const rows = curve(r.thicknessUm);
  for (const [lo, hi] of [
    [0, 167],
    [168, 300],
  ]) {
    c.beginPath();
    for (let i = lo; i <= hi; i++) c.lineTo(px(i / 300), py(rows[i].transmitted));
    c.strokeStyle = mint;
    c.lineWidth = 2;
    c.stroke();
    c.lineTo(px(hi / 300), base);
    c.lineTo(px(lo / 300), base);
    c.closePath();
    c.fillStyle = '#66ebc326';
    c.fill();
  }
  for (const [u, text] of [
    [0, '0.1 eV'],
    [0.2, '1 eV'],
    [0.56, '1 keV'],
    [1, '10 MeV'],
  ]) {
    line(px(u), top, px(u), base, '#b5cede55');
    if (u === 0.2 && w < 345) continue;
    label(text, px(u), Math.min(0.951 * h, h - 10), '#ccdbeb', 0.9, u === 1 ? 'right' : 'center');
  }
  const x = px(t);
  line(x, top - 4, x, base + 4, '#effaff', 1.4);
  c.beginPath();
  c.arc(x, py(r.transmitted), fs * 0.25, 0, Math.PI * 2);
  c.fillStyle = mint;
  c.fill();
}

export function probePosition(canvas, x) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    fs = Math.max(14, Math.min(w / 25, h / 18, 35)),
    axis = Math.max(46, 3.45 * fs);
  return Math.max(0, Math.min(1, (x - axis) / (w - Math.max(20, 0.067 * w) - axis)));
}
