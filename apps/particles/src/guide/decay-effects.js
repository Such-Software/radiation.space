import { bead, glow } from '../material.js';

export const clamp = (x) => Math.min(1, Math.max(0, x));
export const ease = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const tau = 2 * Math.PI;

export function decayLabel(c, w, h, title, x, y, color) {
  c.save();
  const size = Math.max(16, Math.min(21, Math.min(w, h) / 21));
  c.font = `700 ${size}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const half = c.measureText(title).width / 2 + 9;
  x = Math.max(half + 2, Math.min(w - half - 2, x));
  y = Math.max(size, Math.min(h - size, y));
  c.fillStyle = '#0b1425ed';
  c.strokeStyle = color + '80';
  c.lineWidth = 1;
  c.beginPath();
  c.roundRect(x - half, y - size * 0.72, half * 2, size * 1.44, size * 0.72);
  c.fill();
  c.stroke();
  c.fillStyle = '#f3faff';
  c.fillText(title, x, y);
  c.restore();
}

// A short exposure effect at the event site. The rings represent neither
// secondary radiation nor the paths of the outgoing particles.
export function reactionFlash(c, x, y, r, dt, color) {
  if (dt < 0 || dt > 0.26) return;
  const u = dt / 0.26;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = (1 - u) ** 2;
  glow(c, x, y, r * (0.2 + 0.52 * u), color, 'cf');
  glow(c, x, y, r * 0.11, '#ffffff', 'ff');
  c.strokeStyle = color;
  for (const offset of [0, 0.28]) {
    const d = clamp((u - offset) / (1 - offset));
    if (!d) continue;
    c.lineWidth = 1.3;
    c.beginPath();
    c.ellipse(x, y, r * (0.06 + 0.7 * d), r * (0.03 + 0.46 * d), -0.42, 0, tau);
    c.stroke();
  }
  c.restore();
}

export function wake(c, x, y, angle, length, spread, color) {
  if (length < 1) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const tint = c.createLinearGradient(-length, 0, 0, 0);
  tint.addColorStop(0, color + '00');
  tint.addColorStop(0.64, color + '29');
  tint.addColorStop(1, color + 'ce');
  c.fillStyle = tint;
  c.beginPath();
  c.moveTo(-length, 0);
  c.quadraticCurveTo(-length * 0.32, -spread, 0, 0);
  c.quadraticCurveTo(-length * 0.32, spread, -length, 0);
  c.fill();
  c.restore();
}

// A turning hemisphere is a visual key to the identity change. It is
// confined to the selected site, with the glow behind the opaque face.
export function spotlight(c, x, y, r, strength, before, after, turn) {
  if (!strength) return;
  const face = Math.cos(Math.PI * turn);
  const current = face > 0 ? before : after;
  c.save();
  c.translate(x, y);
  c.globalAlpha = strength;
  glow(c, 0, 0, r * 1.9, current.tint, 'cb');
  const rim = c.createLinearGradient(-r, -r, r, r);
  rim.addColorStop(0, before.tint);
  rim.addColorStop(0.42, '#ffffffa8');
  rim.addColorStop(1, after.tint);
  c.strokeStyle = rim;
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(0, 0, r + 4, 0, tau);
  c.stroke();
  bead(c, 0, 0, r, before.color);
  if (turn > 0) {
    c.save();
    c.beginPath();
    c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    c.ellipse(0, 0, Math.abs(face) * r, r, 0, Math.PI / 2, -Math.PI / 2, face > 0);
    c.closePath();
    c.clip();
    bead(c, 0, 0, r, after.color);
    c.restore();
    if (turn < 1) {
      c.save();
      c.globalAlpha *= Math.sin(Math.PI * turn);
      c.globalCompositeOperation = 'lighter';
      c.shadowColor = after.tint;
      c.shadowBlur = r * 0.16;
      c.lineWidth = Math.max(1.6, r * 0.032);
      c.beginPath();
      c.ellipse(0, 0, Math.abs(face) * r, r, 0, Math.PI / 2, -Math.PI / 2, face > 0);
      c.stroke();
      c.restore();
    }
  }
  // Carry the letter around the same meridian as its material.
  if (r >= 14 && Math.abs(face) > 0.05) {
    c.translate(-Math.sign(face) * Math.sin(Math.PI * turn) * r * 0.78, 0);
    c.scale(Math.abs(face), 1);
    c.font = `800 ${r * 1.15}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = current.kind === 'proton' ? '#fff6e9' : '#211f32';
    c.fillText(current.kind === 'proton' ? 'p' : 'n', 0, -r * 0.07);
  }
  c.restore();
}

// Use a common arrow scale within an event. Fade before the energy readout.
export function momentumArrow(c, size, x, y, vx, vy, color, t) {
  if (t < 0.72 || t >= 1) return;
  c.save();
  c.globalAlpha *= ease((t - 0.72) / 0.09) * (1 - ease((t - 0.95) / 0.05));
  c.translate(x, y);
  c.rotate(Math.atan2(vy, vx));
  const scale = Math.hypot(vx, vy);
  const start = size * 0.014;
  const length = size * 0.116 * scale;
  const tip = Math.min(length * 0.66, Math.max(6, Math.min(14, size * 0.027)));
  const thickness = Math.min(tip * 0.46, Math.max(2.5, size * 0.006));
  c.translate(start, 0);
  // One filled silhouette with a dark keyline stays legible over a
  // bright trail. Preserve relative lengths even for soft neutrinos.
  const paint = c.createLinearGradient(0, 0, length, 0);
  paint.addColorStop(0, color + 'a0');
  paint.addColorStop(0.68, color);
  paint.addColorStop(1, '#ffffff');
  c.beginPath();
  c.moveTo(0, -thickness / 2);
  c.lineTo(length - tip * 0.8, -thickness / 2);
  c.lineTo(length - tip, -tip * 0.56);
  c.lineTo(length, 0);
  c.lineTo(length - tip, tip * 0.56);
  c.lineTo(length - tip * 0.8, thickness / 2);
  c.lineTo(0, thickness / 2);
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = Math.min(3, tip * 0.38);
  c.strokeStyle = '#05101df0';
  c.stroke();
  c.shadowBlur = Math.min(11, size * 0.022);
  c.shadowColor = color;
  c.fillStyle = paint;
  c.fill();
  c.restore();
}
