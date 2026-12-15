import { plotDeposits } from './deposits.js';
import { depths, num } from './models.js';
import { damage } from '../../particles/src/damage.js';
const mint = '#88f7d5',
  gold = '#ffd283',
  blue = '#89c9ff',
  white = '#ecf7ff',
  muted = '#abbfd3';
export function paint(canvas, mode, p, r, u, film) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(2, devicePixelRatio);
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  const c = canvas.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  const s = Math.max(14, Math.min(w / 38, h / 22, film ? 34 : 24)),
    pad = Math.max(10, w * 0.055),
    W = w - 2 * pad;
  const bg = c.createRadialGradient(w * 0.5, h * 0.47, 0, w * 0.5, h * 0.47, Math.max(w, h) * 0.65);
  bg.addColorStop(0, '#112e46');
  bg.addColorStop(1, '#050b14');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  function label(str, x, y, col = white, align = 'left', scale = 1) {
    c.fillStyle = col;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.font = '600 ' + s * scale + 'px "IBM Plex Sans", sans-serif';
    c.fillText(str, x, y);
  }
  function line(x, y, X, Y, col, width = 1) {
    c.strokeStyle = col;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  function dot(x, y, col, size = 3) {
    const g = c.createRadialGradient(x, y, 0, x, y, size * 4);
    g.addColorStop(0, col + 'cc');
    g.addColorStop(1, col + '00');
    c.fillStyle = g;
    c.fillRect(x - size * 4, y - size * 4, size * 8, size * 8);
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, size, 0, Math.PI * 2);
    c.fill();
  }
  const top = h * 0.18,
    bottom = h * 0.82;
  if (mode === 'deposits')
    return plotDeposits(r, u, { w, h, s, pad, W, c, line, label, mint, blue, gold, white, muted });
  if (mode === 'beam') {
    const L = pad + W * 0.15,
      B = W * (0.25 + (0.55 * p.thicknessUm) / 1000),
      R = L + B;
    const slab = c.createLinearGradient(L, 0, R, 0);
    slab.addColorStop(0, '#4888bd66');
    slab.addColorStop(0.5, '#25638a33');
    slab.addColorStop(1, '#407bb455');
    c.fillStyle = slab;
    c.fillRect(L, top, B, bottom - top);
    for (const x of [L, R]) line(x, top, x, bottom, blue, 1.5);
    label(p.energyKeV + ' keV', pad, h * 0.09, white);
    label('Si · ' + p.thicknessUm + ' μm', w - pad, h * 0.09, blue, 'right');
    depths(r.meanFreePathUm).forEach((depth, i) => {
      const y = top + ((bottom - top) * (i + 0.5)) / 128;
      const end = depth < p.thicknessUm ? L + (depth / p.thicknessUm) * B : w - pad;
      const x = Math.min(end, pad + W * u);
      line(pad, y, x, y, mint + '44', Math.max(0.6, h / 700));
      if (x === end && end < R) dot(x, y, gold, s * 0.15);
      else if (x < end) dot(x, y, mint, s * 0.07);
    });
    label('● First interaction', pad, h * 0.915, gold);
    label('Uncollided →', w - pad, h * 0.915, mint, 'right');
  }
  if (mode === 'pulse') {
    const t = r.durationNs * u,
      { electron, hole } = r.sample(t),
      start = pad + (W * p.depthPct) / 100,
      y = h * 0.255;
    label('Electrons ←', pad, h * 0.095, blue);
    label('→ Holes', w - pad, h * 0.095, gold, 'right');
    c.fillStyle = '#1f496a77';
    c.fillRect(pad, top, W, h * 0.15);
    for (const x of [pad, w - pad]) line(x, top, x, h * 0.33, '#b3cfe6', 4);
    for (const [delta, col] of [
      [-electron, blue],
      [hole, gold],
    ]) {
      line(start, y, start + delta * W, y, col + '88', s * 0.22);
      for (let j = -2; j <= 2; j++) dot(start + delta * W, y + j * s * 0.44, col, s * 0.18);
    }
    label('Induced charge', pad, h * 0.445);
    label(num((electron + hole) * r.chargeFc) + ' fC', w - pad, h * 0.445, mint, 'right');
    const base = h * 0.84,
      H = h * 0.3;
    for (let i = 0; i <= 4; i++) line(pad, base - (i * H) / 4, w - pad, base - (i * H) / 4, '#7194ad55');
    const height = (f) => {
      const a = r.sample(f * r.durationNs);
      return base - H * (a.electron + a.hole);
    };
    for (let i = 1; i <= 200; i++)
      line(
        pad + (W * (i - 1)) / 200,
        height((i - 1) / 200),
        pad + (W * i) / 200,
        height(i / 200),
        i <= 200 * u ? mint : mint + '44',
        s * 0.18,
      );
    dot(pad + W * u, height(u), mint, s * 0.29);
    label('0 ns', pad, h * 0.93, muted);
    label(r.durationNs.toFixed(1) + ' ns', w - pad, h * 0.93, muted, 'right');
  }
  if (mode === 'damage') {
    const x = (e) => pad + (W * e) / 512.5,
      y = (n) => bottom - ((bottom - top) * n) / 10;
    label('NRT displacements', pad, h * 0.085, white);
    label('' + num(damage(p.energyEv * u).displacements), w - pad, h * 0.085, gold, 'right');
    for (let i = 0; i <= 10; i += 2) {
      line(pad, y(i), w - pad, y(i), '#5f8da544');
      if (i % 4 === 2) label(String(i), pad, y(i), muted);
    }
    const points = [
      [0, 0],
      [20.5, 0],
      [20.5, 1],
      [51.25, 1],
      [512.5, 10],
    ];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [e, n] = points[i];
      line(x(a), y(b), x(e), y(n), mint, s * 0.16);
    }
    const E = p.energyEv * u,
      N = damage(E).displacements;
    line(x(E), bottom, x(E), y(N), gold + '88', 1.5);
    dot(x(E), y(N), gold, s * 0.32);
    label('Threshold 20.5 eV', pad, h * 0.93, blue);
    label(
      E < r.thresholdEv && Number(E.toFixed(2)) === r.thresholdEv ? '<20.5 eV' : Number(E.toFixed(2)) + ' eV',
      w - pad,
      h * 0.93,
      gold,
      'right',
    );
  }
  if (mode === 'power') {
    const x = pad + W * 0.12,
      end = w - pad - W * 0.12,
      mid = h * 0.51,
      span = h * 0.22;
    label('Particle power', pad, h * 0.09);
    label(num(r.radiantW * 1e9) + ' nW', w - pad, h * 0.09, white, 'right');
    const f = p.efficiencyPct / 100;
    for (let i = 0; i < 100; i++) {
      const a = (i + 0.5) / 100,
        ok = a < f,
        col = ok ? mint : gold,
        yy = (t) => mid + (a - 0.5) * span + (ok ? -0.16 : 0.16) * h * t * t * (3 - 2 * t);
      const xx = (t) => x + t * (end - x);
      for (let j = 1; j <= 40; j++)
        line(xx((j - 1) / 40), yy((j - 1) / 40), xx(j / 40), yy(j / 40), col + '66', Math.max(1, span / 100));
      const t = (u + i * 0.618) % 1;
      dot(xx(t), yy(t), col, s * 0.1);
    }
    label(
      'Electric · ' + p.efficiencyPct + '% · ' + num(r.electricW * 1e9) + ' nW',
      w - pad,
      h * 0.19,
      mint,
      'right',
    );
    label('Other · ' + (100 - p.efficiencyPct) + '%', w - pad, h * 0.89, gold, 'right');
  }
}
