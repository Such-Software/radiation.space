import { glow } from '../material.js';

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
