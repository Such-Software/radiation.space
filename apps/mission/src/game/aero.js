/**
 * The aerocapture scene, side view: Mars's limb across the bottom, a thin atmosphere with the
 * corridor's two soft boundaries, the ship with its heat glow, and two bars (capture and heating)
 * with no numbers. The physics is sim/aero.js.
 */
import { load } from '../sim/aero.js';
import { drawCraft, drawStars, starfield } from './craft.js';
import { rgba } from './view.js';

export function createAeroRenderer(C) {
  const stars = starfield(220, 23);
  const plasma = [];

  function layout(box) {
    const portrait = box.h > box.w;
    const shipX = portrait ? box.w * 0.36 : box.w * 0.3;
    const mid = box.h * (portrait ? 0.5 : 0.52);
    const k = (box.h * (portrait ? 0.3 : 0.34)) / 34; // pixels per corridor unit
    return { portrait, shipX, mid, k, scale: Math.min(portrait ? 0.9 : 1.3, box.h / 560) };
  }

  /** @param {object} s scene state: sim, time, still */
  function draw(ctx, box, s) {
    const dpr = box.dpr;
    const a = s.sim;
    const L = layout(box);
    const u = Math.max(1, Math.min(2.2, box.w / 1700));
    const yOf = (h) => L.mid - h * L.k;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, box.w, box.h);
    drawStars(ctx, stars, box.w, box.h * 0.7, { dx: s.still ? 0 : -a.x * 60 });

    // the limb: a large circle below, the corridor edges at constant height over it
    const Rp = box.w * 2.2;
    const ground = yOf(-a.w - 26);
    const cx = L.shipX,
      cy = ground + Rp;
    const curve = (h) => {
      const R = Rp + (yOf(-a.w - 26) - yOf(h));
      return R;
    };
    // atmosphere glow
    const atm = ctx.createRadialGradient(cx, cy, Rp - 4, cx, cy, curve(a.w + 18));
    atm.addColorStop(0, 'rgba(232,140,96,0.42)');
    atm.addColorStop(0.45, 'rgba(232,140,96,0.13)');
    atm.addColorStop(1, 'rgba(232,140,96,0)');
    ctx.fillStyle = atm;
    ctx.beginPath();
    ctx.arc(cx, cy, curve(a.w + 18), 0, Math.PI * 2);
    ctx.fill();
    // the planet
    const pg = ctx.createLinearGradient(0, ground, 0, ground + box.h * 0.4);
    pg.addColorStop(0, '#a35a3a');
    pg.addColorStop(1, '#3a1c12');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(cx, cy, Rp, 0, Math.PI * 2);
    ctx.fill();
    // surface marks scroll by
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Rp, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(30,12,6,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const ang = -Math.PI / 2 + ((((i * 0.11 - a.x * 0.02) % 1.98) + 1.98) % 1.98) - 0.99;
      const r = Rp - 14 - (i % 4) * 9;
      ctx.beginPath();
      ctx.ellipse(
        cx + r * Math.cos(ang),
        cy + r * Math.sin(ang),
        18 + (i % 3) * 10,
        4 + (i % 2) * 2,
        ang + Math.PI / 2,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
    ctx.restore();
    // the corridor's edges
    ctx.lineWidth = 1.5;
    for (const h of [a.w, -a.w]) {
      ctx.strokeStyle = rgba(C.ink2, 0.45);
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(cx, cy, curve(h), -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const inBand = Math.abs(a.h) <= a.w;
    ctx.fillStyle = rgba(C.accInk, inBand ? 0.06 : 0.03);
    ctx.beginPath();
    ctx.arc(cx, cy, curve(a.w), -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9);
    ctx.arc(cx, cy, curve(-a.w), -Math.PI / 2 + 0.9, -Math.PI / 2 - 0.9, true);
    ctx.closePath();
    ctx.fill();
    ctx.font = `${12 * u}px ${C.sans}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = C.muted;
    const lx = box.w - 16;
    ctx.fillText('Too high: skip back to space', lx, yOf(a.w) - 8);
    ctx.fillText('Too deep: too much heat', lx, yOf(-a.w) + 18);

    // the ship, nose along its flight path, and its plasma trail
    const y = yOf(a.h);
    const ang = Math.atan2(-a.vh * L.k, 260 * a.v);
    const ld = load(a);
    const glow = Math.max(0, Math.min(1.4, ld * 0.7 - 0.05)) * (a.phase === 'fly' ? 1 : 0.4);
    if (!s.still && a.phase === 'fly') {
      plasma.push({ x: L.shipX, y, a: glow });
      if (plasma.length > 70) plasma.shift();
    }
    for (let i = 0; i < plasma.length; i++) {
      const p = plasma[i];
      const age = plasma.length - i;
      p.x -= s.still ? 0 : 3.2 * a.v;
      ctx.fillStyle = rgba(C.warn, Math.max(0, 0.32 * p.a * (1 - age / 70)));
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3 + 5 * p.a * (1 - age / 70), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(L.shipX, y);
    ctx.rotate(ang);
    drawCraft(ctx, C, { scale: L.scale, heat: glow, shield: true, t: s.time, rcs: 0 });
    ctx.restore();
    // lift arrow
    if (a.u && a.phase === 'fly') {
      ctx.strokeStyle = rgba(C.accInk, 0.8);
      ctx.lineWidth = 2;
      const d = -Math.sign(a.u) * (26 + 18 * Math.abs(a.u));
      ctx.beginPath();
      ctx.moveTo(L.shipX, y + Math.sign(d) * 22 * L.scale);
      ctx.lineTo(L.shipX, y + d * L.scale + Math.sign(d) * 22 * L.scale);
      ctx.stroke();
    }

    // bars
    const bw = Math.min(260 * u, box.w * 0.38),
      bx = L.portrait ? (box.w - bw) / 2 : 24,
      by = L.portrait ? 150 : 96;
    const bar = (yy, label, f, col) => {
      ctx.fillStyle = C.muted;
      ctx.textAlign = 'left';
      ctx.font = `${12 * u}px ${C.sans}`;
      ctx.fillText(label, bx, yy - 6);
      ctx.fillStyle = '#1a1e26';
      ctx.fillRect(bx, yy, bw, 8);
      ctx.fillStyle = col;
      ctx.fillRect(bx, yy, bw * Math.max(0, Math.min(1, f)), 8);
    };
    bar(by, 'Capture', a.capture, C.accInk);
    bar(by + 34, 'Heating', a.heat, C.warn);
  }

  return { draw, layout, reset: () => (plasma.length = 0) };
}
