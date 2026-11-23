/**
 * The course-correction scene: the ship from outside, the burn attitude as a cone, and a scope
 * with the predicted arrival at Mars against the target window. The physics is sim/tcm.js.
 *
 * Feedback is drawn, never shaken (the art direction rules out camera shake): a cue under the
 * ship says what to do now, the cone lights while the nose is in it, a ring fills while the ship
 * settles, the engine lights with one soft flash, the stars stream past during the burn, and the
 * scope answers the result with rings from the marker.
 */
import { tcmMiss, tcmTol } from '../sim/tcm.js';
import { setting } from '../settings.js';
import { drawCraft, starfield } from './craft.js';
import { rgba } from './view.js';

const TAU = Math.PI * 2;
const MARS_LIGHT = '#e9a27c';
const MARS_DARK = '#8a4a2f';

export function createTcmRenderer(C) {
  const stars = starfield(260, 11);
  const trail = [];
  let fx = { phase: '', ignitedAt: -10, doneAt: -10, last: 0, drift: 0, okSince: -10 };

  /** Where the ship sits and how big, for a box (and for the mouse's up and down). */
  function layout(box) {
    const portrait = box.h > box.w;
    const ui = Math.max(1, Math.min(2.2, box.w / 1700));
    const scope = portrait
      ? {
          x: box.w / 2,
          y: box.h - Math.min(150, box.h * 0.2) - 24,
          r: Math.min(120, box.h * 0.17, box.w * 0.34),
        }
      : {
          x: box.w - Math.min(190 * ui, box.w * 0.17) - 30 * ui,
          y: box.h / 2 + 10,
          r: Math.min(160 * ui, box.h * 0.26, box.w * 0.15),
        };
    const ship = portrait
      ? { x: box.w / 2, y: box.h * 0.4, s: Math.min(1.5, box.w / 300) }
      : {
          x: box.w * 0.42,
          y: box.h * 0.52,
          s: Math.min(2.1 * Math.max(1, ui * 0.8), box.h / 380, box.w / 640),
        };
    return { portrait, scope, ship, ui };
  }

  /** Stars, streaming against the thrust while the engine burns. */
  function sky(ctx, box, s, nose, burning) {
    const v = burning ? 1 : 0;
    const ux = -Math.cos(-nose),
      uy = -Math.sin(-nose);
    const dx = fx.drift * ux + (s.still ? 0 : -s.time * 4),
      dy = fx.drift * uy;
    for (const st of stars) {
      const x = (((st.x * box.w + dx * (0.4 + st.m)) % box.w) + box.w) % box.w,
        y = (((st.y * box.h + dy * (0.4 + st.m)) % box.h) + box.h) % box.h;
      const a = 0.15 + 0.55 * st.m * st.m;
      if (v && !s.still) {
        const L = 6 + 22 * st.m;
        ctx.strokeStyle = `rgba(240,239,236,${a * 0.8})`;
        ctx.lineWidth = st.m > 0.92 ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - ux * L, y - uy * L);
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(240,239,236,${a})`;
        const z = st.m > 0.92 ? 1.6 : 1;
        ctx.fillRect(x, y, z, z);
      }
    }
  }

  /**
   * @param {object} s scene state: sim (tcm state), burnAngle (rad, math sense), time, still
   */
  function draw(ctx, box, s) {
    const dpr = box.dpr;
    const { sim } = s;
    const L = layout(box);
    const ui = L.ui;
    const dt = Math.max(0, Math.min(0.1, s.time - fx.last));
    fx.last = s.time;
    if (sim.phase !== fx.phase) {
      if (sim.phase === 'burn') fx.ignitedAt = s.time;
      if (sim.phase === 'done') fx.doneAt = s.time;
      fx.phase = sim.phase;
    }
    const burning = sim.phase === 'burn';
    if (burning) fx.drift += dt * 420;
    const tol = tcmTol();
    const ok = Math.abs(sim.err) < tol;
    if (!ok) fx.okSince = s.time;
    const burn = s.burnAngle;
    const att = burn + sim.err;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, box.w, box.h);
    sky(ctx, box, s, att, burning);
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
    const reach = Math.min(box.w * 0.4, box.h * 0.42);
    // the burn cone: brighter while the nose is in it, brightest while it burns there
    const lit = ok ? Math.min(1, (s.time - fx.okSince) / 0.25) : 0;
    const cone = ctx.createRadialGradient(sx, sy, 20 * k, sx, sy, reach);
    cone.addColorStop(0, rgba(C.accInk, 0.06 + 0.16 * lit + (burning && ok ? 0.08 : 0)));
    cone.addColorStop(1, rgba(C.accInk, 0.02 + 0.05 * lit));
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, reach, -burn - tol, -burn + tol);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(C.accInk, 0.25 + 0.5 * lit);
    ctx.lineWidth = 1;
    for (const e of [-tol, tol]) {
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(-burn + e) * 40 * k, sy + Math.sin(-burn + e) * 40 * k);
      ctx.lineTo(sx + Math.cos(-burn + e) * reach, sy + Math.sin(-burn + e) * reach);
      ctx.stroke();
    }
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
    ctx.textBaseline = 'alphabetic';
    // the cone's name sits beyond its tip, clear of the edges and inside the screen
    const lr = reach + 26 * ui;
    const lx = Math.max(64 * ui, Math.min(box.w - 64 * ui, sx + Math.cos(-burn) * lr));
    ctx.fillText('Burn attitude', lx, sy + Math.sin(-burn) * lr + 4 * ui);

    // the nose direction, with a chevron at its tip
    const noseCol = ok ? C.accInk : burning ? C.warn : rgba(C.ink, 0.6);
    const n0 = 72 * k,
      n1 = reach * 0.82;
    const nx = Math.cos(-att),
      ny = Math.sin(-att);
    ctx.strokeStyle = noseCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx + nx * n0, sy + ny * n0);
    ctx.lineTo(sx + nx * n1, sy + ny * n1);
    ctx.stroke();
    ctx.fillStyle = noseCol;
    ctx.beginPath();
    const tx = sx + nx * n1,
      ty = sy + ny * n1,
      w = 7 * ui;
    ctx.moveTo(tx + nx * 2 * w, ty + ny * 2 * w);
    ctx.lineTo(tx - ny * w, ty + nx * w);
    ctx.lineTo(tx + ny * w, ty - nx * w);
    ctx.closePath();
    ctx.fill();

    // ignition: one soft flash behind the engine
    const ig = s.time - fx.ignitedAt;
    if (ig >= 0 && ig < 0.7 && !s.still) {
      const ex = sx - nx * 64 * k,
        ey = sy - ny * 64 * k;
      const r = (30 + 140 * ig) * k;
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, r);
      g.addColorStop(0, rgba('#fff4d6', 0.55 * (1 - ig / 0.7)));
      g.addColorStop(0.5, rgba(C.warn, 0.25 * (1 - ig / 0.7)));
      g.addColorStop(1, rgba(C.warn, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, TAU);
      ctx.fill();
    }

    // the ship
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-att);
    const flick = s.still ? 1 : 0.85 + 0.15 * Math.sin(s.time * 47) * Math.sin(s.time * 29);
    drawCraft(ctx, C, { scale: k, rcs: sim.u, burn: burning ? flick : 0, t: s.time });
    ctx.restore();

    // settling: a ring fills around the ship while it holds still in the cone
    const c = setting('tcm');
    if (sim.phase === 'turn' && sim.settle > 0) {
      ctx.strokeStyle = rgba(C.accInk, 0.25);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, 100 * k, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = C.accInk;
      ctx.beginPath();
      ctx.arc(sx, sy, 100 * k, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, sim.settle / c.settleSec));
      ctx.stroke();
    }

    // what to do now, under the ship
    const cue =
      sim.phase === 'turn'
        ? ok
          ? ['Hold it steady', C.accInk]
          : ['Turn the nose into the cone', C.ink]
        : burning
          ? ok
            ? ['Burning: hold the nose in the cone', C.accInk]
            : ['Off the cone: steer back', C.warn]
          : null;
    if (cue) {
      ctx.font = `500 ${15 * ui}px ${C.sans}`;
      ctx.textAlign = 'center';
      const cy = L.portrait ? sy - 118 * k : sy + 118 * k + 14 * ui;
      ctx.fillStyle = rgba(C.bg, 0.65);
      const tw = ctx.measureText(cue[0]).width;
      ctx.beginPath();
      ctx.roundRect(sx - tw / 2 - 12 * ui, cy - 20 * ui, tw + 24 * ui, 30 * ui, 8 * ui);
      ctx.fill();
      ctx.fillStyle = cue[1];
      ctx.fillText(cue[0], sx, cy);
    }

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
    const miss = tcmMiss(sim);
    const inWin = miss < 1;
    // Mars and its target window
    const mg = ctx.createRadialGradient(px - u * 0.3, py - u * 0.3, 0, px, py, u * 0.9);
    mg.addColorStop(0, MARS_LIGHT);
    mg.addColorStop(1, MARS_DARK);
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(px, py, u * 0.7, 0, TAU);
    ctx.fill();
    if (inWin) {
      const wg = ctx.createRadialGradient(px, py, u * 0.7, px, py, u * 1.25);
      wg.addColorStop(0, rgba(C.accInk, 0));
      wg.addColorStop(0.6, rgba(C.accInk, s.still ? 0.18 : 0.12 + 0.08 * Math.sin(s.time * 6)));
      wg.addColorStop(1, rgba(C.accInk, 0));
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(px, py, u * 1.25, 0, TAU);
      ctx.fill();
    }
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
    // the marker, the way it still has to go, and its trail
    const mx = px + Math.max(-3.4, Math.min(3.4, sim.x)) * u,
      my = py - Math.max(-3.4, Math.min(3.4, sim.y)) * u;
    if (sim.phase === 'turn' && miss > 0.2) {
      ctx.strokeStyle = rgba(C.ink2, 0.3);
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!trail.length || Math.hypot(trail[trail.length - 1].x - mx, trail[trail.length - 1].y - my) > 2)
      trail.push({ x: mx, y: my });
    if (trail.length > 200) trail.shift();
    ctx.strokeStyle = rgba(C.warn, 0.6);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    trail.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.fillStyle = inWin ? C.accInk : C.warn;
    ctx.beginPath();
    ctx.arc(mx, my, 5 * Math.max(1, ui * 0.8), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = C.bg;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // the answer: rings from the marker, and the verdict over the scope
    const since = s.time - fx.doneAt;
    if (sim.phase === 'done' && since >= 0) {
      const col = inWin ? C.accInk : C.warn;
      if (!s.still)
        for (let i = 0; i < 3; i++) {
          const f = (since - i * 0.16) / 1.1;
          if (f <= 0 || f >= 1) continue;
          ctx.strokeStyle = rgba(col, 0.8 * (1 - f));
          ctx.lineWidth = 2.5 * (1 - f) + 0.5;
          ctx.beginPath();
          ctx.arc(mx, my, 6 + f * u * (inWin ? 2.2 : 1.4), 0, TAU);
          ctx.stroke();
        }
      const pop = s.still ? 1 : Math.min(1, since / 0.18);
      ctx.save();
      ctx.translate(px, py - r - 48 * ui);
      ctx.scale(0.8 + 0.2 * pop, 0.8 + 0.2 * pop);
      ctx.globalAlpha = pop;
      ctx.fillStyle = col;
      ctx.font = `600 ${22 * ui}px ${C.sans}`;
      ctx.textAlign = 'center';
      ctx.fillText(miss < 0.5 ? 'Bull’s-eye' : inWin ? 'On target' : 'Outside the window', 0, 0);
      ctx.restore();
    } else {
      ctx.fillStyle = C.ink2;
      ctx.font = `${12 * ui}px ${C.sans}`;
      ctx.textAlign = 'center';
      ctx.fillText('Predicted arrival at Mars', px, py - r - 22);
    }

    // fuel and the burn window
    const fw = Math.min(220 * ui, box.w * 0.5),
      fx0 = L.portrait ? box.w / 2 - fw / 2 : 24 * ui,
      fy = L.portrait ? 132 : box.h - 46 * ui;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.font = `${12 * ui}px ${C.sans}`;
    ctx.fillText('Fuel', fx0, fy - 8);
    ctx.fillStyle = '#1a1e26';
    ctx.fillRect(fx0, fy, fw, 8 * ui);
    ctx.fillStyle = sim.fuel < 25 ? C.warn : C.accInk;
    ctx.fillRect(fx0, fy, (fw * sim.fuel) / c.fuelStart, 8 * ui);
    ctx.fillStyle = rgba(C.ink, 0.5);
    ctx.fillRect(fx0 + (fw * sim.fuel0) / c.fuelStart, fy - 3, 1.5, 8 * ui + 6);
    if (sim.phase === 'turn') {
      ctx.fillStyle = sim.left < 5 ? C.warn : C.ink2;
      ctx.textAlign = L.portrait ? 'center' : 'left';
      ctx.fillText(
        `Burn window closes in ${Math.max(0, Math.ceil(sim.left))} s`,
        L.portrait ? box.w / 2 : fx0,
        fy - 28 * ui,
      );
    } else if (burning) {
      const f = Math.min(1, sim.burnT / c.burnSec);
      ctx.fillStyle = C.warn;
      ctx.textAlign = L.portrait ? 'center' : 'left';
      ctx.fillText('Engine burning', L.portrait ? box.w / 2 : fx0, fy - 28 * ui);
      ctx.fillStyle = rgba(C.warn, 0.35);
      ctx.fillRect(L.portrait ? box.w / 2 - fw / 2 : fx0, fy - 22 * ui, fw * f, 3);
    }
  }

  return {
    draw,
    layout,
    reset: () => {
      trail.length = 0;
      fx = { phase: '', ignitedAt: -10, doneAt: -10, last: 0, drift: 0, okSince: -10 };
    },
  };
}
