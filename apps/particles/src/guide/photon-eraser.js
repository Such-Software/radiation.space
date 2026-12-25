// Two equal, in-phase inputs through perpendicular slit polarizers.
// Projecting H and V onto an analyzer at θ gives cos θ and sin θ.
// Thus Iθ / Icrossed = (1 + sin(2θ) cos Δφ) / 2. Keep the same
// brightness scale on both screens, including the dark center at 135°.
// https://faculty.csbsju.edu/frioux/two-slit/WhichPathEraser.pdf
const radians = Math.PI / 180;
export function analyzer(angle) {
  const a = angle * radians;
  // Exact axial settings select one slit, including sin(π) at 90°.
  const cross = angle % 90 === 0 ? 0 : Math.sin(2 * a);
  return {
    horizontal: Math.cos(a) ** 2,
    vertical: Math.sin(a) ** 2,
    visibility: Math.abs(cross),
    cross,
  };
}

export function projected(single, matched, cross) {
  // matched is the peak-normalized cos² fringe pattern, single its envelope.
  return 0.5 * ((1 - cross) * single + 2 * cross * matched);
}

// Equal power in the two orthogonal slit polarizations. Integrated over
// the full screen, the analyzer admits (rate/2) × (cos² θ + sin² θ).
// The local interference term in projected() redistributes these hits.
export function photonRates(rate) {
  const label = (n) => n + (n === 1 ? ' photon/s' : ' photons/s');
  return { without: label(rate), withAnalyzer: label(rate / 2), perSlit: label(rate / 2) };
}

export function dialLayout(w, h) {
  const fs = Math.max(16, Math.min(26, w / 24, h / 16));
  const title = Math.max(h * 0.838, h - 3.6 * fs);
  const key = Math.max(h * 0.749, title - 2 * fs);
  const bottom = key - 1.08 * fs;
  const label = Math.max(0.74 * fs, h * 0.041);
  const beamTop = label + Math.max(0.77 * fs, h * 0.041);
  const gap = Math.max(1.62 * fs, h * 0.09);
  const space = bottom - beamTop - gap;
  const beamHeight = Math.min(space * 0.43, w * 0.4);
  const top = beamTop + beamHeight + gap;
  const radius = Math.min(w * 0.173, (bottom - top) * 0.52);
  return {
    x: w / 2,
    y: (top + bottom) / 2,
    radius,
    top,
    bottom,
    key,
    label,
    beamTop,
    beamHeight,
    header: top - gap / 2,
    mini: { x: w * 0.624, y: beamTop + beamHeight / 2, radius: Math.min(0.4 * beamHeight, 0.095 * w) },
  };
}

// A polarizer has an axis, so opposite ends of the dial are equivalent.
export function dialAngle(dx, dy) {
  const deg = Math.round(Math.atan2(-dy, dx) / radians / 5) * 5;
  return (deg + 180) % 180;
}

function drawDial(ctx, layout, angle, miniature = false) {
  const { x, y, radius: r } = layout;
  const rad = -angle * radians;
  ctx.save();
  ctx.translate(x, y);
  const disc = (size) => {
    ctx.beginPath();
    ctx.arc(0, 0, size * r, 0, Math.PI * 2);
  };
  const ring = (size, color, width) => {
    disc(size);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const glass = ctx.createRadialGradient(-r * 0.29, -r * 0.43, 0, 0, 0, r);
  glass.addColorStop(0, '#25506a');
  glass.addColorStop(0.64, '#102c41');
  glass.addColorStop(0.84, '#061221');
  glass.addColorStop(1, '#102235');
  disc(1);
  ctx.fillStyle = glass;
  ctx.fill();
  ring(1, miniature ? '#76efd5' : '#49637b', 1.3);
  ring(0.81, '#7696aa88', 1);
  for (let j = 0; j < 72; j += miniature ? 9 : 1) {
    const major = j % 9 === 0;
    const a = j * 5 * radians;
    const dx = r * Math.cos(a),
      dy = r * Math.sin(a);
    const ri = major ? 0.83 : 0.92;
    ctx.beginPath();
    ctx.moveTo(dx * ri, dy * ri);
    ctx.lineTo(dx * 0.98, dy * 0.98);
    ctx.strokeStyle = major ? (j % 18 ? '#7af3d2' : j % 36 ? '#ffdb94' : '#83bcff') : '#9bc7e366';
    ctx.lineWidth = major ? 2.5 : 1;
    ctx.stroke();
  }
  ctx.rotate(rad);
  ctx.save();
  disc(0.79);
  ctx.clip();
  ctx.strokeStyle = '#a9edff31';
  ctx.lineWidth = 1.3;
  for (let j = -10; j <= 10; j += miniature ? 2 : 1) {
    ctx.beginPath();
    ctx.moveTo(-r, j * r * 0.084);
    ctx.lineTo(r, j * r * 0.084);
    ctx.stroke();
  }
  ctx.restore();
  ctx.shadowBlur = 11;
  ctx.shadowColor = '#6af6d2';
  ctx.strokeStyle = '#85f4d0';
  ctx.lineWidth = Math.max(2.5, r * 0.025);
  ctx.beginPath();
  ctx.moveTo(-0.94 * r, 0);
  ctx.lineTo(0.94 * r, 0);
  ctx.stroke();
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(
      sign * 0.92 * r,
      0,
      miniature ? Math.max(1.5, r * 0.042) : Math.max(4, r * 0.054),
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = '#ebfff9';
    ctx.fill();
  }
  ring(0.1, '#85f4d0', 2);
  ctx.fillStyle = '#09212a';
  ctx.fill();
  ctx.restore();
}

// Reuse the same profile for the outgoing beam, the small detector and
// the magnified reading. The reference shows a separate run with the
// analyzer removed. Both rates include the tails outside the crop.
function drawProfile(ctx, optics, cross, left, top, width, height, filtered = true) {
  const { single, matched, color } = optics;
  // Sample at physical pixel centers. A fractional translation of the
  // small detector would otherwise blend adjacent rows and dim the peaks.
  const { a, d, e, f } = ctx.getTransform();
  const start = top * d + f,
    span = height * d;
  ctx.save();
  ctx.setTransform(a, 0, 0, 1, e, 0);
  ctx.fillStyle = color;
  for (let i = Math.round(start); i < Math.round(start + span); i++) {
    const j = Math.floor(((i + 0.5 - start) * single.length) / span);
    ctx.globalAlpha = filtered ? projected(single[j], matched[j], cross) : single[j];
    ctx.fillRect(left, i, width, 1);
  }
  ctx.restore();
}

function drawApparatus(ctx, w, layout, bench, optics, text, fs, cross) {
  const { label, mini, beamHeight: h } = layout;
  const laser = w * 0.08,
    mask = w * 0.302,
    filter = mini.x,
    detector = w * 0.89;
  const unit = Math.min(h / 4, w * 0.047);
  const ink = '#bed6ec',
    mint = '#85f4d0',
    gold = '#ffdb94',
    blue = '#83bcff';
  const labelSize = Math.max(14, Math.min(0.92 * fs, w / 21));
  const names = [
    [laser, 'Laser', ink],
    [mask, w >= 545 ? 'Slit filters' : 'Two slits', ink],
    [filter, 'Analyzer', gold],
    [detector, 'Detector', mint],
  ];
  let last;
  for (const [x, name, tone] of names) {
    text(name, x, label, tone, 'center', labelSize / fs);
    const halfWidth = ctx.measureText(name).width / 2;
    if (last) {
      const gap = x - halfWidth - last;
      const tip = last + gap / 2;
      const d = Math.min(gap * 0.24, labelSize * 0.45);
      line(tip - d, label, tip + d, label, '#7c9caf');
      line(tip + d * 0.25, label - d * 0.7, tip + d, label, '#7c9caf');
      line(tip + d * 0.25, label + d * 0.7, tip + d, label, '#7c9caf');
    }
    last = x + halfWidth;
  }
  ctx.save();
  ctx.translate(0, mini.y);
  function line(x1, y1, x2, y2, color, thickness = 1.5) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.stroke();
  }
  function plate(x, width, height, fill, border, r) {
    ctx.beginPath();
    ctx.roundRect(x - width / 2, -height / 2, width, height, r);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // A collimated beam covers both apertures. Straight phase fronts on
  // the incident side give way to diffraction at the pair of slits.
  const half = h * 0.38;
  const green = ctx.createLinearGradient(0, -half, 0, half);
  for (const [stop, a] of [
    [0, '00'],
    [0.2, '43'],
    [0.5, '64'],
    [0.8, '43'],
    [1, '00'],
  ])
    green.addColorStop(stop, optics.color + a);
  ctx.fillStyle = green;
  const mouth = laser + w * 0.048;
  ctx.fillRect(mouth, -half, mask - mouth, 2 * half);
  const front = mask - unit * 0.68;
  const waveCount = Math.min(7, Math.max(3, Math.round((front - mouth) / 16)));
  for (let j = 0; j < waveCount; j++) {
    const x = mouth + ((j + 1) * (front - mouth)) / (waveCount + 1);
    line(x, -half * 0.8, x, half * 0.8, '#83ffc4aa', Math.max(1.5, unit * 0.055));
  }
  const metal = ctx.createLinearGradient(0, -half, 0, half);
  metal.addColorStop(0, '#7593a8');
  metal.addColorStop(0.4, '#213f57');
  metal.addColorStop(1, '#0a1728');
  plate(laser, w * 0.1, 1.8 * half, metal, '#7c9caf', unit * 0.23);
  line(mouth, -half * 0.85, mouth, half * 0.85, '#8effbe', Math.max(2.5, unit * 0.12));
  // The input polarization bisects the two slit axes.
  line(laser - unit * 0.4, unit * 0.4, laser + unit * 0.4, -unit * 0.4, '#beffdb', Math.max(2, unit * 0.094));

  ctx.drawImage(optics.incident, mask, -h / 2, filter - mask, h);
  const opening = h * optics.slitOffset;
  const r = Math.min(opening * 0.76, unit * 0.67);
  const wall = Math.max(3, unit * 0.17);
  for (const [a, b] of [
    [-h / 2, -opening - r],
    [-opening + r, opening - r],
    [opening + r, h / 2],
  ])
    line(mask, a, mask, b, ink, wall);
  for (const sign of [-1, 1]) {
    const isH = (sign === -1) === (bench.horizontalSlit === 'upper');
    const tone = isH ? blue : gold;
    const dy = sign * opening,
      dx = isH ? r * 0.63 : 0,
      lift = isH ? 0 : r * 0.63;
    ctx.beginPath();
    ctx.arc(mask, dy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#071624';
    ctx.fill();
    ctx.strokeStyle = tone;
    ctx.lineWidth = Math.max(1.4, r * 0.09);
    ctx.stroke();
    line(mask - dx, dy - lift, mask + dx, dy + lift, tone, Math.max(2, r * 0.18));
  }

  const face = Math.min(0.085 * w, 0.42 * h);
  const edge = detector - face / 2;
  drawProfile(ctx, optics, cross, filter, -h / 2, edge - filter, h);
  const fade = ctx.createLinearGradient(filter, 0, edge, 0);
  fade.addColorStop(0, '#091925de');
  fade.addColorStop(1, '#09192591');
  ctx.fillStyle = fade;
  ctx.fillRect(filter, -h / 2, edge - filter, h);
  plate(detector, face, h, '#020d15', mint, Math.min(6, 0.06 * h));
  ctx.save();
  ctx.clip();
  drawProfile(ctx, optics, cross, edge, -h / 2, face, h);
  ctx.restore();

  // A side view of the third sheet with a face-on view of its axis.
  plate(filter, Math.max(5, unit * 0.22), h, '#153d4f', mint, 3);
  ctx.restore();
  drawDial(ctx, mini, bench.displayAngle, true);
}

export function drawEraser(ctx, w, h, bench, optics, text, fs) {
  const layout = dialLayout(w, h);
  const { top, bottom, key, y, header } = layout;
  const angle = bench.displayAngle;
  const { cross } = analyzer(angle);
  drawApparatus(ctx, w, layout, bench, optics, text, fs, cross);
  const rates = photonRates(bench.rate);
  const labelScale = Math.max(14, Math.min(fs, w / 21)) / fs;
  const face = w * 0.195;
  const height = bottom - top;
  for (const filtered of [false, true]) {
    const center = w * (filtered ? 0.83 : 0.17);
    const left = center - face / 2;
    const tone = filtered ? '#85f4d0' : '#bed6ec';
    text(filtered ? 'With analyzer' : 'No analyzer', center, header, tone, 'center', labelScale);
    const rate = filtered ? rates.withAnalyzer : rates.without;
    // Measure in the header font so fractional rates also fit on small phones.
    const inset = Math.max(w * 0.17, ctx.measureText(rate).width / 2 + 4);
    text(rate, filtered ? w - inset : inset, key, tone, 'center', labelScale);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left, top, face, height, fs * 0.4);
    ctx.fillStyle = '#020d15';
    ctx.fill();
    ctx.strokeStyle = filtered ? '#85f4d0' : '#779dbd';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.clip();
    drawProfile(ctx, optics, cross, left, top, face, height, filtered);
    ctx.restore();
    for (const sign of [-1, 1]) {
      const edge = center + (sign * face) / 2;
      ctx.beginPath();
      ctx.moveTo(edge + sign * 2, y);
      ctx.lineTo(edge + sign * (2 + fs * 0.41), y - fs * 0.23);
      ctx.lineTo(edge + sign * (2 + fs * 0.41), y + fs * 0.23);
      ctx.fillStyle = '#ffdb94';
      ctx.fill();
    }
  }
  drawDial(ctx, layout, angle);
  text(Math.round(angle) + '°', w / 2, key, '#ffdb94', 'center', 1.13);
}
