// A slice through the electrostatic field, in the same scaled coordinates
// as the 1s samples. Use the average bound density, never the blue markers
// (those are examples of measurement outcomes, not fixed point charges).
export const densityLength = 0.148;

export function fieldAt(x, y, ion) {
  const r = Math.hypot(x, y);
  const s = r / (densityLength * ion.shell);
  // Gauss's law: integral of the radial probability s² exp(-s) / 2.
  const outside = (1 + s + 0.5 * s * s) * Math.exp(-s);
  const enclosed = ion.charge + (2 - ion.charge) * outside;
  const radial = enclosed / Math.max(r, 0.001) ** 3;
  let ex = x * radial,
    ey = y * radial;
  if (ion.free) {
    const dx = x - ion.free.x,
      dy = y - ion.free.y;
    const f = ion.free.weight / Math.max(Math.hypot(dx, dy), 0.075) ** 3;
    ex -= f * dx;
    ey -= f * dy;
  }
  return [ex, ey];
}

function direction(x, y, ion) {
  const [ex, ey] = fieldAt(x, y, ion);
  const magnitude = Math.max(1e-10, Math.hypot(ex, ey));
  return [ex / magnitude, ey / magnitude];
}

// Integrate along E, independent of the particle's velocity. In both
// ionization and capture, arrows run from the ion toward the free electron.
export function fieldLine(angle, ion) {
  const points = [];
  const separation = ion.free ? Math.hypot(ion.free.x, ion.free.y) : 0;
  // Allow a line to loop away from both charges and then come back.
  const reach = Math.max(3, separation * 2.6);
  let x = 0.37 * Math.cos(angle),
    y = 0.37 * Math.sin(angle);
  const limit = ion.free ? 230 : 32;
  for (let i = 0; i <= limit; i++) {
    points.push([x, y]);
    const gap = ion.free ? Math.hypot(x - ion.free.x, y - ion.free.y) : Infinity;
    const radius = Math.hypot(x, y);
    if (gap < 0.09 || radius > reach) break;
    // Larger steps in the nearly straight section between widely
    // separated charges. Always resolve the bends close to each charge.
    const step = Math.max(0.036, Math.min(radius - 0.7, gap) * 0.09);
    const [a, b] = direction(x, y, ion);
    const [u, v] = direction(x + (step * a) / 2, y + (step * b) / 2, ion);
    if (u * a + v * b < 0.1) break;
    x += step * u;
    y += step * v;
  }
  return points;
}

export function drawIonField(c, cx, cy, r, ion, w, top, bottom) {
  c.save();
  c.beginPath();
  c.rect(0, top, w, bottom - top);
  c.clip();
  c.translate(cx, cy);
  c.lineCap = c.lineJoin = 'round';
  const inner = c.createRadialGradient(0, 0, r * 0.36, 0, 0, r * 0.87);
  inner.addColorStop(0, '#ffc87500');
  inner.addColorStop(0.33, '#ffc87583');
  inner.addColorStop(1, '#ffc87500');
  const separation = ion.free ? Math.hypot(ion.free.x, ion.free.y) : 0;
  const reach = 1.47 + Math.max(0, separation * 1.35 - 1.47) * (ion.free?.weight ?? 0);
  const field = c.createRadialGradient(0, 0, 0, 0, 0, r * reach);
  field.addColorStop(0.36 / reach, '#ffd28200');
  field.addColorStop(0.68 / reach, '#ffc162b8');
  field.addColorStop(1 / reach, '#ffda94ba');
  field.addColorStop(1, '#ffbe6200');
  let end;
  if (ion.free) {
    const x = ion.free.x * r,
      y = ion.free.y * r;
    end = c.createRadialGradient(x, y, 0, x, y, r * Math.max(0.82, separation * 0.69));
    end.addColorStop(0, '#b3eeffec');
    end.addColorStop(0.52, '#62c6ffb0');
    end.addColorStop(1, '#62c6ff00');
  }
  const tip = Math.max(3, Math.min(6, r * 0.042));
  const width = Math.max(1.15, tip * 0.31);
  const opacity = c.globalAlpha;
  for (let k = 0; k < 20; k++) {
    const angle = ((k + 0.5) * Math.PI) / 10;
    const weight = Math.min(1, Math.max(0, ion.charge - (k % 2)));
    c.lineWidth = width;
    const line = fieldLine(angle, ion);
    c.beginPath();
    for (const [x, y] of line) c.lineTo(r * x, r * y);
    if (weight < 1) {
      c.globalAlpha = opacity * (1 - weight);
      c.strokeStyle = inner;
      c.stroke();
    }
    if (!weight) continue;
    c.strokeStyle = field;
    c.globalAlpha = opacity * weight;
    c.stroke();
    if (end) {
      c.strokeStyle = end;
      c.globalAlpha *= ion.free.weight;
      c.stroke();
    }
    const j = Math.min(17, Math.floor(line.length * 0.55));
    if (j < 3) continue;
    const [x, y] = line[j];
    const [dx, dy] = direction(x, y, ion);
    c.globalAlpha = opacity * weight;
    c.strokeStyle = '#ffda91';
    c.lineWidth = width * 1.22;
    c.beginPath();
    c.moveTo(x * r - tip * (dx + dy * 0.64), y * r - tip * (dy - dx * 0.64));
    c.lineTo(x * r, y * r);
    c.lineTo(x * r - tip * (dx - dy * 0.64), y * r - tip * (dy + dx * 0.64));
    c.stroke();
  }
  // The field is the first layer on the transparent scene. Feather its
  // edges before adding the atomic cloud, particles and energy readout.
  c.translate(-cx, -cy);
  const fade = c.createLinearGradient(0, top, 0, bottom);
  fade.addColorStop(0, '#0000');
  fade.addColorStop(0.11, '#000');
  fade.addColorStop(0.89, '#000');
  fade.addColorStop(1, '#0000');
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = fade;
  c.fillRect(0, top, w, bottom - top);
  c.restore();
}
