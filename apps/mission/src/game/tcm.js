/**
 * The course-correction scene: the ship from outside, the burn attitude as a cone, and a scope
 * with the predicted arrival at Mars against the target window. The physics is sim/tcm.js.
 */
import { tcmMiss, tcmTol } from '../sim/tcm.js';
import { setting } from '../settings.js';
import { drawCraft, drawStars, starfield } from './craft.js';
import { rgba } from './view.js';

const TAU = Math.PI * 2;

export function createTcmRenderer(C) {
  const stars = starfield(260, 11);
  const trail = [];

  /** Where the ship sits and how big, for a box (and for the mouse's up and down). */
  function layout(box) {
    const portrait = box.h > box.w;
    const scope = portrait
      ? {
          x: box.w / 2,
          y: box.h - Math.min(150, box.h * 0.2) - 24,
          r: Math.min(120, box.h * 0.17, box.w * 0.34),
        }
      : {
          x: box.w - Math.min(190, box.w * 0.17) - 30,
          y: box.h / 2 + 10,
          r: Math.min(160, box.h * 0.26, box.w * 0.15),
        };
    const ship = portrait
      ? { x: box.w / 2, y: box.h * 0.4, s: Math.min(1.5, box.w / 300) }
      : { x: box.w * 0.42, y: box.h * 0.52, s: Math.min(2.1, box.h / 380, box.w / 640) };
    return { portrait, scope, ship };
  }

  /**
   * @param {object} s scene state: sim (tcm state), n (1 or 2), burnAngle (rad, math sense),
   *   time, still
   */
  function draw(ctx, box, s) {
    const dpr = box.dpr;
    const { sim } = s;
    const L = layout(box);
    const ui = Math.max(1, Math.min(2.2, box.w / 1700));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, box.w, box.h);
    drawStars(ctx, stars, box.w, box.h, { dx: s.still ? 0 : -s.time * 4 });
    // the Sun, far off to one side
    const sg = ctx.createRadialGradient(
      -box.w * 0.1,
      box.h * 0.15,
      0,
      -box.w * 0.1,
      box.h * 0.15,
      box.w * 0.55,
    );
    sg.addColorStop(0, rgba(C.warn, 0.12));
    sg.addColorStop(1, rgba(C.warn, 0));
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, box.w, box.h);

    const { x: sx, y: sy, s: k } = L.ship;
    const burn = s.burnAngle;
    const tol = tcmTol();
    const reach = Math.min(box.w * 0.4, box.h * 0.42);
    // the burn cone
    const ok = Math.abs(sim.err) < tol;
    ctx.fillStyle = rgba(C.accInk, sim.phase === 'burn' ? (ok ? 0.16 : 0.07) : ok ? 0.14 : 0.08);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, reach, -burn - tol, -burn + tol);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(C.accInk, 0.7);
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(-burn) * reach, sy + Math.sin(-burn) * reach);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = C.accInk;
    ctx.font = `500 ${13 * ui}px ${C.sans}`;
    ctx.textAlign = 'center';
    const lx = Math.max(56, Math.min(box.w - 56, sx + Math.cos(-burn) * (reach + 16)));
    ctx.fillText('Burn attitude', lx, sy + Math.sin(-burn) * (reach + 16) - 4);
    // the nose direction
    const att = burn + sim.err;
    ctx.strokeStyle = ok ? rgba(C.accInk, 0.9) : rgba(C.ink, 0.5);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(-att) * 72 * k, sy + Math.sin(-att) * 72 * k);
    ctx.lineTo(sx + Math.cos(-att) * reach * 0.8, sy + Math.sin(-att) * reach * 0.8);
    ctx.stroke();
    // the ship
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-att);
    drawCraft(ctx, C, { scale: k, rcs: sim.u, burn: sim.phase === 'burn' ? 1 : 0, t: s.time });
    ctx.restore();

    // the scope: predicted arrival against the target window
    const { x: px, y: py, r } = L.scope;
    ctx.fillStyle = rgba(C.surface, 0.85);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px, py, r + 14, 0, TAU);
    ctx.fill();
    ctx.stroke();
    const u = r / 3.6; // window radii to pixels
    // Mars and its target window
    const mg = ctx.createRadialGradient(px - u * 0.3, py - u * 0.3, 0, px, py, u * 0.9);
    mg.addColorStop(0, '#e9a27c');
    mg.addColorStop(1, '#8a4a2f');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(px, py, u * 0.7, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(C.accInk, 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, u, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = rgba(C.ink2, 0.2);
    ctx.lineWidth = 1;
    for (const m of [2, 3]) {
      ctx.beginPath();
      ctx.arc(px, py, u * m, 0, TAU);
      ctx.stroke();
    }
    // the marker and its trail
    const mx = px + sim.x * u,
      my = py - sim.y * u;
    if (!trail.length || Math.hypot(trail[trail.length - 1].x - mx, trail[trail.length - 1].y - my) > 2)
      trail.push({ x: mx, y: my });
    if (trail.length > 200) trail.shift();
    ctx.strokeStyle = rgba(C.warn, 0.6);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    trail.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    const hit = tcmMiss(sim) < 1;
    ctx.fillStyle = hit ? C.accInk : C.warn;
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#05070b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = C.ink2;
    ctx.font = `${12 * ui}px ${C.sans}`;
    ctx.textAlign = 'center';
    ctx.fillText('Predicted arrival at Mars', px, py - r - 22);

    // fuel and the burn window
    const c = setting('tcm');
    const fw = Math.min(220 * ui, box.w * 0.5),
      fx = L.portrait ? box.w / 2 - fw / 2 : 24,
      fy = L.portrait ? 132 : box.h - 46;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.font = `${12 * ui}px ${C.sans}`;
    ctx.fillText('Fuel', fx, fy - 8);
    ctx.fillStyle = '#1a1e26';
    ctx.fillRect(fx, fy, fw, 8);
    ctx.fillStyle = sim.fuel < 25 ? C.warn : C.accInk;
    ctx.fillRect(fx, fy, (fw * sim.fuel) / c.fuelStart, 8);
    ctx.fillStyle = rgba(C.ink, 0.5);
    ctx.fillRect(fx + (fw * sim.fuel0) / c.fuelStart, fy - 3, 1.5, 14);
    if (sim.phase === 'turn') {
      ctx.fillStyle = sim.left < 5 ? C.warn : C.ink2;
      ctx.textAlign = L.portrait ? 'center' : 'left';
      ctx.fillText(
        `Burn window closes in ${Math.max(0, Math.ceil(sim.left))} s`,
        L.portrait ? box.w / 2 : fx,
        fy - 28,
      );
      if (sim.settle > 0) {
        ctx.strokeStyle = C.accInk;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx, sy, 100 * k, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, sim.settle / c.settleSec));
        ctx.stroke();
      }
    }
  }

  return { draw, layout, reset: () => (trail.length = 0) };
}
