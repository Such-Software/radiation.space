// Draw a classical plane-wave mode and compare its one- and two-slit
// detection patterns. This is a field diagram, not a photon's trajectory.
import { say } from './readout.js';
import { drawEraser } from './photon-eraser.js';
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

// At the screen y = ±34 mm. With L in meters, y/L in mrad and the
// slit dimensions in µm, the path difference is in nm.
export const standard = Object.freeze({ width: 10, spacing: 75, distance: 1 });
export const screenRadius = 34;
export function pitch({ nm, spacing, distance }) {
  return (nm * distance) / spacing;
}
export const maskRadius = 75 / (2 * 0.22);
const sinc = (x) => (x === 0 ? 1 : Math.sin(x) / x);
const envelope = (mrad, nm, width) => sinc((Math.PI * width * mrad) / nm);
const phaseOffset = (mrad, nm, spacing) => (Math.PI * spacing * mrad) / nm;
const clamp = (x) => Math.max(0, Math.min(1, x));
function ease(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}

// With orthogonal path tags, add intensities. For identical slits this
// gives the single-slit envelope after normalizing to its central peak.
export function intensity(mrad, nm, two, { width, spacing } = standard) {
  return (envelope(mrad, nm, width) * (two ? Math.cos(phaseOffset(mrad, nm, spacing)) : 1)) ** 2;
}

// A transverse slice through a uniformly lit, long slit. Each edge gives
// a Fresnel integral F(u) = ∫₀ᵘ exp(iπs²/2) ds. Tabulate both quadratures
// once so moving the wavelength slider need not integrate every pixel.
// https://farside.ph.utexas.edu/teaching/315/Waveshtml/node101.html
const resolution = 2048;
let fresnel;
function edge(u, component) {
  const index = Math.abs(u) * resolution;
  const i = Math.floor(index);
  const values = fresnel[component];
  if (i < values.length - 1) {
    const v = values[i] + (index - i) * (values[i + 1] - values[i]);
    return u < 0 ? -v : v;
  }
  // Far off axis in the last few columns both edges approach
  // ±1/2. Keep the oscillating terms or their difference vanishes.
  // https://dlmf.nist.gov/7.12#ii
  const phase = (Math.PI / 2) * u * u;
  const f = 1 / (Math.PI * u),
    g = (f * f) / u;
  const sin = Math.sin(phase),
    cos = Math.cos(phase);
  return Math.sign(u) * 0.5 + (component === 0 ? f * sin - g * cos : -f * cos - g * sin);
}
function buildFresnel() {
  const length = 32 * resolution + 1;
  const re = new Float64Array(length),
    im = new Float64Array(length);
  for (let i = 1; i < length; i++) {
    const a = (Math.PI / 2) * ((i - 0.5) / resolution) ** 2;
    re[i] = re[i - 1] + Math.cos(a) / resolution;
    im[i] = im[i - 1] + Math.sin(a) / resolution;
  }
  return [re, im];
}

const cycles = (nm) => (7 * 532) / nm;
// x compresses propagation distance from the mask to the far field.
// The visible half-width starts at 170 µm and opens to the detector.
// Normalize each distance for legibility. Remove the common wavefront
// curvature due to this expanding window and slow the optical carrier.
// Neither adjustment changes the relative phase of the two apertures.
export function slitField(x, y, nm, two, optics = standard, center = 0) {
  const { width: slitWidth, spacing, distance } = optics;
  const gap = two ? spacing / 2 : 0;
  const slope = screenRadius / (distance * 1000);
  const carrier = tau * cycles(nm) * x;
  if (x === 0) {
    const open = Math.abs(Math.abs(y * maskRadius - center) - gap) <= slitWidth / 2;
    return [open ? (two ? 0.5 : 1) : 0, 0];
  }
  if (x === 1) {
    const direction = (y * screenRadius) / distance;
    const a = envelope(direction, nm, slitWidth) * (two ? Math.cos(phaseOffset(direction, nm, spacing)) : 1);
    const phase = carrier - (tau * center * direction) / nm;
    return [a * Math.cos(phase), a * Math.sin(phase)];
  }
  fresnel ??= buildFresnel();
  const z = ((maskRadius / slope) * x) / (1 - x);
  const lambda = nm / 1000;
  const Y = (center === 0 ? Math.abs(y) : y) * Math.hypot(maskRadius, slope * z) - center;
  const scale = Math.sqrt(2 / (lambda * z));
  const width = slitWidth * scale;
  const a = (Y - gap) * scale - width / 2;
  const b = (Y + gap) * scale - width / 2;
  function quadrature(component) {
    const first = edge(a + width, component) - edge(a, component);
    if (!two) return first;
    return (first + edge(b + width, component) - edge(b, component)) / 2;
  }
  const re = quadrature(0),
    im = quadrature(1);
  const phase = carrier - (Math.PI * (y * slope) ** 2 * z) / lambda;
  const norm = Math.min(width, Math.SQRT2);
  const cos = Math.cos(phase) / norm,
    sin = Math.sin(phase) / norm;
  return [re * cos - im * sin, re * sin + im * cos];
}

// For single and tagged openings, compute both halves for the upper
// aperture. The lower aperture has the same profile reflected vertically.
let field;
function waveMap(nm, two, color, phase, optics, path, pulse, maskZoom = 1) {
  const asymmetric = path === 'upper' || path === 'lower' || path === 'marked';
  const w = 368,
    h = 640,
    size = w * h,
    rows = asymmetric ? h : h / 2;
  if (!field) {
    const surface = document.createElement('canvas');
    surface.width = w;
    surface.height = h;
    const ctx = surface.getContext('2d');
    field = {
      surface,
      ctx,
      image: ctx.createImageData(w, h),
      re: new Float32Array(size),
      im: new Float32Array(size),
      base: new Float32Array(size),
    };
  }
  const { surface, ctx, image, re, im, base } = field;
  const pixels = image.data;
  const key = [nm, two, optics.width, optics.spacing, optics.distance, asymmetric, maskZoom].join('/');
  if (field.key !== key) {
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    for (let row = 0, i = 0; row < rows; row++) {
      for (let col = 0; col < w; col++, i++) {
        const x = col / (w - 1);
        // Magnify the mask in the small apparatus view. Return to the full
        // detector range before the analyzer, preserving the slit phases.
        const zoom = maskZoom + (1 - maskZoom) * ease(x);
        const [a, b] = slitField(
          x,
          ((2 * (row + 0.5)) / h - 1) / zoom,
          nm,
          two,
          optics,
          asymmetric ? -optics.spacing / 2 : 0,
        );
        // Lift the weaker, separated wavefronts close to the slits and
        // compress the brightness range. Only the graph uses a linear scale.
        const gain = two ? 1 + 0.77 * (1 - ease(col / (w * 0.46))) : 1;
        re[i] = gain * a;
        im[i] = gain * b;
        const level = Math.min(1, re[i] ** 2 + im[i] ** 2);
        base[i] = 106 * Math.pow(level, 0.72);
        for (let k = 0; k < 3; k++)
          pixels[4 * i + k] = rgb[k] + (255 - rgb[k]) * (asymmetric ? 0.12 : level * 0.32);
      }
    }
    field.key = key;
  }
  const cos = Math.cos(phase),
    sin = Math.sin(phase);
  function light(i) {
    const crest = Math.max(0, re[i] * cos + im[i] * sin);
    return base[i] + 153 * crest * crest;
  }
  for (let row = 0; row < rows; row++) {
    const mirror = (h - 1 - row) * w;
    for (let col = 0; col < w; col++) {
      const i = row * w + col;
      pixels[4 * i + 3] =
        path === 'marked'
          ? (light(i) + light(mirror + col)) / 2
          : path === 'lower'
            ? light(mirror + col)
            : light(i);
    }
  }
  for (let row = 0; row < h - rows; row++)
    pixels.copyWithin(4 * w * (h - 1 - row), 4 * w * row, 4 * w * (row + 1));
  ctx.putImageData(image, 0, 0);
  if (pulse !== null) {
    // Illustrate a pulse crossing the whole aperture. A localized point
    // first appears at detection, never as a track through one opening.
    const front = pulse * w;
    const shade = ctx.createLinearGradient(front - w * 0.3, 0, front + w * 0.3, 0);
    for (const [offset, opacity] of [
      [0, 0.12],
      [0.5, 1],
      [1, 0.12],
    ])
      shade.addColorStop(offset, 'rgba(0,0,0,' + opacity + ')');
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  return surface;
}

// Freeze two equal-scale predictions for comparison. waveMap reuses a
// single working canvas, so keep the before/after frames separate.
let comparison;
function predictions(bench, color) {
  const before = bench.axes
    ? { ...bench, axes: bench.before, path: bench.path === 'marked' ? 'both' : 'marked' }
    : { ...standard, spacing: 80, nm: bench.nm, path: 'both' };
  const key = [
    bench.nm,
    bench.spacing,
    bench.distance,
    bench.path,
    bench.axes?.upper,
    bench.axes?.lower,
    bench.before?.upper,
  ].join('/');
  if (comparison?.key !== key) {
    const frames = [before, bench].map((optics) => {
      const { nm, path } = optics;
      const wave = waveMap(nm, path === 'both', color, 0, optics, path, null);
      const surface = document.createElement('canvas');
      surface.width = wave.width;
      surface.height = wave.height;
      const ctx = surface.getContext('2d');
      ctx.drawImage(wave, 0, 0);
      // Keep the detector separate from the oscillating fields.
      const detector = document.createElement('canvas');
      detector.width = 1;
      detector.height = wave.height;
      const sensor = detector.getContext('2d');
      sensor.fillStyle = color;
      for (let i = 0; i < detector.height; i++) {
        const angle = (screenRadius * ((2 * i + 1) / detector.height - 1)) / optics.distance;
        sensor.globalAlpha = intensity(angle, nm, path === 'both', optics);
        sensor.fillRect(0, i, 1, 1);
      }
      return { surface, detector };
    });
    comparison = { key, frames };
  }
  return [before, bench].map((optics, i) => ({ optics, ...comparison.frames[i] }));
}

// Hits are uniform across each row of the face-on detector.
export const events = 2200;
let cache;
export function arrivals(nm, two, optics = standard, seed = 93) {
  const key = [nm, two, optics.width, optics.spacing, optics.distance, seed].join('/');
  if (cache?.key === key) return cache.points;
  const angle = screenRadius / optics.distance;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const points = [];
  while (points.length < events) {
    const u = rand();
    if (rand() < intensity(angle * (2 * u - 1), nm, two, optics)) points.push([rand(), u]);
  }
  cache = { key, points };
  return points;
}
// Both exposures reach the same total for comparison. The expected rate
// is the derivative of the continuous count, before rounding to hits.
// Use a logarithmic display range so the first fronts remain visible.
export const exposureSeconds = 21;
export function exposure(t) {
  const start = 0.16,
    power = 3.5,
    baseline = 8;
  const ramp = clamp((t - start) / (1 - start));
  const extra = events - 1 - baseline;
  const peak = (extra * power) / (1 - start);
  const rate = baseline + peak * ramp ** (power - 1);
  const count = 1 + Math.floor(baseline * clamp(t) + extra * ramp ** power);
  const brightness = 0.3 + 0.7 * (Math.log(rate / baseline) / Math.log(1 + peak / baseline));
  return { count, rate: rate / exposureSeconds, brightness };
}

export function hitCount(t) {
  return exposure(t).count;
}

export function waveStrength(t) {
  const amplitude = 1 + ease((t - 0.17) / 0.07);
  return { amplitude, intensity: amplitude ** 2 };
}

function cue(t, v, { energyEV, hz }) {
  const e = energyEV.toFixed(2) + ' eV';
  if (v === 1) {
    if (t < 0.21) return [e + ' per hit', 'Each dot marks one absorption.'];
    if (t < 0.5) return ['Brighter beam', 'More hits, same energy per hit.'];
    if (t < 0.7) return ['Diffraction', 'Light spreads beyond the slit.'];
    return ['One slit', 'Most hits cluster near the center.'];
  }
  if (v === 2) {
    if (t < 0.2) return ['Two slits', 'Waves from the two slits overlap.'];
    if (t < 0.43) return ['Constructive interference', 'Crests add to make a bright band.'];
    if (t < 0.66) return ['Destructive interference', 'A crest and a trough cancel.'];
    if (t < 0.81) return ['Brighter beam', 'More hits in the same bands.'];
    return ['Wave–particle duality', 'Single hits build a wave pattern.'];
  }
  if (t < 0.17) return ['Field amplitude', 'Peak strength, measured from zero.'];
  if (t < 0.36) return ['A brighter beam', 'More photons, same energy each.'];
  if (t < 0.56) return ['Wavelength', 'Measure from crest to crest.'];
  if (t < 0.78) return ['Frequency', (hz / 1e12).toFixed(1) + ' trillion cycles per second.'];
  return [e + ' per photon', 'One photon, one hit on the sensor.'];
}

export function fieldReading(t, v, nm = 532) {
  const { hz, energyEV } = lightProperties(nm);
  const { count: counts, rate } = exposure(t);
  const strength = waveStrength(t);
  const [title, note] = cue(t, v, { energyEV, hz });
  // Energy and slit count are already spoken with the instrument readings.
  const heading =
    title.startsWith(energyEV.toFixed(2) + ' eV') || title === 'One slit' || title === 'Two slits'
      ? ''
      : title + '. ';
  const description = v
    ? (v === 1 ? 'One slit' : 'Two slits') +
      ', photon detector, about ' +
      rate.toFixed(1) +
      ' hits per second, ' +
      counts +
      (counts === 1 ? ' detection' : ' detections')
    : t < 0.36
      ? strength.amplitude.toFixed(1) +
        ' times the initial field amplitude, ' +
        strength.intensity.toFixed(1) +
        ' times the intensity'
      : t < 0.78
        ? 'In vacuum, frequency equals light speed divided by wavelength'
        : 'Photon energy equals Planck’s constant times frequency';
  return (
    nm +
    ' nm, ' +
    (hz / 1e12).toFixed(1) +
    ' THz, ' +
    energyEV.toFixed(2) +
    ' eV per photon. ' +
    heading +
    note +
    ' ' +
    description
  );
}

// One layout for painting and dragging the mask, including after resize.
export function maskLayout(w, h, spacing) {
  const fs = Math.max(16, Math.min(26, w / 24, h / 16));
  const labelY = Math.min(h * 0.16, Math.max(fs * 0.8, h * 0.057) + 2 * fs);
  const keyY = Math.max(h * 0.749, Math.max(h * 0.838, h - 3.6 * fs) - 2 * fs);
  const top = Math.min(h * 0.232, labelY + 1.26 * fs);
  const height = keyY - Math.min(h * 0.059, fs * 1.23) - top;
  const mid = top + height / 2;
  const scale = height / (4 * maskRadius);
  return {
    top,
    height,
    mid,
    scale,
    barrier: w * 0.163,
    upper: mid - spacing * scale,
    lower: mid + spacing * scale,
  };
}
// The eraser uses one fixed wavelength and mask. A turn changes only
// the relative amplitudes passed by the third polarizer.
function eraserProfiles(bench) {
  const profile = (two) =>
    Float64Array.from({ length: resolution }, (_, j) =>
      intensity((screenRadius * ((2 * j + 1) / resolution - 1)) / bench.distance, bench.nm, two, bench),
    );
  // The slit fields upstream of the analyzer stay fixed as it rotates.
  // Copy the shared waveMap surface before another activity reuses it.
  const color = lightProperties(bench.nm).color;
  const zoom = 2;
  const wave = waveMap(bench.nm, false, color, 0, bench, 'marked', null, zoom);
  const incident = document.createElement('canvas');
  incident.width = wave.width;
  incident.height = wave.height;
  incident.getContext('2d').drawImage(wave, 0, 0);
  return {
    single: profile(false),
    matched: profile(true),
    color,
    incident,
    slitOffset: (zoom * bench.spacing) / (4 * maskRadius),
  };
}
export function photonField(ctx, w, h, t, v, view = {}) {
  const bench = view.bench;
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
  const gold = '#ffdb94';
  const header = Math.max(fs * 0.8, h * 0.057);
  const left = 0.045 * w,
    right = w - left;
  const labelY = Math.min(h * 0.16, header + 2 * fs);
  const titleY = v ? Math.max(h * 0.838, h - 3.6 * fs) : Math.min(h * 0.838, h * 0.68 + fs * 3.2);
  const noteY = Math.min(h - 0.9 * fs, titleY + 1.75 * fs);
  const keyY = Math.max(h * 0.749, titleY - 2 * fs);
  function dot(x, y, r, tone) {
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }
  // The active explanation stays in the same two-line space by the drawing.
  const [title, note] = bench?.caption ?? cue(t, v, { energyEV, hz });
  text(title, w / 2, titleY, bench?.won ? '#85f4d0' : gold, 'center', Math.min(1.22, w / (13 * fs)));
  text(note, w / 2, noteY, white, 'center', Math.min(1.06, Math.max(1, w / (20 * fs))));
  if (bench?.angle !== undefined) {
    bench.profiles ??= eraserProfiles(bench);
    drawEraser(ctx, w, h, bench, bench.profiles, text, fs);
    ctx.restore();
    return;
  }
  if (bench?.compare) {
    const frames = predictions(bench, color);
    const top = header + 1.28 * fs;
    const height = keyY - 1.1 * fs - top;
    const mid = top + height / 2;
    const turn = ease(bench.turn ?? 1);
    const mix = bench.path === 'both' ? Math.sin((turn * Math.PI) / 2) : Math.cos((turn * Math.PI) / 2);
    // Fade the two endpoint illustrations as the filter turns. For the
    // normalized detector, visibility V gives a coherent weight 2V/(1+V).
    const coherent = (2 * mix) / (1 + mix);
    for (const [i, { optics }] of frames.entries()) {
      const x = w * (i ? 0.54 : 0.04);
      const width = 0.42 * w;
      const barrier = x + width * 0.08;
      const screen = x + width * 0.655;
      const face = x + width - screen;
      const halfGap = (height * optics.spacing) / (4 * maskRadius);
      const gap = Math.min(halfGap * 0.7, Math.max(fs * 0.28, (height * optics.width) / (4 * maskRadius)));
      const center = x + width / 2;
      text(i ? 'Now' : 'Before', center, header, i ? '#85f4d0' : ink);
      const label = optics.axes
        ? optics.path === 'marked'
          ? 'Crossed'
          : 'Matched'
        : pitch(optics).toFixed(2) + ' mm';
      text(label, center, keyY, i ? gold : ink);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(screen, top, face, height, fs * 0.32);
      ctx.fillStyle = '#04111a';
      ctx.fill();
      ctx.clip();
      const amount = !i ? 0 : optics.path === 'both' ? coherent : 1 - coherent;
      for (const [k, frame] of frames.entries()) {
        ctx.globalAlpha = k ? amount : 1 - amount;
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(frame.detector, screen, top, face, height);
      }
      ctx.restore();
      ctx.strokeStyle = i ? '#85f4d0' : '#8fb5d6';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.save();
      for (const [k, frame] of frames.entries()) {
        ctx.globalAlpha = k ? amount : 1 - amount;
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(frame.surface, barrier, top, screen - barrier - 2, height);
      }
      ctx.restore();
      for (const [a, b] of [
        [top, mid - halfGap - gap],
        [mid - halfGap + gap, mid + halfGap - gap],
        [mid + halfGap + gap, top + height],
      ])
        line(barrier, a, barrier, b, ink, fs * 0.24);
      if (optics.axes) {
        for (const [slit, sign] of [
          ['upper', -1],
          ['lower', 1],
        ]) {
          const y = mid + sign * halfGap;
          const current = optics.axes[slit] === 'horizontal' ? 1 : 0;
          const rotated = i && optics.axes[slit] !== bench.before[slit];
          const u = rotated ? (current ? turn : 1 - turn) : current;
          const tone = u > 0.5 ? blue : gold;
          const r = Math.min(fs * 0.6, halfGap * 0.87);
          const dx = Math.sin((u * Math.PI) / 2) * r * 0.64,
            dy = Math.cos((u * Math.PI) / 2) * r * 0.64;
          dot(barrier, y, r, '#08131f');
          ctx.strokeStyle = tone;
          ctx.lineWidth = rotated ? 2.5 : 1.5;
          ctx.stroke();
          line(barrier - dx, y - dy, barrier + dx, y + dy, tone, 2.6);
        }
      } else {
        const offset = (height * pitch(optics)) / (2 * screenRadius);
        const end = screen + face * 0.81;
        line(end, mid - offset, end, mid, gold, 2);
        for (const y of [mid - offset, mid]) line(screen + face * 0.18, y, end + 3, y, gold, 2);
      }
    }
    text('→', w / 2, mid, ink, 'center', 1.24);
    ctx.restore();
    return;
  }
  // The three names fit side by side from about 28 letters of width; below that the units do.
  const named = (name) => (w > 28 * fs ? name + ' ' : '');
  text(say(named('Wavelength'), 'λ  ') + nm + ' nm', left, header, color, 'left');
  text(say(named('Frequency'), 'ν  ') + (hz / 1e12).toFixed(1) + ' THz', w / 2, header, ink);
  text(say(named('Energy'), '') + energyEV.toFixed(2) + ' eV', right, header, white, 'right');
  if (!v) {
    // Separate projections retain the common phase at every x. A skewed
    // projection folds back on itself at high amplitude or short λ.
    const mid = h * 0.343,
      magnetic = h * 0.563,
      span = w * 0.75;
    const wavelength = (span * nm) / 1780;
    const strength = waveStrength(t);
    const amplitude = (Math.min(h * 0.088, w * 0.11) * strength.amplitude) / 2;
    const measuring = t >= 0.36 && t < 0.56;
    const counting = t >= 0.56 && t < 0.78;

    // Pause at adjacent crests for the ruler. Outside the pause the phase
    // velocity is independent of wavelength. Both fields stay in phase.
    const travel = span * 3.65 * (Math.min(t - 0.36, 0) + Math.max(t - 0.56, 0));
    const phase = (x) => -Math.cos((tau * (x - w / 2 - travel)) / wavelength);
    const e = [],
      b = [];
    const start = (w - span) / 2,
      end = w - start;
    const halo = Math.round(16 * strength.amplitude).toString(16);
    for (const [axis, tone, name] of [
      [mid, color, 'E'],
      [magnetic, blue, 'B'],
    ]) {
      glow(ctx, w / 2, axis, 0.45 * span, tone, halo);
      text(name, w * 0.049, axis, tone);
      line(w * 0.096, axis, w * 0.948, axis, tone + '88', 1.3);
      path(
        [
          [w * 0.948 - fs * 0.4, axis - fs * 0.22],
          [w * 0.948, axis],
          [w * 0.948 - fs * 0.4, axis + fs * 0.22],
        ],
        tone,
        2,
      );
    }
    for (let i = 0; i <= 288; i++) {
      const x = start + (span * i) / 288,
        d = amplitude * phase(x);
      const E = [x, mid - d],
        B = [x, magnetic - d];
      e.push(E);
      b.push(B);
      if (i % 4 === 0) {
        line(x, magnetic, ...B, blue + '58', fs * 0.065);
        line(x, mid, ...E, color + '66', fs * 0.073);
      }
    }
    for (const [data, tone] of [
      [b, blue],
      [e, color],
    ]) {
      path(data, tone + '15', fs * 0.76);
      path(data, tone + '40', fs * 0.32);
      path(data, tone, fs * 0.134);
      path(data, white + 'd8', fs * 0.04);
    }
    text('E  Electric field', w * 0.264, h * 0.719, color);
    text('B  Magnetic field', w * 0.735, h * 0.719, blue);
    text('⊥', w * 0.487, h * 0.719, ink);
    const y = measuring ? Math.min(h * 0.159, mid - amplitude - 1.3 * fs) : h * 0.159,
      peak = mid - amplitude;
    if (t < 0.36) {
      const x = w * 0.098;
      ctx.setLineDash([4, 5]);
      line(x, peak, end, peak, gold + '9a', 1.2);
      ctx.setLineDash([]);
      line(x, peak, x, mid, gold, 2.2);
      for (const a of [peak, mid]) line(x - fs * 0.23, a, x + fs * 0.23, a, gold, 2.2);
      const factor = (n) => n.toFixed(n % 1 === 0 ? 0 : 1) + '×';
      text(
        factor(strength.amplitude) + ' amplitude   ·   ' + factor(strength.intensity) + ' intensity',
        w / 2,
        y,
        white,
      );
    } else if (measuring) {
      const a = w / 2 - wavelength / 2,
        b = a + wavelength;
      path(
        [
          [a, peak],
          [a, y + fs * 0.8],
          [b, y + fs * 0.8],
          [b, peak],
        ],
        gold,
        1.8,
      );
      for (const x of [a, b]) {
        glow(ctx, x, peak, fs * 0.85, gold, 'a1');
        dot(x, peak, fs * 0.21, white);
      }
      // Trace one spatial period while the field is still.
      const fraction = ease((t - 0.36) / 0.19);
      const scanX = a + fraction * wavelength;
      const scanY = mid - amplitude * phase(scanX);
      line(scanX, y + fs * 0.8, scanX, scanY, gold + '82', 1.4);
      glow(ctx, scanX, scanY, fs, gold, '99');
      dot(scanX, scanY, fs * 0.21, gold);
      text(say('Wavelength ', 'λ = ') + nm + ' nm', w / 2, y, gold);
    } else if (counting) {
      const x = w / 2,
        d = phase(x);
      line(x, magnetic + amplitude, x, peak, gold + 'ca', 1.8);
      glow(ctx, x, magnetic - amplitude * d, fs, blue, 'cb');
      dot(x, magnetic - amplitude * d, fs * 0.21, white);
      glow(ctx, x, mid - amplitude * d, fs * (1 + 0.5 * d), gold, 'cb');
      dot(x, mid - amplitude * d, fs * 0.28, gold);
      dot(x, mid - amplitude * d, fs * 0.15, white);
      const n = Math.floor(travel / wavelength + 0.5);
      text('ν = c/λ   ·   ' + n + (n === 1 ? ' crest' : ' crests') + ' passed', x, y, gold);
    } else {
      text('E = hν = hc/λ', w / 2, y, gold, 'center', 1.2);
      const x = w * 0.95;
      line(x, peak, x, mid + amplitude, blue + '68', fs * 0.48);
      line(x, peak, x, mid + amplitude, ink, fs * 0.13);
      const pulse = Math.exp(-((t - 0.835) ** 2) / 0.00046);
      glow(ctx, x, mid, fs * (0.85 + 1.3 * pulse), color, 'ef');
      dot(x, mid, fs * 0.26, white);
    }
  } else {
    const optics = bench ?? standard;
    const { width: slitWidth, spacing, distance } = optics;
    const mode = bench?.path ?? (v === 2 ? 'both' : 'center');
    const two = mode === 'both';
    const angle = screenRadius / distance;
    const { top, height, mid, barrier, upper, lower, scale } = maskLayout(w, h, spacing);
    const preview = bench?.preview && !bench.running && !bench.count && bench.pulse === null;
    const panel = w * 0.574,
      panelW = w * 0.23;
    const slits =
      mode === 'center'
        ? [mid]
        : mode === 'closed'
          ? []
          : mode === 'upper'
            ? [upper]
            : mode === 'lower'
              ? [lower]
              : [upper, lower];
    const r = Math.min(w, h);
    const { count, brightness, rate } = bench ?? exposure(t);
    const narrow = w < 23 * fs;
    text(
      slits.length === 2 ? '2 slits' : slits.length === 1 ? '1 slit' : 'Shut',
      narrow ? w * 0.108 : barrier,
      labelY,
      ink,
    );
    text(preview ? 'Prediction' : 'Photon detector', narrow ? w * 0.75 : panel + panelW * 0.5, labelY, ink);
    const pulse = bench?.pulse ?? null;
    const rateText =
      pulse !== null
        ? 'In flight'
        : bench
          ? bench.running
            ? rate + say(' hits per s', ' hits/s')
            : mode === 'closed'
              ? 'Blocked'
              : 'Paused'
          : '≈ ' + (rate < 10 ? rate.toFixed(1) : Math.round(rate)) + say(' hits per s', ' hits/s');
    text(rateText, w * (narrow ? 0.367 : 0.389), labelY, color);
    const phase = bench ? bench.phase : (tau * t * 22 * 532) / nm;
    const wavelength = (panel - barrier) / cycles(nm);
    ctx.save();
    const front = pulse === null ? null : (pulse * panel - barrier) / (panel - barrier);
    const power = (x) =>
      pulse === null ? brightness : 0.14 + 0.86 * Math.exp(-(((x - pulse * panel) / (0.09 * w)) ** 2));
    ctx.globalAlpha *= pulse === null ? brightness : 1;
    if (slits.length)
      ctx.drawImage(
        waveMap(nm, two, color, phase, optics, mode, front),
        barrier,
        top,
        panel - barrier,
        height,
      );
    // Flat incoming fronts have the same propagation speed as the
    // outgoing carrier at the center of either opening.
    for (let x = barrier - wavelength * (1 - ((phase / tau) % 1)); x > left * 0.45; x -= wavelength) {
      ctx.globalAlpha = power(x);
      line(x, top + height * 0.04, x, top + height * 0.96, color + '23', fs * 0.36);
      line(x, top + height * 0.04, x, top + height * 0.96, color + 'b8', fs * 0.105);
    }
    ctx.globalAlpha = power(barrier);
    for (const y of slits) glow(ctx, barrier, y, fs * 1.3, color, 'bf');
    ctx.restore();
    const opening = Math.min(spacing * scale * 0.66, Math.max(fs * 0.23, scale * slitWidth));
    let start = top;
    for (const y of slits) {
      if (start < y - opening - fs * 0.155)
        line(barrier, start, barrier, y - opening - fs * 0.155, ink, fs * 0.31);
      start = y + opening + fs * 0.155;
    }
    line(barrier, start, barrier, top + height, ink, fs * 0.31);
    if (bench) {
      for (const y of [upper, lower]) {
        const sign = y < mid ? -1 : 1;
        const handle = y + sign * (opening + fs * 0.6);
        const tone = slits.includes(y) ? gold : ink;
        if (bench.adjustable)
          path(
            [
              [barrier - fs * 0.28, handle + sign * fs * 0.18],
              [barrier, handle],
              [barrier + fs * 0.28, handle + sign * fs * 0.18],
            ],
            tone,
            2,
          );
        if (bench.axes || mode === 'marked') {
          const x = barrier + fs * 0.68;
          const axis = bench.axes?.[y === upper ? 'upper' : 'lower'];
          const vertical = axis ? axis === 'vertical' : y === upper;
          const accent = vertical ? gold : blue;
          dot(x, y, fs * 0.5, '#08131f');
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.3;
          ctx.stroke();
          if (vertical) line(x, y - fs * 0.29, x, y + fs * 0.29, accent, 2.5);
          else line(x - fs * 0.29, y, x + fs * 0.29, y, accent, 2.5);
        }
      }
    }
    const profile = [];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(panel, top, panelW, height, fs * 0.4);
    ctx.fillStyle = '#040d17';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#82a9ceaa';
    ctx.stroke();
    ctx.clip();
    // Show the predicted distribution before a trial. Switch to individual
    // hits as soon as the user fires, without inventing a single detection.
    if (preview) {
      const rows = Math.ceil(height * ctx.getTransform().d);
      ctx.fillStyle = color;
      for (let i = 0; i < rows; i++) {
        const direction = angle * ((2 * (i + 0.5)) / rows - 1);
        ctx.globalAlpha = 0.86 * intensity(direction, nm, two, optics);
        ctx.fillRect(panel, top + (height * i) / rows, panelW, height / rows);
      }
      ctx.globalAlpha = 1;
    }
    const points = count ? arrivals(nm, two, optics, bench?.seed) : [];
    const radius = Math.max(0.72, Math.min(r * 0.0029, Math.sqrt(panelW * height) * 0.007));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = color + 'ce';
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const [x, y] = points[i];
      const px = panel + panelW * x,
        py = top + height * y;
      ctx.moveTo(px + radius, py);
      ctx.arc(px, py, radius, 0, tau);
    }
    ctx.fill();
    if (count && count < events && (!bench || bench.flash > 0)) {
      const [hx, hy] = points[count - 1];
      const px = panel + panelW * hx,
        py = top + height * hy;
      if (bench) {
        ctx.globalAlpha *= bench.flash;
        ctx.beginPath();
        ctx.arc(px, py, fs * (1.45 - bench.flash), 0, tau);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      glow(ctx, px, py, fs * (count < 10 ? 1.38 : 0.7), color, 'd9');
      dot(px, py, count < 10 ? fs * 0.22 : radius * 1.9, white);
    }
    ctx.restore();
    const axis = w * 0.826;
    for (let i = 0; i <= 320; i++) {
      const u = i / 320,
        y = top + u * height;
      const x = axis + (slits.length ? w * 0.15 * intensity(angle * (u * 2 - 1), nm, two, optics) : 0);
      profile.push([x, y]);
      if (i % 3 === 0) line(axis, y, x, y, color + '4a', 1);
    }
    path(profile, color, fs * 0.11);
    line(axis, top, axis, top + height, ink + '67');

    if (bench?.last === 'fire' && count) {
      const [px, u] = points[count - 1],
        y = top + u * height,
        x = panel + panelW * px;
      ctx.setLineDash([3, 4]);
      line(x, y, axis + w * 0.15 * intensity(angle * (2 * u - 1), nm, two, optics), y, gold, 1.5);
      ctx.setLineDash([]);
      dot(x, y, Math.max(radius * 1.8, fs * 0.15), gold);
      dot(x, y, fs * 0.08, white);
    } else if (bench && two && !bench.axes) {
      // Tick the predicted fringe pitch on the same physical scale as the sensor.
      const offset = (height * nm) / (2 * angle * spacing),
        x = panel + panelW * 0.9;
      if (offset < height * 0.49) {
        ctx.setLineDash([3, 4]);
        for (const y of [mid, mid - offset]) line(panel, y, x, y, gold + 'a8');
        ctx.setLineDash([]);
        for (const y of [mid, mid - offset]) line(x - fs * 0.21, y, x + fs * 0.21, y, gold, 2);
        line(x, mid - offset, x, mid, gold, 1.8);
      }
    }
    const adding = !bench && two && t >= 0.2 && t < 0.43,
      cancelling = !bench && two && t >= 0.43 && t < 0.66;
    if (adding || cancelling) {
      const target = cancelling ? nm / (2 * spacing) : 0;
      const y = mid - (target * height) / (2 * angle);
      ctx.setLineDash([fs * 0.24, fs * 0.21]);
      line(panel - fs * 0.64, y, axis + w * 0.15 * intensity(target, nm, true), y, gold, 1.6);
      ctx.setLineDash([]);
      dot(panel - fs * 0.64, y, fs * 0.15, gold);
      dot(axis + w * 0.15 * intensity(target, nm, true), y, fs * 0.15, gold);
      // At the selected row, add the two field contributions before
      // squaring. Half a cycle of offset gives an identically flat sum.
      const unit = Math.min(0.085 * w, 2.6 * fs),
        x = w * 0.454;
      for (let i = 0; i < 3; i++) {
        const start = x + (i - 1) * 1.65 * unit - unit * 0.5;
        const samples = [];
        for (let j = 0; j <= 48; j++) {
          const u = j / 48;
          const a = Math.sin(tau * u - phase),
            b = adding ? a : -a;
          samples.push([start + unit * u, keyY - fs * 0.24 * (i === 0 ? a : i === 1 ? b : a + b)]);
        }
        path(samples, i === 2 ? gold : color, 1.9);
        if (i < 2) text(i ? '=' : '+', start + 1.325 * unit, keyY, ink);
      }
    }
    const hits = count.toLocaleString('en-US') + (count === 1 ? ' hit' : ' hits');
    text(hits, left, keyY, ink, 'left');
    if (bench?.axes) text(two ? 'Matched' : 'Different', w * 0.474, keyY, gold);
    else if (bench && two) text('≈ ' + pitch(bench).toFixed(2) + ' mm', w * 0.474, keyY, gold);
    text('Probability', right, keyY, color, 'right');
  }
  ctx.restore();
}
