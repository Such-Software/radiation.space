import { depths, num } from './models.js';

// The front face is the measurement plane. Keep both bevels outside it so
// depth zero, contact positions and first interactions share the same scale.
function silicon({ c, s, line, gradient, blue }, L, R, T, B) {
  const edge = Math.min(s * 1.08, (B - T) * 0.12),
    lift = edge * 0.55;
  c.beginPath();
  c.moveTo(L, T);
  c.lineTo(L + edge, T - lift);
  c.lineTo(R + edge, T - lift);
  c.lineTo(R, T);
  c.fillStyle = gradient(L, 0, R, 0, '#91cfff', '#305783', '#4973a2', '#7cb7ee', '#284b77');
  c.fill();
  c.beginPath();
  c.moveTo(R, T);
  c.lineTo(R + edge, T - lift);
  c.lineTo(R + edge, B - lift);
  c.lineTo(R, B);
  c.fillStyle = gradient(R, T, R, B, '#5682ad', '#183252', '#0d1d32', '#1f4672');
  c.fill();
  line(R + edge, T - lift, R + edge, B - lift, '#6b99c4ad');
  line(L + edge, T - lift, R + edge, T - lift, blue);

  c.fillStyle = gradient(L, T, R, B, '#285c88', '#143456', '#163864', '#122943', '#28527a');
  c.fillRect(L, T, R - L, B - T);
  c.save();
  c.beginPath();
  c.rect(L, T, R - L, B - T);
  c.clip();
  // A faint etched surface suggests the plane without implying atom sites.
  const pitch = s * 0.68;
  c.beginPath();
  for (let x = L - (B - T); x < R; x += pitch) {
    c.moveTo(x, B);
    c.lineTo(x + (B - T), T);
  }
  c.strokeStyle = '#9acfff18';
  c.lineWidth = 1;
  c.stroke();
  c.fillStyle = gradient(L, 0, R, 0, '#6cb0ff33', '#5099ff00', '#458aff00', '#409aff00', '#76afff33');
  c.fillRect(L, T, R - L, B - T);
  c.restore();
  for (const x of [L, R]) {
    line(x, T, x, B, '#78baff4a', s * 0.34);
    line(x, T, x, B, '#93ccff', s * 0.095);
  }
  line(L, T, R, T, '#d3efff', s * 0.09);
  line(L, B, R, B, '#588cbf', s * 0.09);
}

export function beam(p, r, u, view) {
  const { w, h, s, W, pad, label, gradient, glow, disc, line, thickness, blue, mint, gold } = view;
  const rows = depths(r.meanFreePathUm),
    width = W * (0.32 + (0.36 * p.thicknessUm) / 1000),
    L = (w - width) / 2,
    R = L + width,
    top = h * 0.18,
    bottom = h * 0.82,
    front = pad + W * u;
  const photons = rows.length + ' photons · ' + p.energyKeV + ' keV';
  label(photons, pad, h * 0.075);
  label(thickness(p.thicknessUm, photons), w - pad, h * 0.075, blue, 'right');
  silicon(view, L, R, top, bottom);

  // The 128 rows are the shuffled quantiles from the model. Stop a ray at
  // the first interaction, even if no energy would be deposited there.
  const hits = [],
    pitch = (bottom - top - s) / rows.length,
    trail = gradient(pad, 0, w - pad, 0, '#66efda33', '#9efdeed4', '#6ce5da70', '#8af5dfab', '#6ae4d976'),
    head = gradient(front - s * 2.5, 0, front, 0, '#88f7d500', '#98ffedcc', '#edfffa');
  let passed = 0;
  for (const [i, depth] of rows.entries()) {
    const y = top + s / 2 + (i + 0.5) * pitch,
      inSlab = depth < p.thicknessUm,
      x = inSlab ? L + width * (depth / p.thicknessUm) : w - pad,
      hit = inSlab && x <= front;
    line(pad, y, Math.min(x, front), y, trail, Math.max(0.44, pitch * 0.29));
    if (hit) hits.push([x, y]);
    else {
      if (front >= R) passed++;
      line(Math.max(pad, front - s * 2.5), y, front, y, head, Math.max(0.7, pitch * 0.4));
      disc(front, y, Math.max(0.45, pitch * 0.31), mint);
    }
  }
  function interaction(x, y, size) {
    glow(x, y, size * 5, '#ff832e');
    disc(x, y, size, '#ffb349');
    disc(x, y, size * 0.65, '#fff5cd');
  }
  const size = s * (0.21 - 0.07 * r.interaction);
  for (const [x, y] of hits) interaction(x, y, size);
  // Count only what this illustration has actually shown so far.
  const y = h * 0.92;
  interaction(pad + s * 0.35, y, s * 0.25);
  label(hits.length + ' interacted', pad + s, y, gold);
  label(passed + ' passed →', w - pad, y, mint, 'right');
}

const arrival = (ns) => ns.toFixed(ns > 0 && ns < 0.1 ? 2 : 1) + ' ns';

export function pulse(p, r, u, view) {
  const { w, h, s, c, pad, line, label, thickness, gradient, glow, disc, mint, blue, gold, muted } = view;
  const t = r.durationNs * u,
    { electron, hole } = r.sample(t),
    L = pad + s * 0.9,
    R = w - L,
    start = L + ((R - L) * p.depthPct) / 100,
    T = h * 0.135,
    B = h * 0.345;
  label('Anode', pad, h * 0.062, blue);
  label(thickness(p.thicknessUm, 'Cathode · Cathode'), w / 2, h * 0.062, muted, 'center');
  label('Cathode', w - pad, h * 0.062, gold, 'right');
  silicon(view, L, R, T, B);
  for (const [x, dx, color] of [
    [L, -s * 0.65, blue],
    [R, s * 0.65, gold],
  ]) {
    c.fillStyle = gradient(x, 0, x + dx, 0, color, '#f9fcff', color, '#3f536a');
    c.fillRect(x, T - s * 0.36, dx, B - T + s * 0.72);
  }
  c.setLineDash([s * 0.24, s * 0.2]);
  line(start, T, start, B, '#d9f2ffbe', s * 0.11);
  c.setLineDash([]);
  glow(start, (T + B) / 2, s * 1.15, '#c8eeff');
  disc(start, (T + B) / 2, s * 0.14, '#f9fcff');
  // One signed symbol for each packet. Only the depth coordinate is physical.
  function drift(y, delta, color, positive) {
    const x = start + (R - L) * delta,
      radius = Math.min((B - T) * 0.185, s * 0.86),
      dir = positive ? 1 : -1;
    line(start, y, x, y, color + '39', radius * 0.88);
    line(start, y, x, y, color, radius * 0.2);
    for (let d = 2.2 * radius; d < Math.abs(start - x); d += radius * 3.3) {
      const arrow = x - d * dir;
      for (const side of [-1, 1])
        line(arrow - dir * radius * 0.45, y + side * radius * 0.4, arrow, y, color, radius * 0.2);
    }
    glow(x, y, 2.6 * radius, color);
    disc(x, y, radius, '#081a28');
    disc(x, y, radius * 0.9, gradient(x, y - radius, x, y + radius, '#ffffff', color, color));
    line(x - radius * 0.46, y, x + radius * 0.46, y, '#081a28', radius * 0.24);
    if (positive) line(x, y - radius * 0.46, x, y + radius * 0.46, '#081a28', radius * 0.24);
  }
  drift(T + (B - T) * 0.28, -electron, blue, false);
  drift(T + (B - T) * 0.72, hole, gold, true);
  label('Electrons ' + arrival(r.electronNs), pad, h * 0.411, blue);
  label('Holes ' + arrival(r.holeNs), w - pad, h * 0.411, gold, 'right');
  label('Induced charge', pad, h * 0.518);
  label(num((electron + hole) * r.chargeFc) + ' fC', w - pad, h * 0.518, mint, 'right', 1.15);
  chargeGraph(view, r, t);
}

function chargeGraph(
  { w, h, s, pad, c, measure, line, label, gradient, cursor, mint, muted, gold, blue },
  r,
  t,
) {
  const max = num(r.chargeFc),
    left = pad + measure(max) + s * 0.7,
    right = w - pad,
    base = h * 0.845,
    top = h * 0.615,
    x = (ns) => left + ((right - left) * ns) / r.durationNs,
    y = (ns) => {
      const { electron, hole } = r.sample(ns);
      return base - (base - top) * (electron + hole);
    };
  for (let i = 0; i <= 4; i++) {
    const Y = base - (i * (base - top)) / 4;
    line(left, Y, right, Y, i ? '#abcaff40' : '#abcaffb0');
    line(x((r.durationNs * i) / 4), base, x((r.durationNs * i) / 4), top, '#abcaff26');
  }
  label('0', left - s * 0.5, base, muted, 'right');
  label(max, left - s * 0.5, top, muted, 'right');
  label('0 ns', left, h * 0.935, muted, 'center');
  label(arrival(r.durationNs), right, h * 0.935, muted, 'right');
  const slack = measure(arrival(t)) / 2 + s * 0.5;
  if (x(t) - slack > left + measure('0 ns') / 2 && x(t) + slack < right - measure(arrival(r.durationNs)))
    label(arrival(t), x(t), h * 0.935, mint, 'center');

  // Both drift velocities are constant. Sample the exact change of slope,
  // including the cases of simultaneous collection or a deposit on a contact.
  const first = Math.min(r.electronNs, r.holeNs);
  c.beginPath();
  c.moveTo(left, base);
  c.lineTo(x(first), y(first));
  c.lineTo(right, top);
  c.lineWidth = s * 0.16;
  c.strokeStyle = mint + '5e';
  c.setLineDash([s * 0.34, s * 0.26]);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.moveTo(left, base);
  if (first < t) c.lineTo(x(first), y(first));
  c.lineTo(x(t), y(t));
  c.strokeStyle = mint;
  c.stroke();
  c.lineTo(x(t), base);
  c.fillStyle = gradient(0, top, 0, base, '#4bfac968', '#45f5c609');
  c.fill();
  if (first > 0 && first < r.durationNs) {
    c.setLineDash([s * 0.2, s * 0.18]);
    line(x(first), base, x(first), y(first), first === r.electronNs ? blue : gold, 1.5);
    c.setLineDash([]);
  }
  cursor(x(t), y(t), base, mint);
}
