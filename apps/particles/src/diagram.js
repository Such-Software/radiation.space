import { glow, bead, silicon, photonPacket } from './material.js';
import { colors } from '../../collisions/src/tracks.js';
const mint = colors.Photons,
  blue = colors.Electrons,
  gold = colors.Positrons,
  tau = 2 * Math.PI;
const clamp = (v) => Math.max(0, Math.min(1, v));
export function drawDiagram(canvas, mode, p, u, v, result) {
  const { width: w, height: h } = canvas.getBoundingClientRect(),
    d = Math.min(2, devicePixelRatio);
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  const c = canvas.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h);
  const r = Math.min(w * 0.415, (h - 85) * 0.67),
    x = w * 0.48,
    y = h * 0.475;
  const small = w < 520,
    fs = small ? 14 : Math.min(21, Math.max(16, w / 47));
  const energy = (n) => Number(n.toPrecision(4)) + ' keV';
  const path = (points, color, width = 1, dash = []) => {
    c.beginPath();
    for (const [a, b] of points) c.lineTo(a, b);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.stroke();
    c.setLineDash([]);
  };
  const circle = (a, b, r, color, fill = false) => {
    c.beginPath();
    c.arc(a, b, r, 0, tau);
    if (fill) {
      c.fillStyle = color;
      c.fill();
    } else {
      c.strokeStyle = color;
      c.lineWidth = 1;
      c.stroke();
    }
  };
  function label(t, a, b, color, align = 'center') {
    c.font = '600 ' + fs + 'px "IBM Plex Sans",sans-serif';
    c.textBaseline = 'middle';
    const width = c.measureText(t).width;
    a = Math.max(
      7,
      Math.min(w - width - 7, a - (align === 'center' ? width / 2 : align === 'right' ? width : 0)),
    );
    c.fillStyle = '#06111ee8';
    c.beginPath();
    c.roundRect(a - 5, b - fs * 0.78, width + 10, fs * 1.56, 5);
    c.fill();
    c.fillStyle = color;
    c.fillText(t, a, b);
  }
  function star(a, b, r, color) {
    const g = c.createRadialGradient(a, b, 0, a, b, r);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.1, color);
    g.addColorStop(0.22, color + '95');
    g.addColorStop(0.6, color + '21');
    g.addColorStop(1, color + '00');
    c.save();
    c.globalCompositeOperation = 'lighter';
    circle(a, b, r, g, true);
    c.restore();
  }
  function beam(points, color, head = true) {
    c.lineCap = 'round';
    for (const [size, opacity] of [
      [22, '08'],
      [10, '15'],
      [5, '37'],
      [2, 'ef'],
    ])
      path(points, color + opacity, size);
    if (head) star(...points.at(-1), small ? 24 : 36, color);
  }
  glow(c, x, y, r * 1.38, '#1a5988', '57');
  // The engraved grid is a reference plane, not individual atoms.
  c.save();
  const step = Math.max(26, r / 7);
  for (let i = -Math.ceil(w / step); i <= w / step; i++)
    for (let j = -Math.ceil(h / step); j <= h / step; j++) {
      const a = x + step * i,
        b = y + step * j;
      if (mode === 'field' && v.field !== 0) {
        if (v.field > 0) {
          path(
            [
              [a - 2, b - 2],
              [a + 2, b + 2],
            ],
            '#89c0fd45',
          );
          path(
            [
              [a - 2, b + 2],
              [a + 2, b - 2],
            ],
            '#89c0fd45',
          );
        } else circle(a, b, 1.6, '#89c0fd66', true);
      } else circle(a, b, 1, '#94c7ff36', true);
    }
  c.restore();
  if (mode === 'field') {
    const origin = [x - r * 0.8, y],
      scale = Math.min(r * 4.28, (h - 150) * 2.55);
    const pts = (f) =>
      Array.from({ length: 121 }, (_, i) => {
        const [a, b] = result.point((0.36 * f * i) / 120);
        return [origin[0] + a * scale, y - b * scale];
      });
    path([origin, [w - 12, y]], '#a8cde661', 1, [5, 7]);
    path(pts(1), p.color + '85', 1.4, [3, 6]);
    beam(pts(u), p.color);
    star(...origin, 14, p.color);
    for (let i = 1; i <= 6; i++) {
      const k = i / 6,
        [a, b] = pts(k).at(-1);
      circle(a, b, 2.6, k <= u ? p.color : '#9bafca66', true);
    }
    bead(c, ...pts(u).at(-1), small ? 5 : 9, p.color);
    if (!small)
      label(
        !v.field ? 'B = 0' : v.field > 0 ? '×  Field into screen' : '⊙  Field out of screen',
        w - 20,
        44,
        '#badcff',
        'right',
      );
    label('100 MeV/c', origin[0], y + (result.point(0.36)[1] < 0 ? -26 : 26), '#ceebff', 'left');
    const [a, b] = pts(u).at(-1);
    label(p.name, a, b + (result.point(0.36)[1] < 0 ? 25 : -25), p.color, 'left');
    return;
  }
  const valid = result.allowed !== false,
    f = clamp((u - 0.4) / 0.6);
  const len = Math.min(0.84 * r, (h - 120) * 0.48);
  const from = [x - r, y],
    to = [x - r + r * clamp(u / 0.4), y];
  if (mode !== 'compton') {
    // Place the interaction on the K shell or near the nucleus, never
    // inside the nuclear drawing. Shell radii are schematic.
    const nucleusY = y + len * (mode === 'photo' ? 0.335 : 0.23);
    silicon(c, x, nucleusY, len, u, mode === 'photo');
    if (mode === 'photo' && !f) {
      star(x, y, 24, blue);
      bead(c, x, y, Math.max(3, len * 0.023), blue);
    }
  } else {
    for (let i = 0; i < 360; i += 5) {
      const a = (i * tau) / 360,
        rr = len * 0.65;
      path(
        [
          [x + rr * Math.cos(a), y + rr * Math.sin(a)],
          [x + (rr + (i % 30 ? 3 : 8)) * Math.cos(a), y + (rr + (i % 30 ? 3 : 8)) * Math.sin(a)],
        ],
        '#accbe464',
      );
    }
    path(
      [
        [x, y],
        [x + r, y],
      ],
      '#a8cde675',
      1,
      [4, 6],
    );
    if (!f) {
      star(x, y, 32, blue);
      bead(c, x, y, Math.max(5, len * 0.045), blue);
    }
  }
  if (!valid) {
    path([from, [x - 16, y]], mint + '66', 2, [6, 5]);
    label('Below threshold', x, y, gold);
    return;
  }
  beam([from, to], mint, u < 0.4);
  if (u < 0.4) photonPacket(c, ...to, 0, Math.min(to[0] - from[0], 0.4 * r), mint);
  label(
    small ? 'Photon' : 'Photon · ' + energy(v.energy),
    from[0],
    y + (mode === 'compton' && v.angle > 120 ? 25 : -25),
    mint,
    'left',
  );
  if (u < 0.4) {
    label(mode === 'compton' ? 'Electron' : 'Silicon', x, y + len * 0.69 + 13, '#dceafa');
    return;
  }
  star(x, y, 24 + Math.exp(-f * 13) * r * 0.48, mint);
  function outgoing(deg, color, text, upper) {
    const a = (deg * tau) / 360;
    const point = (k) => [x + Math.cos(a) * k, y - Math.sin(a) * k];
    const end = point(len);
    path([[x, y], end], color + '87', 1, [4, 6]);
    beam([[x, y], point(len * f)], color);
    if (color === mint) photonPacket(c, ...point(len * f), -a, Math.min(len * f, len * 0.32), mint);
    else if (f > 0) bead(c, ...point(len * f), small ? 4 : 7, color);
    label(text, end[0], Math.max(47, Math.min(h - 60, end[1] + (upper ? -22 : 22))), color);
  }
  if (mode === 'compton') {
    c.beginPath();
    c.arc(x, y, len * 0.38, 0, (-v.angle * tau) / 360, true);
    c.strokeStyle = '#ffcf79';
    c.lineWidth = 2;
    c.stroke();
    if (!small && v.angle > 21) {
      const a = (-v.angle * Math.PI) / 360;
      label(v.angle + '°', x + Math.cos(a) * len * 0.55, y + Math.sin(a) * len * 0.55, gold);
    }
    outgoing(v.angle, mint, small ? 'Scattered photon' : 'Photon · ' + energy(result.photonKeV), true);
    outgoing(
      -result.electronAngleDeg,
      blue,
      small ? 'Electron' : 'Electron · ' + energy(result.electronKeV),
      false,
    );
  } else if (mode === 'pair') {
    outgoing(34, blue, 'Electron', true);
    outgoing(-34, gold, 'Positron', false);
  } else {
    outgoing(37, blue, small ? 'Photoelectron' : 'Photoelectron · ' + energy(result.electronKeV), true);
    circle(x, y, 8, gold);
    label('K vacancy', x - len * 0.32, y + 24, gold, 'right');
  }
}
