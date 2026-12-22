import { packing } from './nucleus.js';
import { bead, matterWave, particleColors, photonPacket } from '../material.js';
import { photonField, fieldReading, hcEVnm } from './photon-field.js';
import { sodium, tunePosition, photoemission, emissionReading } from './sodium.js';
import { photonSources } from '../photon.js';
import { packetLabel } from './readout.js';
import { electronPc, energyBudget, hydrogenEV, scattering, withBudget, describeBudget } from './energy.js';

const mint = '#88f7d5',
  gold = '#ffd283',
  blue = '#89c9ff',
  red = '#ff8273',
  violet = '#c7abff',
  white = '#e4f1ff',
  tau = 2 * Math.PI;
const clamp = (x) => Math.max(0, Math.min(x, 1));
const mix = (a, b, f) => a + (b - a) * f;
const between = ([x, y], [u, v], f) => [mix(x, u, f), mix(y, v, f)];
// Momentum in keV/c. The two packet styles use separate display scales.
const electronP = (kineticKeV) => electronPc(kineticKeV * 1000) / 1000;
const along = (x, y, length) => {
  const scale = length / Math.hypot(x, y);
  return [x * scale, y * scale];
};

// The artwork has its own clock. Speed, particle radii and track lengths are illustrative.
function figure(paint) {
  return (c, width, height, t, v) => {
    const w = Math.min(width, height * 2.6),
      h = Math.min(height, width),
      s = h / 320,
      fs = Math.max(16, Math.min(24, h / 22, w / 19));
    c.save();
    c.translate((width - w) / 2, (height - h) / 2);
    c.lineCap = c.lineJoin = 'round';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '600 ' + fs + 'px "IBM Plex Sans", sans-serif';

    function label(text, x, y, color = white) {
      const edge = c.measureText(text).width / 2 + 8;
      x = Math.min(w - edge, Math.max(edge, x));
      c.strokeStyle = '#071425';
      c.lineWidth = fs * 0.28;
      c.strokeText(text, x, y);
      c.fillStyle = color;
      c.fillText(text, x, y);
    }
    function line(points, color, size = 1, fill = false) {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = Math.max(0.75, size * s);
      if (fill) c.fill();
      else c.stroke();
    }
    function disk([x, y], radius, color, ring = false) {
      c.beginPath();
      c.arc(x, y, radius, 0, tau);
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = Math.max(1, 1.4 * s);
      if (ring) c.stroke();
      else c.fill();
    }
    function glow([x, y], r, color, alpha = 1) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(0.35, color + '55');
      g.addColorStop(1, color + '00');
      c.save();
      c.globalAlpha *= alpha;
      c.globalCompositeOperation = 'lighter';
      disk([x, y], r, g);
      c.restore();
    }
    function sphere([x, y], r, color) {
      bead(c, x, y, r, color);
    }
    function nucleus([x, y], r, a, z) {
      // Match the atom viewer's species assignments and relaxed sites.
      const sites = packing({ a, z });
      const scale = r / (1 + Math.max(...sites.map((p) => Math.hypot(p.x, p.y, p.z))));
      const ca = Math.cos(0.34 * t),
        sa = Math.sin(0.34 * t);
      const projected = sites.map((p) => ({ ...p, x: p.x * ca + p.z * sa, z: p.z * ca - p.x * sa }));
      glow([x, y], r * 2.1, gold, 0.33);
      for (const p of projected.sort((a, b) => a.z - b.z))
        bead(
          c,
          x + p.x * scale,
          y + p.y * scale,
          scale,
          p.kind === 'proton' ? particleColors.boundProton : particleColors.boundNeutron,
        );
    }
    function ray(a, b, color) {
      line([a, b], color + '12', 14);
      line([a, b], color + '45', 5);
      line([a, b], color, 2.2);
    }
    function charge(p) {
      glow(p, 31 * s, blue, 0.72);
      bead(c, ...p, Math.max(7, 9.5 * s), particleColors.electron, -1);
    }
    function free(a, p, color = blue, cycles = 2.5) {
      const angle = Math.atan2(p[1] - a[1], p[0] - a[0]);
      const span = Math.min(84 * s, w * 0.235);
      const length = Math.min(span, 2 * Math.hypot(p[0] - a[0], p[1] - a[1]));
      matterWave(
        c,
        ...p,
        angle,
        length,
        color === blue ? particleColors.electron : particleColors.positron,
        t * tau * 3,
        (cycles * length) / span,
      );
      const positive = color !== blue;
      bead(
        c,
        ...p,
        Math.max(6, 8 * s),
        positive ? particleColors.positron : particleColors.electron,
        positive ? 1 : -1,
      );
    }
    function photon(a, b, f, color = mint, cycles = 4, outgoing = false) {
      const p = between(a, b, f);
      ray(a, p, color);
      if (f >= 1 && !outgoing) return;
      // Grow the visible part of a packet without stretching its wavelength.
      const span = 110 * s;
      const len = Math.min(span, Math.hypot(p[0] - a[0], p[1] - a[1]));
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      photonPacket(
        c,
        ...p,
        angle,
        len,
        color === mint ? particleColors.gamma : color,
        (cycles * len) / span,
        t * tau * cycles,
      );
      return [p[0] - 0.4 * len * Math.cos(angle), p[1] - 0.4 * len * Math.sin(angle), len * 0.08];
    }
    paint({ c, w, h, s, fs, label, line, disk, glow, sphere, nucleus, ray, charge, free, photon }, t, v);
    c.restore();
  };
}

// Gas-phase fundamental band centers rounded from NIST, in cm⁻¹.
// The envelope widths are illustrative. This is not measured absorbance.
const bands = [
  ['CO₂', gold, [2349, 667]],
  ['CH₄', mint, [3019, 1306]],
];
const fingerprint = figure(({ c, w, h, label, line, glow }, t) => {
  const left = w * 0.085,
    right = w * 0.915;
  const x = (k) => left + ((right - left) * (3500 - k)) / 3100;
  const yTick = h * 0.82;
  label('Absorbance', w * 0.5, h * 0.066);
  for (const k of [3000, 2000, 1000]) {
    line(
      [
        [x(k), h * 0.14],
        [x(k), h * 0.76],
      ],
      blue + '38',
      1,
    );
    label(String(k), x(k), yTick, blue);
  }
  label('Wavenumber  (cm⁻¹)', w * 0.5, h * 0.94, white);
  const scan = 3500 - 3100 * clamp(t / 0.75);
  for (const [i, [name, tone, peaks]] of bands.entries()) {
    const base = h * (0.41 + 0.34 * i);
    const absorption = (k) => peaks.reduce((sum, p) => sum + Math.exp(-0.5 * ((k - p) / 40) ** 2), 0);
    const points = Array.from({ length: 421 }, (_, j) => {
      const k = 3500 - (3100 * j) / 420;
      return [x(k), base - 0.174 * h * absorption(k)];
    });
    const tint = c.createLinearGradient(0, base - 0.2 * h, 0, base);
    tint.addColorStop(0, tone + '9f');
    tint.addColorStop(1, tone + '08');
    line(points, tint, 1, true);
    line(points, tone + '53', 1.3);
    const show = points.slice(0, Math.floor(420 * clamp(t / 0.75)) + 1);
    line(show, tone + '16', 9);
    line(show, tone, 2.4);
    const point = [x(scan), base - 0.174 * h * absorption(scan)];
    if (t < 0.75) glow(point, h * 0.06, tone, 0.92);
    label(name, left + Math.min(22, w * 0.045), base - h * 0.062, tone);
    for (const p of peaks) label(String(p), x(p), base - h * 0.233, tone);
  }
  if (t < 0.75)
    line(
      [
        [x(scan), h * 0.12],
        [x(scan), h * 0.76],
      ],
      white + '60',
      1.3,
    );
});

const vibration = figure(({ c, w, h, s, fs, label, line, sphere, glow, photon }, t, v) => {
  const f = clamp((t - 0.27) / 0.73),
    x = w * 0.5,
    y = h * 0.51,
    d = Math.min(0.265 * w, 0.41 * h),
    r = d * 0.29;
  // Both oxygens move together, opposite the lighter carbon. Fix the center of mass.
  const cycles = 1.56 * (v ? 2349 / 667 : 1);
  const offset = d * (v ? 0.081 : 0.13) * Math.sin(f * tau * cycles),
    dx = v ? offset : 0,
    dy = v ? 0 : offset;
  const carbon = [x - (dx * 8) / 3, y - (dy * 8) / 3];
  // The dashed outline remains at equilibrium to make the two
  // displacement patterns distinguishable even in a still frame.
  for (const side of [-1, 0, 1]) {
    for (let i = 0; i < 24; i += 2) {
      const arc = Array.from({ length: 5 }, (_, j) => {
        const a = (tau * (i + j / 4)) / 24;
        const radius = r * (side ? 1 : 0.91);
        return [x + side * d + radius * Math.cos(a), y + radius * Math.sin(a)];
      });
      line(arc, white + '90', 1.5);
    }
  }
  const incident = !f && photon([0.08 * w, 0.17 * h], [x, y], 0.22 + (0.78 * t) / 0.27, gold, cycles);
  glow([x, y], d * 1.3, gold, f ? 0.26 + 0.65 * Math.exp(-f * 15) : 0.08);
  for (const side of [-1, 1]) {
    const oxygen = [x + side * d + dx, y + dy];
    for (const sign of [-1, 1]) {
      const bond = [oxygen, carbon].map(([a, b]) => [a, b + sign * r * 0.21]);
      line(bond, '#7898b7', 5);
      line(bond, white, 1.5);
    }
    glow(oxygen, 1.7 * r, red, 0.42);
    sphere(oxygen, r, red);
    label('O', ...oxygen);
  }
  sphere(carbon, r * 0.91, blue);
  label('C', ...carbon);
  packetLabel(c, w, x, 0.1 * h, [v ? '4.26 µm  ·  2,349 cm⁻¹' : '15 µm  ·  667 cm⁻¹'], gold, fs, incident);
  // A trace of one bond length or the bending displacement, paused at the playhead.
  const trace = Array.from({ length: 151 }, (_, i) => [
    w * (0.15 + (0.7 * i) / 150),
    h * (0.88 - 0.044 * Math.sin((tau * cycles * i) / 150)),
  ]);
  line(trace, gold + '48', 1.6);
  const step = Math.floor(150 * f);
  line(trace.slice(0, step + 1), gold, 2.4);
  glow(trace[step], s * 12, gold);
});

// Hydrogen levels relative to the ground state. Heights are energies, never orbital radii.
const levels = figure(({ c, w, h, fs, label, line, glow, charge, free, photon }, t, v) => {
  const energy = hydrogenEV[v],
    y = (e) => h * (0.887 - 0.045 * e),
    x = 0.475 * w,
    f = clamp((t - 0.38) / 0.52),
    start = [x, y(0)];
  const sky = c.createLinearGradient(0, 0, 0, y(13.6));
  sky.addColorStop(0, mint + '00');
  sky.addColorStop(1, mint + '32');
  line(
    [
      [0.08 * w, 0],
      [0.92 * w, 0],
      [0.92 * w, y(13.6)],
      [0.08 * w, y(13.6)],
    ],
    sky,
    1,
    true,
  );
  for (const [e, text, color] of [
    [13.6, 'Free', mint],
    [10.2, 'Excited · 2p', blue],
    [0, 'Ground · 1s', white],
  ]) {
    line(
      [
        [0.08 * w, y(e)],
        [0.92 * w, y(e)],
      ],
      color + '80',
      1.5,
    );
    label(text, 0.8 * w, y(e) - Math.max(0.65 * fs, 0.056 * h), color);
  }
  label('13.6 eV', 0.2 * w, y(13.6) - 0.056 * h, mint);
  label('10.2 eV', 0.2 * w, y(10.2) - 0.056 * h, blue);
  label('λ ≈ ' + (hcEVnm / energy).toFixed(1) + ' nm', w * 0.5, h * 0.075, violet);
  // All three reach the atom at the same instant. The 4 eV photon keeps going.
  const fraction = 0.12 + (0.88 * t) / 0.38;
  const wave = photon(
    [0.08 * w, y(0)],
    start,
    v === 2 ? fraction : clamp(fraction),
    violet,
    energy / 2.75,
    v === 2,
  );
  packetLabel(
    c,
    w,
    w * 0.2,
    y(0) - Math.max(0.14 * h, 2.1 * fs),
    [energy + ' eV'],
    violet,
    fs,
    wave && wave[0] < w ? wave : null,
  );
  if (v === 2 || !f) return charge(start);
  // The arrow records a jump between states. Do not draw a bound electron in between.
  const top = y(energy),
    yArrow = mix(y(0), top, clamp(4 * f));
  glow(start, 0.25 * h, violet, Math.exp(-16 * f));
  const arrow = c.createLinearGradient(0, start[1], 0, top);
  arrow.addColorStop(0, violet);
  arrow.addColorStop(1, v ? mint : blue);
  line([start, [x, yArrow]], blue + '1a', 12);
  line([start, [x, yArrow]], arrow, 3);
  glow([x, yArrow], Math.min(0.14 * h, fs * 2.5), v ? mint : blue, 0.46);
  line(
    [
      [x - 0.022 * h, yArrow + 0.032 * h],
      [x, yArrow],
      [x + 0.022 * h, yArrow + 0.032 * h],
    ],
    blue,
    2.5,
  );
  if (f >= 0.25) {
    const p = [x + (v ? 0.165 * w * (f - 0.25) : 0), top];
    if (v) line([[x, top], p], blue, 1.5);
    if (v) free([x, top], p);
    else charge(p);
  }
});

const origin = figure(
  ({ c, w, h, s, fs, label, line, disk, nucleus, glow, charge, free, photon, ray }, t, v) => {
    const r = Math.min(0.254 * w, 0.33 * h),
      after = clamp((t - 0.32) / 0.68),
      source = [0.335 * w + (v === 0 ? 0.32 * r : 0), 0.515 * h - [0.24, 0.52, 0][v] * r],
      photonEnd = [0.906 * w, 0.28 * h],
      electronEnd = [0.66 * w, 0.68 * h],
      energy = v === 0 ? 6.4 : 14.4;
    // Recoil balances the outgoing photon and, for braking, the electron's
    // change in momentum. Enlarge the displacement and keep the vertex fixed.
    const [px, py] = along(photonEnd[0] - source[0], photonEnd[1] - source[1], energy);
    const [ex, ey] = along(electronEnd[0] - source[0], electronEnd[1] - source[1], electronP(30 - energy));
    const [dx, dy] = along(
      v === 1 ? electronP(30) - ex - px : -px,
      v === 1 ? -ey - py : -py,
      r * 0.09 * after,
    );
    const x = 0.335 * w + dx,
      y = 0.515 * h + dy,
      center = [x, y],
      inner = [x + r * 0.32, y - r * 0.24],
      outer = [x + r * 0.56, y - r * 0.42];
    if (v !== 1) {
      glow(center, r * 1.55, blue, 0.2);
      for (const radius of [r, r * 0.7, r * 0.4]) {
        disk(center, radius, blue + '0d');
        disk(center, radius, blue + '55', true);
      }
      for (const [i, a] of [
        [1, 2.25],
        [1, 3.85],
        [0.7, 1.1],
        [0.7, 2.86],
        [0.4, 1.8],
      ]) {
        const point = [x + i * r * Math.cos(a), y + i * r * Math.sin(a)];
        glow(point, 15 * s, blue);
        disk(point, 3.5 * s, blue);
      }
    }
    let movingElectron;
    if (v === 0) {
      // The Fe Kα line comes from a 2p → 1s transition.
      line([outer, inner], blue + 'bb', 2);
      disk(after ? outer : inner, Math.max(8, 10 * s), gold, true);
      glow(after ? inner : outer, r * 0.44, blue, 0.55);
      charge(after ? inner : outer);
    } else if (v === 1) {
      const a = [0.054 * w, source[1]];
      const p = after ? between(source, electronEnd, after) : between(a, source, 0.13 + (0.87 * t) / 0.32);
      ray(a, after ? source : p, blue);
      if (after) ray(source, p, blue);
      free(after ? source : a, p, blue, (4 * electronP(after ? 30 - energy : 30)) / electronP(30));
      movingElectron = [...p, Math.max(6, 8 * s)];
    } else {
      glow(center, r * 1.3, gold, after ? 0.15 : 0.74 + 0.2 * Math.cos(2 * t * tau));
    }
    nucleus(center, r * (v === 2 ? 0.35 : v === 1 ? 0.31 : 0.24), 57, 26);
    let emitted;
    if (after) {
      glow(source, 0.29 * h, mint, 0.85 * Math.exp(-7 * after));
      emitted = photon(source, photonEnd, after, mint, energy * 0.375, true);
    }
    label(
      ['Fe  ·  2p → 1s', 'Bremsstrahlung', after ? '⁵⁷Fe' : 'Excited ⁵⁷Fe'][v],
      x,
      0.916 * h,
      v === 2 ? gold : blue,
    );
    packetLabel(
      c,
      w,
      w * 0.8,
      Math.max(0.106 * h, fs * 1.48),
      [v === 2 ? 'Gamma ray' : v === 0 ? 'Kα X-ray' : 'X-ray', energy.toFixed(v === 0 ? 2 : 1) + ' keV'],
      mint,
      fs,
      emitted,
    );
    if (v === 1) {
      packetLabel(c, w, 0.16 * w, source[1] - 0.18 * h, ['30 keV'], blue, fs, !after && movingElectron);
      if (after)
        packetLabel(c, w, 0.8 * w, 0.86 * h, [(30 - energy).toFixed(1) + ' keV'], blue, fs, movingElectron);
    }
  },
);

const photoAngle = 34;
const pairBudget = energyBudget('interactions', 2);
const eachRest = (pairBudget.portions[0][1] / 2).toFixed(0) + ' keV';
const pairKinetic = pairBudget.portions[1][1].toFixed(0) + ' keV';
const pairReading = 'Rest energy E₀ = mc². Each particle has ' + eachRest + ' of rest energy. ';
const interactions = figure(
  ({ c, w, h, s, fs, label, line, disk, nucleus, glow, charge, free, photon, ray }, t, v) => {
    const { incoming, portions } = energyBudget('interactions', v);
    // In this symmetric pair example the two charges share the kinetic
    // energy equally to display precision. Recoil energies are unresolved.
    const momentum = electronP(portions[1][1] / (v === 2 ? 2 : 1));
    const angle = (photoAngle * tau) / 360;
    const recoil =
      v === 0 ? Math.atan2(momentum * Math.sin(angle), incoming - momentum * Math.cos(angle)) : 0;
    const p = [0.405 * w, 0.49 * h],
      center = [p[0], p[1] + (v === 2 ? 0.04 : 0.14) * h],
      f = clamp((t - 0.37) / 0.63);
    if (v === 1) {
      // The dashed line is the original direction of travel.
      for (let i = 0; i < 18; i++)
        line(
          [
            [p[0] + i * w * 0.027, p[1]],
            [p[0] + (i + 0.4) * w * 0.027, p[1]],
          ],
          white + '55',
        );
    } else {
      center[0] += f * 0.065 * h * Math.cos(recoil);
      center[1] += f * 0.065 * h * Math.sin(recoil);
      glow(center, h * 0.35, blue, 0.24);
      for (const radius of [0.14, 0.21, 0.28]) disk(center, h * radius, blue + '45', true);
      nucleus(center, 0.094 * h, 28, 14);
    }
    if (v !== 2 && !f) charge(p);
    const incident = photon([0.064 * w, p[1]], p, 0.14 + 0.86 * clamp(t / 0.37));
    if (v === 2)
      label(f ? 'E₀ = mc² ≈ ' + eachRest + ' each' : 'Rest energy  ·  E₀ = mc²', w / 2, 0.078 * h, violet);
    packetLabel(c, w, 0.176 * w, 0.29 * h, [v === 2 ? '2,000 keV' : '2 MeV'], mint, fs, incident);
    label(v === 1 ? 'Free electron' : 'Silicon-28', 0.225 * w, 0.88 * h, white);
    if (v !== 1 && f > 0.25) {
      const x = center[0] + (v === 0 ? 0.17 * h : 0),
        y = center[1] + (v === 0 ? 0 : 0.15 * h);
      const point = (u, d) => [
        x + h * (u * Math.cos(recoil) - d * Math.sin(recoil)),
        y + h * (u * Math.sin(recoil) + d * Math.cos(recoil)),
      ];
      line([point(-0.06, 0), point(0.06, 0)], gold, 2.1);
      line([point(0.04, -0.016), point(0.06, 0), point(0.04, 0.016)], gold, 2.1);
      label('Recoil', x, y + (v === 0 ? 0.125 : 0.07) * h, gold);
    }
    if (!f) return;
    glow(p, 0.25 * h, mint, 0.22 + 0.78 * Math.exp(-9 * f));
    const length = Math.min(0.43 * h, 0.44 * w);
    function out(angle, color, name) {
      const a = (tau * angle) / 360;
      const target = [p[0] + Math.cos(a) * length, p[1] - Math.sin(a) * length];
      let packet;
      if (color === mint) packet = photon(p, target, f, mint, (4 * scattering.photonKeV) / incoming, true);
      else {
        const b = between(p, target, f);
        ray(p, b, color);
        free(p, b, color, (5 * momentum) / electronP(incoming));
        packet = [...b, Math.max(6, 8 * s)];
      }
      const wide = w > 1.5 * h;
      // Leave the pair's mass equation and the scattering angle unobstructed.
      const x = wide && color !== mint ? 0.86 * w : target[0];
      const y = angle < 0 ? h * 0.835 : v === 2 ? Math.max(0.16 * h, 0.078 * h + fs * 1.68) : h * 0.106;
      packetLabel(c, w, x, y, [name], color, fs, packet);
    }
    if (v === 0) {
      disk([center[0], center[1] - 0.14 * h], 10 * s, gold, true);
      out(photoAngle, blue, 'Electron');
    } else if (v === 1) {
      const arc = Array.from({ length: 21 }, (_, i) => {
        const a = (tau * scattering.angleDeg * i) / 7200;
        return [p[0] + length * 0.43 * Math.cos(a), p[1] - length * 0.43 * Math.sin(a)];
      });
      line(arc, mint, 1.6);
      label(scattering.angleDeg + '°', p[0] + length * 0.7, p[1] - 0.105 * h, mint);
      out(scattering.angleDeg, mint, 'Photon');
      out(-scattering.electronAngleDeg, blue, 'Electron');
    } else {
      out(30, blue, 'Electron');
      out(-30, gold, 'Positron');
    }
  },
);

const photoelectric = [
  'OpenStax · Photoelectric effect and sodium',
  'https://openstax.org/books/university-physics-volume-3/pages/6-2-photoelectric-effect',
];

export const light = [
  {
    id: 'photon',
    title: 'What is a photon?',
    short: 'Photons',
    body: 'Light waves interfere. Each photon delivers one energy quantum.',
    detail: [
      'Wave–particle duality links wave interference to individual detections. Each hit delivers E = hν. Planck’s constant h ≈ 4.136 × 10⁻¹⁵ eV·s. In vacuum, frequency ν = c/λ.',
      'The fields illustrate a classical wave. With coherent light, both slits contribute to each detection probability. Each dot marks one hit.',
    ],
    refs: [
      [
        'NIST · Planck constant',
        'https://www.nist.gov/si-redefinition/kilogram/kilogram-mass-and-plancks-constant',
      ],
      [
        'Harvard · Single-photon interference',
        'https://sciencedemonstrations.fas.harvard.edu/presentations/single-photon-interference',
      ],
      [
        'UT Knoxville · Slit diffraction',
        'https://labs.phys.utk.edu/mbreinig/phys421/modules/m6/Slit%20interference.html',
      ],
    ],
    variants: ['Wave', 'Detect', 'Interfere'],
    control: {
      default: 532,
      label: 'Wavelength',
      min: 400,
      max: 700,
      step: 1,
      format: (value) => value + ' nm',
    },
    caption: [
      'Shorter wavelengths give higher frequencies and photon energies.',
      'Each dot records one photon at one location.',
      'Individual hits build an interference pattern.',
    ],
    duration: 13000,
    reading: fieldReading,
    describe: (v, nm) => fieldReading(0.86, v, nm),
    before: (t, v) =>
      t < 0.25
        ? [
            'Watch the electric and magnetic fields oscillate.',
            'Start with one slit and count the hits.',
            'Open both slits. Where will photons arrive?',
          ][v]
        : t < 0.59 &&
          [
            'In vacuum, wavelength times frequency equals light speed.',
            'The detector records one hit at a time.',
            'Each photon still gives one hit.',
          ][v],
    draw: photonField,
  },
  {
    id: 'infrared',
    title: 'Infrared vibrations',
    short: 'Infrared',
    body: 'Molecules absorb infrared light at characteristic frequencies.',
    detail: [
      'CO₂ bending and asymmetric stretching change its electric dipole. Dashed circles mark equilibrium. The motion is exaggerated.',
      'Fourier transform infrared spectroscopy (FTIR) identifies molecules by their absorption bands. Wavenumber is inverse wavelength. Band positions use gas data. Widths and heights are illustrative.',
    ],
    refs: [
      ['NIST · Carbon dioxide vibrations', 'https://webbook.nist.gov/cgi/cbook.cgi?ID=B4000020&Mask=800'],
      ['NIST · Methane vibrations', 'https://webbook.nist.gov/cgi/cbook.cgi?ID=C74828&Mask=800'],
      ['EPA · FTIR gas analysis', 'https://www.epa.gov/sites/default/files/2016-07/documents/m-320.pdf'],
    ],
    variants: ['Bend', 'Stretch', 'FTIR'],
    caption: [
      'The angle changes as CO₂ bends.',
      'One bond lengthens as the other shortens.',
      'Methane and CO₂ have distinct infrared fingerprints.',
    ],
    describe: (v) =>
      [
        'CO₂ bend at 15 μm',
        'CO₂ asymmetric stretch at 4.26 μm',
        'CO₂ bands at 667 and 2349 inverse centimeters. Methane bands at 1306 and 3019.',
      ][v],
    before: (t, v) =>
      v === 2
        ? t < 0.5 && 'Compare the absorption peaks of two gases.'
        : t < 0.27 && 'An infrared photon approaches CO₂.',
    draw: (c, w, h, t, v) => (v === 2 ? fingerprint : vibration)(c, w, h, t, v),
  },
  {
    id: 'visible',
    title: 'The photoelectric effect',
    short: 'Visible light',
    body: 'A photon needs 2.46 eV to free an electron from this sodium surface.',
    detail: [
      'The work function φ sets the minimum escape energy for this surface. Above threshold, Kₘₐₓ = hν − φ. Higher electron momentum means shorter wavelength λ = h/p.',
      'The surface shares momentum. At fixed frequency, brighter light supplies more photons at the same energy. We omit multiphoton effects.',
    ],
    refs: [
      photoelectric,
      [
        'OpenStax · Matter waves',
        'https://openstax.org/books/university-physics-volume-3/pages/6-5-de-broglies-matter-waves',
      ],
      ['Sodium crystal spacing', 'https://www.nda.ac.jp/cc/mse/laboratories/Abe/abe_p004.html'],
      [
        'Sodium coordination',
        'https://www.winter.group.shef.ac.uk/webelements/sodium/crystal_structure.html',
      ],
    ],
    variants: ['Tune color', 'Brighter red', 'Blue light'],
    caption: [
      'Tune toward violet to cross the threshold.',
      'More red photons still fall short individually.',
      'Blue light can eject an electron.',
    ],
    position: (v) => (v === 0 ? tunePosition : 0.86),
    reading: emissionReading,
    describe: (v) => emissionReading(v === 0 ? tunePosition : 0.86, v),
    message(t, v) {
      if (v === 0) {
        const p = photoemission(v, t);
        return p.maximumKineticEV === null ? this.caption[v] : 'Faster electrons have shorter wavelengths.';
      }
      if (t < 0.45)
        return v === 1 ? 'Compare the energy of each red photon.' : 'Will this photon clear the threshold?';
      return this.caption[v];
    },
    draw: sodium,
  },
  {
    id: 'ultraviolet',
    title: 'Ultraviolet light',
    short: 'Ultraviolet',
    body: 'Hydrogen absorbs specific UV wavelengths. Height shows energy.',
    detail:
      'A 121.6 nm photon can excite hydrogen from 1s to 2p. Ionization needs 13.6 eV. We show selected levels and neglect recoil. UV absorption also depends on the target. In DNA, excitation can link neighboring bases without ionization.',
    refs: [
      [
        'NIST · Hydrogen transitions',
        'https://physics.nist.gov/PhysRefData/Handbook/Tables/hydrogentable3.htm',
      ],
      ['Schreier et al. · UV excitation in DNA', 'https://pubmed.ncbi.nlm.nih.gov/17272716/'],
    ],
    variants: ['10.2 eV', '15 eV', '4 eV'],
    caption: [
      'Excitation leaves the electron bound in 2p.',
      'Ionization leaves 1.4 eV for electron motion.',
      '4 eV cannot reach the first excited level.',
    ],
    before: (t, v) => t < 0.38 && 'Which energy level can this photon reach?',
    describe: (v) => describeBudget('ultraviolet', v),
    draw: withBudget('ultraviolet', levels, 0.38),
  },
  {
    id: 'xray-gamma',
    title: 'X-rays and gamma rays',
    short: 'X-rays',
    body: 'X-rays and gamma rays can have identical energies. Compare their origins.',
    detail:
      'Iron has a characteristic Kα X-ray line. Electron braking (bremsstrahlung) produces a continuum. Here a 30 keV electron loses 14.4 keV, matching a gamma transition in iron-57. Iron recoils to conserve momentum. We enlarge this motion and neglect small recoil energies.',
    refs: [
      [
        'US Department of Energy · X-ray production',
        'https://www.energy.gov/sites/prod/files/2013/07/f2/DOE-HDBK-1130-2008_AppC.pdf#page=111',
      ],
      ['IIT · Iron X-ray energies', 'https://csrri.iit.edu/cgi-bin/period-form?name=Fe'],
      [
        'Physical Review · Iron-57 transitions',
        'https://journals.aps.org/pr/abstract/10.1103/PhysRev.139.B295',
      ],
    ],
    variants: ['Shell', 'Braking', 'Nucleus'],
    caption: [
      'An electron fills a vacancy, emitting an X-ray.',
      'A deflected electron emits an X-ray as it slows.',
      'An excited nucleus releases energy as a gamma ray.',
    ],
    duration: 11000,
    describe: (v) =>
      [
        'Iron Kα X-ray near 6.4 keV',
        'A 30 keV electron emits a 14.4 keV X-ray',
        'Iron-57 emits a 14.4 keV gamma ray',
      ][v],
    before: (t, v) =>
      t < 0.32 &&
      [
        'The inner shell has a vacancy.',
        'An electron approaches a nucleus.',
        'The nucleus holds extra energy.',
      ][v],
    draw: origin,
  },
  {
    id: 'interactions',
    title: 'Photon interactions',
    short: 'Interactions',
    body: 'Compare three possible outcomes for a 2 MeV photon.',
    detail: [
      'Absorption leaves a vacancy. Compton scattering transfers energy to a free electron. Only Compton angles are calculated.',
      'Mass m has rest energy E₀ = mc², where c is light speed. Creating the pair takes 1,022 keV plus a little extra for silicon recoil.',
    ],
    refs: [0, 1, 2, 3, 4, 5, 6].map((i) => [photonSources[i].title, photonSources[i].url]),
    variants: ['Absorption', 'Compton', 'Pair'],
    caption: [
      'Photoelectric absorption ejects a bound electron.',
      'The scattered photon loses energy. Its wavelength grows.',
      'Mass accounts for 1,022 keV. Motion takes ' + pairKinetic + '.',
    ],
    duration: 11500,
    before(t, v) {
      if (t < 0.37) return v === 2 ? 'How much energy creates the pair?' : 'Follow the same incoming energy.';
      return (
        t < 0.68 &&
        [
          'The photon transfers its energy to the atom.',
          'The photon changes direction and loses energy.',
          'The electron and positron have equal mass.',
        ][v]
      );
    },
    describe: (v) => (v === 2 ? pairReading : '') + describeBudget('interactions', v),
    reading(t, v) {
      if (t < 0.37) return 'Incoming photon, 2 MeV';
      return this.describe(v);
    },
    draw: withBudget('interactions', interactions, 0.37),
  },
];
