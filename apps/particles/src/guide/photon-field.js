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

// Far-field, small-angle model for coherent illumination. A slit 10 µm
// wide sets the envelope. The centers of the two slits are 75 µm apart.
// With angle in mrad, the resulting path difference is in nm.
const slitWidth = 10,
  spacing = 75,
  angle = 34;
const sinc = (x) => (x === 0 ? 1 : Math.sin(x) / x);
const envelope = (mrad, nm) => sinc((Math.PI * slitWidth * mrad) / nm);
const phaseOffset = (mrad, nm) => (Math.PI * spacing * mrad) / nm;
const clamp = (x) => Math.max(0, Math.min(1, x));
function ease(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}

export function intensity(mrad, nm, two) {
  return (envelope(mrad, nm) * (two ? Math.cos(phaseOffset(mrad, nm)) : 1)) ** 2;
}

// Side view with compressed distances. Near the openings, draw spreading
// circular fronts. Ease their relative phase and envelope into the far-field
// solution at the sensor. Along its face x=1, y=-1..1 maps to ±34 mrad.
// The returned cosine and sine components rotate together during playback.
const halfGap = 0.22,
  axialScale = 0.86;
const cycles = (nm) => (spacing * angle * axialScale ** 2) / (2 * halfGap * nm);
export function slitField(x, y, nm, two) {
  const gap = two ? halfGap : 0;
  const a = Math.hypot(x * axialScale, y + gap);
  const b = Math.hypot(x * axialScale, y - gap);
  const mean = (a + b) / (2 * axialScale);
  const far = ease((x - 0.18) / 0.82);
  // Near the slits (a-b) = 4*y*gap/(a+b). Use the sum to avoid
  // subtracting two nearly equal optical paths on the center line.
  const offset = two ? phaseOffset(angle * y, nm) / (mean * (1 - far) + far) : 0;
  const phase = tau * cycles(nm) * mean;
  const spread = 1 - 0.91 * (1 - x) ** 3;
  const top = envelope((angle * (y + gap * (1 - far))) / spread, nm);
  const bottom = envelope((angle * (y - gap * (1 - far))) / spread, nm);
  return [
    (top * Math.cos(phase + offset) + bottom * Math.cos(phase - offset)) / 2,
    (top * Math.sin(phase + offset) + bottom * Math.sin(phase - offset)) / 2,
  ];
}

// Equal slit illumination makes the field symmetric about the center.
// Cache one half and mirror it when painting. The same buffers serve the
// whole slider, and only the crest phase changes during playback.
let field;
function waveMap(nm, two, color, phase) {
  const w = 320,
    h = 512,
    half = (w * h) / 2;
  if (!field) {
    const surface = document.createElement('canvas');
    surface.width = w;
    surface.height = h;
    const ctx = surface.getContext('2d');
    field = {
      surface,
      ctx,
      image: ctx.createImageData(w, h),
      re: new Float32Array(half),
      im: new Float32Array(half),
      base: new Float32Array(half),
    };
  }
  const { surface, ctx, image, re, im, base } = field;
  const pixels = image.data;
  if (field.nm !== nm || field.two !== two) {
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    for (let row = 0, i = 0; row < h / 2; row++) {
      for (let col = 0; col < w; col++, i++) {
        const [a, b] = slitField(col / (w - 1), (2 * (row + 0.5)) / h - 1, nm, two);
        // Lift the weaker, separated wavefronts close to the slits and
        // compress the brightness range. Only the graph uses a linear scale.
        const gain = two ? 1 + 0.8 * (1 - ease(col / (w * 0.64))) : 1;
        re[i] = gain * a;
        im[i] = gain * b;
        const level = Math.min(1, re[i] ** 2 + im[i] ** 2);
        base[i] = 90 * Math.sqrt(level);
        for (let k = 0; k < 3; k++) pixels[4 * i + k] = rgb[k] + (255 - rgb[k]) * level * 0.32;
      }
    }
    field.nm = nm;
    field.two = two;
  }
  const cos = Math.cos(phase),
    sin = Math.sin(phase);
  for (let i = 0; i < half; i++) {
    const crest = Math.max(0, re[i] * cos + im[i] * sin);
    pixels[4 * i + 3] = base[i] + 165 * crest * crest * crest;
  }
  for (let row = 0; row < h / 2; row++)
    pixels.copyWithin(4 * w * (h - 1 - row), 4 * w * row, 4 * w * (row + 1));
  ctx.putImageData(image, 0, 0);
  return surface;
}

// Hits are uniform across each row of the face-on detector.
const events = 2200;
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
// Start slowly enough to follow single events before compressing the
// exposure. Both slit settings collect the same total for comparison.
export function hitCount(t) {
  const early = 1 + Math.floor(27 * clamp((t - 0.1) / 0.9));
  return early + Math.floor((events - 28) * clamp((t - 0.24) / 0.76) ** 3.5);
}

export function waveStrength(t) {
  const amplitude = 1 + ease((t - 0.17) / 0.07);
  return { amplitude, intensity: amplitude ** 2 };
}

function cue(t, v, { energyEV, hz }) {
  const e = energyEV.toFixed(2) + ' eV';
  if (v === 1) {
    if (t < 0.21) return [e + ' per hit', 'Each dot marks one absorption.'];
    if (t < 0.45) return ['Counting photons', 'One photon adds one count.'];
    if (t < 0.7) return ['Diffraction', 'Light spreads beyond the slit.'];
    return ['One slit', 'Most hits cluster near the center.'];
  }
  if (v === 2) {
    if (t < 0.2) return ['Two slits', 'Waves from the two slits overlap.'];
    if (t < 0.43) return ['Constructive interference', 'Crests add to make a bright band.'];
    if (t < 0.66) return ['Destructive interference', 'A crest and a trough cancel.'];
    if (t < 0.81) return ['Interference', 'Bright bands predict more hits.'];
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
  const counts = hitCount(t);
  const strength = waveStrength(t);
  const [title, note] = cue(t, v, { energyEV, hz });
  // Energy and slit count are already spoken with the instrument readings.
  const heading =
    title.startsWith(energyEV.toFixed(2) + ' eV') || title === 'One slit' || title === 'Two slits'
      ? ''
      : title + '. ';
  const description = v
    ? (v === 1 ? 'One slit' : 'Two slits') +
      ', photon detector, ' +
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
  const [title, note] = cue(t, v, { energyEV, hz });
  text(title, w / 2, titleY, gold, 'center', Math.min(1.22, w / (13 * fs)));
  text(note, w / 2, noteY, white, 'center', Math.min(1.06, Math.max(1, w / (20 * fs))));
  text('λ  ' + nm + ' nm', left, header, color, 'left');
  text('ν  ' + (hz / 1e12).toFixed(1) + ' THz', w / 2, header, ink);
  text('E  ' + energyEV.toFixed(2) + ' eV', right, header, white, 'right');
  if (!v) {
    const mid = h * 0.434,
      span = w * 0.79;
    const wavelength = (span * nm) / 1780;
    const strength = waveStrength(t);
    const amplitude = (Math.min(h * 0.167, w * 0.168) * strength.amplitude) / 2;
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
    glow(ctx, w / 2, mid, 0.55 * span, color, Math.round(25 + 20 * (strength.amplitude - 1)).toString(16));
    line(w * 0.05, mid, w * 0.956, mid, ink + '9c', 1.45);
    path(
      [
        [w * 0.956 - fs * 0.42, mid - fs * 0.24],
        [w * 0.956, mid],
        [w * 0.956 - fs * 0.42, mid + fs * 0.24],
      ],
      ink,
      2,
    );
    for (let i = 0; i <= 288; i++) {
      const x = start + (span * i) / 288,
        d = amplitude * phase(x);
      const E = [x, mid - d],
        B = [x - d * 0.41, mid + d * 0.4];
      e.push(E);
      b.push(B);
      if (i % 4 === 0) {
        line(x, mid, ...B, blue + '58', fs * 0.065);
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
    text('Electric field', w * 0.28, h * 0.68, color);
    text('Magnetic field', w * 0.72, h * 0.68, blue);
    const y = measuring ? Math.min(h * 0.159, mid - amplitude - 1.3 * fs) : h * 0.159,
      peak = mid - amplitude;
    if (t < 0.36) {
      const x = w * 0.06;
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
      text('λ = ' + nm + ' nm', w / 2, y, gold);
    } else if (counting) {
      const x = w / 2,
        d = phase(x);
      line(x, mid + amplitude, x, peak, gold, 1.8);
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
    const two = v === 2;
    const top = Math.min(h * 0.232, labelY + 1.26 * fs),
      height = keyY - Math.min(h * 0.059, fs * 1.23) - top,
      mid = top + height / 2;
    const barrier = w * 0.163,
      panel = w * 0.574,
      panelW = w * 0.23;
    const slits = two ? [mid - (height * halfGap) / 2, mid + (height * halfGap) / 2] : [mid];
    const r = Math.min(w, h);
    const count = hitCount(t);
    text(two ? '2 slits' : '1 slit', barrier, labelY, ink);
    text('Photon detector', panel + panelW * 0.5, labelY, ink);
    const phase = (tau * t * 22 * 532) / nm;
    const pitch = (panel - barrier) / cycles(nm);
    const wave = waveMap(nm, two, color, phase);
    ctx.drawImage(wave, barrier, top, panel - barrier, height);
    // Flat incoming fronts have the same propagation speed as the
    // outgoing carrier at the center of either opening.
    for (let x = barrier - pitch * (1 - ((phase / tau) % 1)); x > left * 0.45; x -= pitch) {
      line(x, top + height * 0.04, x, top + height * 0.96, color + '23', fs * 0.36);
      line(x, top + height * 0.04, x, top + height * 0.96, color + 'b8', fs * 0.105);
    }
    let start = top;
    for (const y of slits) {
      glow(ctx, barrier, y, fs * 1.4, color, 'b6');
      line(barrier, start, barrier, y - height * 0.038, ink, fs * 0.31);
      start = y + height * 0.038;
    }
    line(barrier, start, barrier, top + height, ink, fs * 0.31);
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
    const points = arrivals(nm, two);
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
    const [hx, hy] = points[count - 1];
    const px = panel + panelW * hx,
      py = top + height * hy;
    if (count < events) {
      glow(ctx, px, py, fs * (count < 10 ? 1.38 : 0.7), color, 'd9');
      dot(px, py, count < 10 ? fs * 0.22 : radius * 1.9, white);
    }
    ctx.restore();
    const axis = w * 0.826;
    for (let i = 0; i <= 320; i++) {
      const u = i / 320,
        y = top + u * height;
      const x = axis + w * 0.15 * intensity(angle * (u * 2 - 1), nm, two);
      profile.push([x, y]);
      if (i % 3 === 0) line(axis, y, x, y, color + '4a', 1);
    }
    path(profile, color, fs * 0.11);
    line(axis, top, axis, top + height, ink + '67');

    const adding = two && t >= 0.2 && t < 0.43,
      cancelling = two && t >= 0.43 && t < 0.66;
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
    text('Probability', right, keyY, color, 'right');
  }
  ctx.restore();
}
