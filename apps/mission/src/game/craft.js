/**
 * The ship seen from outside, for the course corrections and the aerocapture: a habitat cylinder
 * with a heat shield at the nose, a truss, radiators and an engine. Drawn in local coordinates,
 * nose toward +x, about 120 units long.
 */
import { rgba } from './view.js';

export function drawCraft(ctx, C, { scale = 1, rcs = 0, burn = 0, heat = 0, shield = false, t = 0 } = {}) {
  ctx.save();
  ctx.scale(scale, scale);
  // engine plume
  if (burn > 0) {
    const L = 70 + 20 * Math.sin(t * 40) * 0.3;
    const g = ctx.createLinearGradient(-64, 0, -64 - L, 0);
    g.addColorStop(0, rgba('#fff4d6', 0.95 * burn));
    g.addColorStop(0.25, rgba(C.warn, 0.75 * burn));
    g.addColorStop(1, rgba(C.warn, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-60, -7);
    ctx.quadraticCurveTo(-64 - L * 0.5, -16, -64 - L, 0);
    ctx.quadraticCurveTo(-64 - L * 0.5, 16, -60, 7);
    ctx.fill();
  }
  // radiators
  ctx.fillStyle = '#1c2330';
  ctx.strokeStyle = '#59606c';
  ctx.lineWidth = 1;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.rect(-36, s > 0 ? 12 : -40, 30, 28);
    ctx.fill();
    ctx.stroke();
    for (let k = 1; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(-36 + k * 7.5, s > 0 ? 12 : -40);
      ctx.lineTo(-36 + k * 7.5, s > 0 ? 40 : -12);
      ctx.stroke();
    }
  }
  // truss
  ctx.strokeStyle = '#6b7280';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-50, -5);
  ctx.lineTo(-6, -5);
  ctx.moveTo(-50, 5);
  ctx.lineTo(-6, 5);
  for (let x = -50; x < -6; x += 11) {
    ctx.moveTo(x, -5);
    ctx.lineTo(x + 11, 5);
  }
  ctx.stroke();
  // engine bell
  ctx.fillStyle = '#3a404c';
  ctx.beginPath();
  ctx.moveTo(-50, -6);
  ctx.lineTo(-64, -11);
  ctx.lineTo(-64, 11);
  ctx.lineTo(-50, 6);
  ctx.fill();
  // habitat
  const hg = ctx.createLinearGradient(0, -16, 0, 16);
  hg.addColorStop(0, '#e9e6df');
  hg.addColorStop(1, '#9d9a93');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.roundRect(-8, -15, 56, 30, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(5,7,11,0.55)';
  for (let k = 0; k < 3; k++) ctx.fillRect(4 + k * 13, -3, 6, 6);
  // nose: heat shield or docking cone
  ctx.fillStyle = shield ? '#5a4a3c' : '#c9c6bf';
  ctx.beginPath();
  ctx.moveTo(48, -15);
  ctx.quadraticCurveTo(66, 0, 48, 15);
  ctx.closePath();
  ctx.fill();
  // heating glow on the shield
  if (heat > 0) {
    const g = ctx.createRadialGradient(62, 0, 2, 62, 0, 46);
    g.addColorStop(0, rgba('#fff1cf', Math.min(1, 0.9 * heat)));
    g.addColorStop(0.4, rgba(C.warn, Math.min(1, 0.6 * heat)));
    g.addColorStop(1, rgba(C.warn, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(62, 0, 46, 0, Math.PI * 2);
    ctx.fill();
  }
  // thruster puffs: rcs > 0 turns the nose up (counterclockwise on screen)
  if (rcs) {
    const a = Math.min(1, Math.abs(rcs));
    ctx.fillStyle = `rgba(240,239,236,${0.55 * a})`;
    const s = Math.sign(rcs);
    for (const [x, y] of [
      [44, 18 * s],
      [-44, -16 * s],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 3 + 3 * a, 0, Math.PI * 2);
      ctx.arc(x, y + 6 * Math.sign(y), 2 + 2 * a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A fixed field of stars for a scene, from a seed. */
export function starfield(n, seed = 7) {
  let a = seed;
  const r = () => (a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296;
  return Array.from({ length: n }, () => ({ x: r(), y: r(), m: r() }));
}

export function drawStars(ctx, stars, w, h, { dx = 0, dy = 0 } = {}) {
  for (const s of stars) {
    const x = (((s.x * w + dx) % w) + w) % w,
      y = (((s.y * h + dy) % h) + h) % h;
    ctx.fillStyle = `rgba(240,239,236,${0.15 + 0.55 * s.m * s.m})`;
    const z = s.m > 0.92 ? 1.6 : 1;
    ctx.fillRect(x, y, z, z);
  }
}
