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

export function dialLayout(w, h) {
  const fs = Math.max(16, Math.min(26, w / 24, h / 16));
  const top = Math.max(fs * 0.8, h * 0.057) + 1.33 * fs;
  const title = Math.max(h * 0.838, h - 3.6 * fs);
  const key = Math.max(h * 0.749, title - 2 * fs);
  const bottom = key - 1.15 * fs;
  const radius = Math.min(w * 0.173, (bottom - top) * 0.49);
  return { x: w / 2, y: (top + bottom) / 2, radius, top, bottom, key };
}

// A polarizer has an axis, so opposite ends of the dial are equivalent.
export function dialAngle(dx, dy) {
  const deg = Math.round(Math.atan2(-dy, dx) / radians / 5) * 5;
  return (deg + 180) % 180;
}

function drawDial(ctx, layout, angle) {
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
  ring(1, '#49637b', 1.3);
  ring(0.81, '#7696aa88', 1);
  for (let j = 0; j < 72; j++) {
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
  for (let j = -10; j <= 10; j++) {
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
    ctx.arc(sign * 0.92 * r, 0, Math.max(4, r * 0.054), 0, Math.PI * 2);
    ctx.fillStyle = '#ebfff9';
    ctx.fill();
  }
  ring(0.1, '#85f4d0', 2);
  ctx.fillStyle = '#09212a';
  ctx.fill();
  ctx.restore();
}

export function drawEraser(ctx, w, h, bench, optics, text, header, fs) {
  const layout = dialLayout(w, h);
  const { top, bottom, key, y } = layout;
  const { single, matched, color } = optics;
  const angle = bench.displayAngle;
  const { cross } = analyzer(angle);
  const face = w * 0.195;
  const height = bottom - top;
  const scale = ctx.getTransform().d;
  const rows = Math.max(1, Math.ceil(height * scale));
  // Both panels show predicted irradiance. Rates refer to the whole beam,
  // including the tails that extend outside this crop.
  for (const filtered of [false, true]) {
    const center = w * (filtered ? 0.845 : 0.155);
    const left = center - face / 2;
    const tone = filtered ? '#85f4d0' : '#bed6ec';
    text(filtered ? 'After' : 'Before', center, header, tone);
    text(bench.rate * (filtered ? 0.5 : 1) + '/s', center, key, tone);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left, top, face, height, fs * 0.4);
    ctx.fillStyle = '#020d15';
    ctx.fill();
    ctx.strokeStyle = filtered ? '#85f4d0' : '#779dbd';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = color;
    for (let i = 0; i < rows; i++) {
      const j = Math.floor(((i + 0.5) * single.length) / rows);
      ctx.globalAlpha = filtered ? projected(single[j], matched[j], cross) : single[j];
      ctx.fillRect(left, (Math.round(top * scale) + i) / scale, face, 1 / scale);
    }
    ctx.restore();
    // The same row on both screens. Contrast can change even when
    // the mean count rate is unchanged.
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
  text('Analyzer', w / 2, header, '#ffdb94');
  text(Math.round(angle) + '°', w / 2, key, '#ffdb94', 'center', 1.13);
}
