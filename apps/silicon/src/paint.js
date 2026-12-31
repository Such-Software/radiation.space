import { drawWafer } from '../../particles/src/guide/wafer.js';
import { plotDeposits } from './deposits.js';
import { beam, pulse } from './sensor.js';
import { damage } from '../../particles/src/damage.js';
import { num } from './models.js';

const mint = '#88f7d5',
  gold = '#ffd283',
  blue = '#89c9ff',
  white = '#ecf7ff',
  muted = '#abbfd3';

export function paint(canvas, mode, p, r, u, film) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(2, devicePixelRatio);
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  const c = canvas.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  const s = Math.max(14, Math.min(Math.max(w, h) / 36, w / 22, h / 21, film ? 36 : 26)),
    pad = Math.max(10, w * 0.055),
    W = w - 2 * pad;
  const bg = c.createRadialGradient(w * 0.5, h * 0.47, 0, w * 0.5, h * 0.47, Math.max(w, h) * 0.65);
  bg.addColorStop(0, '#112d48');
  bg.addColorStop(1, '#05070b'); // the page
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  if (mode === 'sweep') return drawWafer(c, w, h, u, r);
  function measure(str, scale = 1) {
    c.font = '600 ' + s * scale + 'px "IBM Plex Sans", sans-serif';
    return c.measureText(str).width;
  }
  function label(str, x, y, col = white, align = 'left', scale = 1) {
    const width = measure(str, scale);
    const left = x - (align === 'right' ? width : align === 'center' ? width / 2 : 0);
    c.fillStyle = col;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(str, Math.max(0, Math.min(w - width, left)), y);
  }
  /** The slab in words, as many as fit on a line with the text `beside` it. */
  const thickness = (um, beside) =>
    ['Silicon, ' + um + ' µm thick', 'Silicon, ' + um + ' µm', um + ' µm'].find(
      (text, i) => i === 2 || measure(text) + measure(beside) + s < W,
    );
  function line(x, y, X, Y, col, width = 1) {
    c.strokeStyle = col;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  function gradient(x, y, X, Y, ...colors) {
    const g = c.createLinearGradient(x, y, X, Y);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function disc(x, y, radius, fill) {
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function glow(x, y, radius, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color + 'd0');
    g.addColorStop(0.35, color + '50');
    g.addColorStop(1, color + '00');
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
  function cursor(x, y, base, color) {
    line(x, base, x, y, color + '99', 1.5);
    glow(x, y, s * 1.22, color);
    disc(x, y, s * 0.37, '#061223');
    disc(x, y, s * 0.27, color);
    disc(x, y, s * 0.13, white);
  }
  const view = {
    w,
    h,
    s,
    pad,
    W,
    c,
    line,
    measure,
    label,
    thickness,
    gradient,
    disc,
    glow,
    cursor,
    mint,
    blue,
    gold,
    white,
    muted,
  };
  if (mode === 'deposits') return plotDeposits(r, u, view);
  if (mode === 'beam') return beam(p, r, u, view);
  if (mode === 'pulse') return pulse(p, r, u, view);
  if (mode === 'damage') return displacements(p, r, u, view);
  if (mode === 'power') return power(p, r, u, view);
}

function displacements(p, r, u, { w, h, pad, s, c, line, label, gradient, cursor, disc }) {
  const E = p.energyEv * u,
    N = damage(E).displacements,
    threshold = r.thresholdEv,
    top = h * 0.22,
    bottom = h * 0.84,
    L = pad + s * 1.8,
    R = w - pad,
    x = (e) => L + ((R - L) * e) / 512.5,
    y = (n) => bottom - ((bottom - top) * n) / 10;
  label('Atoms knocked loose', pad, h * 0.07);
  label(num(N), R, h * 0.07, gold, 'right', 1.15);
  const rounded = Number(E.toFixed(2));
  label(E < threshold && rounded === threshold ? '<20.5 eV' : rounded + ' eV', R, h * 0.155, gold, 'right');
  label('Threshold ' + threshold + ' eV', pad, h * 0.155, blue);

  for (let i = 0; i <= 10; i++) {
    const major = i % 5 === 0 || i === 1;
    line(L, y(i), R, y(i), major ? '#8cc7f546' : '#8cc7f51d');
    if (major) label(String(i), L - s * 0.5, y(i), muted, 'right');
  }
  for (let i = 0; i <= 4; i++) {
    const X = x((512.5 * i) / 4);
    line(X, bottom, X, top, '#8cc7f524');
    line(X, bottom, X, bottom + s * 0.25, muted);
  }
  label('0 eV', L, h * 0.935, muted, 'center');
  label('256.25 eV', x(256.25), h * 0.935, muted, 'center');
  label('512.5 eV', R, h * 0.935, muted, 'right');
  c.fillStyle = '#7ab7ff1e';
  c.fillRect(L, top, x(threshold) - L, bottom - top);
  line(x(threshold), top, x(threshold), bottom, blue);
  // The jump is discontinuous. The threshold itself belongs to the plateau.
  c.beginPath();
  c.moveTo(L, bottom);
  c.lineTo(x(threshold), bottom);
  c.moveTo(x(threshold), y(1));
  c.lineTo(x(51.25), y(1));
  c.lineTo(R, top);
  c.strokeStyle = mint;
  c.lineWidth = s * 0.16;
  c.stroke();
  c.lineTo(R, bottom);
  c.lineTo(x(threshold), bottom);
  c.fillStyle = gradient(0, top, 0, bottom, '#46e7c74d', '#37dab60a');
  c.fill();
  disc(x(threshold), bottom, s * 0.23, mint);
  disc(x(threshold), bottom, s * 0.14, '#081828');
  disc(x(threshold), y(1), s * 0.23, mint);
  cursor(x(E), y(N), bottom, gold);
}

function power(p, r, u, { w, h, s, W, pad, c, gradient, line, label }) {
  const f = p.efficiencyPct / 100,
    L = pad,
    R = w - pad,
    start = h * 0.34,
    height = h * 0.32,
    offset = h * 0.135,
    watts = (v) => num(v * 1e9) + ' nW';
  label('Particle power', L, h * 0.165, blue);
  label(watts(r.radiantW), L, h * 0.25, white, 'left', 1.15);
  label('Electric · ' + p.efficiencyPct + '%', R, h * 0.067, mint, 'right');
  label(watts(r.electricW), R, h * 0.146, white, 'right', 1.15);
  label('Losses · ' + (100 - p.efficiencyPct) + '%', R, h * 0.862, gold, 'right');
  label(watts(r.radiantW - r.electricW), R, h * 0.94, white, 'right', 1.15);

  // The thickness of each band encodes power. Moving streaks show flow
  // direction only. The activity and conversion fraction stay constant.
  const split = L + W * 0.24,
    end = R - W * 0.13;
  function ribbon(y, span, dy, color) {
    if (!span) return;
    const mid = (split + end) / 2;
    c.beginPath();
    c.moveTo(L, y);
    c.lineTo(split, y);
    c.bezierCurveTo(mid, y, mid, y + dy, end, y + dy);
    c.lineTo(R, y + dy);
    c.lineTo(R, y + dy + span);
    c.lineTo(end, y + dy + span);
    c.bezierCurveTo(mid, y + dy + span, mid, y + span, split, y + span);
    c.lineTo(L, y + span);
    c.closePath();
    c.fillStyle = gradient(L, 0, R, 0, '#94cfffba', '#559aff44', color + '7a', color + 'd0');
    c.fill();
    c.save();
    c.clip();
    const rows = Math.ceil(span / (s * 0.3));
    for (let j = 0; j < rows; j++) {
      const i = ((j + 0.5) * span) / rows,
        t = (u + 0.71 + j * 0.618) % 1,
        a = L + W * 1.18 * t;
      c.beginPath();
      c.moveTo(L, y + i);
      c.lineTo(split, y + i);
      c.bezierCurveTo(mid, y + i, mid, y + i + dy, end, y + i + dy);
      c.lineTo(R, y + i + dy);
      c.lineWidth = Math.max(1, s * 0.08);
      c.strokeStyle = gradient(a - W * 0.18, 0, a, 0, '#ffffff14', color, '#ffffffdd');
      c.strokeStyle.addColorStop(1, '#ffffff14');
      c.stroke();
    }
    c.restore();
    line(R, y + dy, R, y + dy + span, color, s * 0.38);
  }
  ribbon(start, f * height, -offset, mint);
  ribbon(start + f * height, (1 - f) * height, offset, gold);
  line(L, start, L, start + height, blue, s * 0.38);
}
