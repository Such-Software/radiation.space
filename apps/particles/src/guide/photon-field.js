// Draw a classical plane-wave mode and compare its one- and two-slit
// detection patterns. This is a field diagram, not a photon's trajectory.
import { glow } from '../material.js';
const tau = Math.PI * 2;
export const hEV = 4.135667696923859e-15;
const c = 299792458;
export const hcEVnm = hEV * c * 1e9;
const palette = [
  [400, '#aa7aff'],
  [440, '#789dff'],
  [490, '#4bddff'],
  [528, '#55f394'],
  [575, '#ffda61'],
  [600, '#ffac58'],
  [660, '#ff6a64'],
  [700, '#ff515a'],
];

// Display hues are an aid to comparison, not a colorimetric conversion.
export function lightProperties(nm) {
  if (!(nm >= 400 && nm <= 700))
    throw new RangeError('Visible light requires a wavelength from 400 to 700 nm.');
  const hz = (c * 1e9) / nm;
  const index = Math.max(
    1,
    palette.findIndex(([wave]) => nm <= wave),
  );
  const [low, a] = palette[index - 1],
    [high, b] = palette[index];
  const color =
    '#' +
    [1, 3, 5]
      .map((i) => {
        const u = parseInt(a.slice(i, i + 2), 16),
          v = parseInt(b.slice(i, i + 2), 16);
        return Math.round(u + ((v - u) * (nm - low)) / (high - low))
          .toString(16)
          .padStart(2, '0');
      })
      .join('');
  return { nm, hz, energyEV: hz * hEV, color };
}

// Far field, uniform coherent illumination, small-angle approximation.
// Orthogonal coordinate is uniform over the finite detector height.
// θ is measured in mrad, slit width 10 µm, center spacing 75 µm.
export function intensity(mrad, nm, two) {
  const x = (Math.PI * mrad) / nm;
  const envelope = x === 0 ? 1 : Math.sin(10 * x) / (10 * x);
  return envelope ** 2 * (two ? Math.cos(75 * x) ** 2 : 1);
}
const events = 2200;
const angle = 34;
let cache;
function arrivals(nm, two) {
  if (cache?.nm === nm && cache.two === two) return cache.points;
  let seed = 93;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const points = [];
  while (points.length < events) {
    const u = rand();
    if (rand() < intensity(angle * (2 * u - 1), nm, two)) points.push([rand(), u]);
  }
  cache = { nm, two, points };
  return points;
}
export function hitCount(t) {
  return Math.floor(1 + (events - 1) * t ** 3.6);
}
export function fieldReading(t, v, nm = 532) {
  const { hz, energyEV } = lightProperties(nm);
  return (
    nm +
    ' nm, ' +
    (hz / 1e12).toFixed(1) +
    ' THz, ' +
    energyEV.toFixed(2) +
    ' eV per photon' +
    (v ? ', ' + hitCount(t) + (hitCount(t) === 1 ? ' detection' : ' detections') : '')
  );
}

export function photonField(ctx, w, h, t, v, view = {}) {
  const nm = view.control ?? 532;
  const { hz, energyEV, color } = lightProperties(Number(nm));
  const fs = Math.max(16, Math.min(26, w / 24, h / 16));
  const white = '#edfbff',
    blue = '#83bcff',
    ink = '#b7d2ed';
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.textBaseline = 'middle';
  function text(s, x, y, tone = white, align = 'center', factor = 1) {
    ctx.font = '600 ' + fs * factor + 'px "IBM Plex Sans",sans-serif';
    ctx.textAlign = align;
    ctx.strokeStyle = '#07121ee0';
    ctx.lineWidth = fs * 0.21;
    ctx.strokeText(s, x, y);
    ctx.fillStyle = tone;
    ctx.fillText(s, x, y);
  }
  function line(x, y, x2, y2, tone, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = width;
    ctx.strokeStyle = tone;
    ctx.stroke();
  }
  function path(points, tone, width) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineWidth = width;
    ctx.strokeStyle = tone;
    ctx.stroke();
  }
  const header = Math.max(fs * 0.8, h * 0.06);
  const left = 0.055 * w,
    right = 0.945 * w;
  text('λ  ' + nm + ' nm', left, header, color, 'left');
  text('ν  ' + (hz / 1e12).toFixed(1) + ' THz', w / 2, header, ink);
  text('E  ' + energyEV.toFixed(2) + ' eV', right, header, white, 'right');
  if (!v) {
    const mid = h * 0.48,
      span = 0.8 * w,
      wavelength = (span * nm) / 1900;
    const amplitude = Math.min(h * 0.195, w * 0.19);
    // Both components are in phase. Draw the magnetic axis foreshortened.
    // The phase velocity (on this fixed length scale) is independent of λ.
    const phase = (u) => Math.cos(((u - 0.5 - t * 1.75) * tau * span) / wavelength);
    const e = [],
      b = [];
    glow(ctx, w * 0.5, mid, span * 0.53, color, '2d');
    line(w * 0.072, mid, w * 0.94, mid, ink + '9c', 1.4);
    path(
      [
        [w * 0.94 - fs * 0.45, mid - fs * 0.3],
        [w * 0.94, mid],
        [w * 0.94 - fs * 0.45, mid + fs * 0.3],
      ],
      ink,
      2,
    );
    for (let i = 0; i <= 288; i++) {
      const u = i / 288,
        x = w * 0.1 + span * u,
        d = amplitude * phase(u);
      const E = [x, mid - d],
        B = [x - d * 0.44, mid + d * 0.43];
      b.push(B);
      e.push(E);
      if (i % 4 === 0) {
        line(x, mid, ...B, blue + '66', fs * 0.068);
        line(x, mid, ...E, color + '79', fs * 0.071);
      }
    }
    for (const [data, tone] of [
      [b, blue],
      [e, color],
    ]) {
      path(data, tone + '13', fs * 0.74);
      path(data, tone + '36', fs * 0.34);
      path(data, tone, fs * 0.14);
      path(data, white + 'cc', fs * 0.037);
    }
    // The bracket always spans one full spatial period.
    const xl = w * 0.5 - wavelength * 0.5,
      xr = xl + wavelength;
    path(
      [
        [xl, h * 0.237],
        [xl, h * 0.2],
        [xr, h * 0.2],
        [xr, h * 0.237],
      ],
      ink,
      1.6,
    );
    text('λ', w * 0.5, h * 0.2, white);
    const ly = h * 0.765;
    text('Electric field', w * 0.28, ly, color);
    text('Magnetic field', w * 0.72, ly, blue);
    text('E = hν = hc/λ', w * 0.5, h * 0.914, white, 'center', 1.32);
  } else {
    const two = v === 2;
    const top = h * 0.235,
      height = h * 0.545,
      mid = top + height / 2;
    const barrier = w * 0.216,
      panel = w * 0.475,
      panelW = w * 0.27;
    const slits = two ? [mid - height * 0.112, mid + height * 0.112] : [mid];
    const r = Math.min(w, h);
    const count = hitCount(t);
    text(two ? '2 slits' : '1 slit', barrier, h * 0.16, ink);
    text('Detector', panel + panelW * 0.5, h * 0.16, ink);
    // The optical schematic ends at a face-on view of the sensor.
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, panel - left - 6, height);
    ctx.clip();
    glow(ctx, barrier, mid, w * 0.25, color, '31');
    const pitch = (nm / 532) * w * 0.043;
    const phase = ((t * 11 * 532) / nm) % 1;
    for (let x = barrier - (1 - phase) * pitch; x > 0; x -= pitch)
      line(x, top + 0.03 * height, x, top + 0.97 * height, color + '99', fs * 0.099);
    for (const y of slits) {
      glow(ctx, barrier, y, fs * 1.2, color, '88');
      for (let rad = phase * pitch; rad < Math.hypot(w * 0.28, height * 0.7); rad += pitch) {
        ctx.beginPath();
        ctx.arc(barrier, y, rad, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.strokeStyle = color + '7e';
        ctx.lineWidth = fs * 0.086;
        ctx.stroke();
      }
    }
    ctx.restore();
    let start = top;
    for (const y of slits) {
      line(barrier, start, barrier, y - height * 0.044, ink, fs * 0.33);
      start = y + height * 0.044;
    }
    line(barrier, start, barrier, top + height, ink, fs * 0.33);
    const profile = [];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(panel, top, panelW, height, fs * 0.45);
    ctx.strokeStyle = '#769dbc98';
    ctx.fillStyle = '#050d17';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.clip();
    const points = arrivals(nm, two);
    const radius = Math.max(0.85, r * 0.00255);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = color + 'ba';
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const [x, y] = points[i];
      const px = panel + panelW * x,
        py = top + height * y;
      ctx.moveTo(px + radius, py);
      ctx.arc(px, py, radius, 0, tau);
    }
    ctx.fill();
    for (let i = Math.max(0, count - 5); i < count; i++) {
      const [x, y] = points[i];
      const px = panel + panelW * x,
        py = top + height * y;
      glow(ctx, px, py, fs * 0.84, color, 'ac');
      ctx.fillStyle = white;
      ctx.beginPath();
      ctx.arc(px, py, 2 * radius, 0, tau);
      ctx.fill();
    }
    ctx.restore();
    const axis = w * 0.78;
    for (let i = 0; i <= 320; i++) {
      const u = i / 320,
        y = top + u * height;
      const x = axis + w * 0.157 * intensity(angle * (u * 2 - 1), nm, two);
      profile.push([x, y]);
      if (i % 3 === 0) line(axis, y, x, y, color + '4a', 1);
    }
    path(profile, color, fs * 0.105);
    line(axis, top, axis, top + height, ink + '65');
    text(count.toLocaleString('en-US') + (count === 1 ? ' hit' : ' hits'), left, h * 0.895, white, 'left');
    text('Probability', right, h * 0.895, color, 'right');
  }
  ctx.restore();
}
