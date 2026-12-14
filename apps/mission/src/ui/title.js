/**
 * The title: a calm picture of the trip (the Sun, the orbits, a transfer arc, a ship gliding along
 * it), the three ways to fly, the live chip and, from a shared link, the challenge.
 */
import { DAY_MS } from '../data.js';
import { earthXYZ, marsXYZ, arcPoints, shipXYZ } from '../sim/ephem.js';
import { windowNow } from '../sim/plan.js';
import { palette, fit, rgba } from '../game/view.js';
import { drawStars, starfield } from '../game/craft.js';
import { WIND_K } from '../game/map.js';

export function createTitleArt(canvas) {
  const C = palette();
  const ctx = canvas.getContext('2d');
  const stars = starfield(320, 5);
  const win = windowNow(Date.now());
  const tr = win.transits.eco;
  const dep = Date.parse(tr.dep),
    arr = dep + tr.days * DAY_MS;
  const arc = arcPoints(tr.conic, dep, arr, 160);
  const orbit = (fn, days) =>
    Array.from({ length: 121 }, (_, k) => {
      const p = fn(dep + (days * DAY_MS * k) / 120);
      return [p[0], p[1]];
    });
  const eo = orbit(earthXYZ, 366),
    mo = orbit(marsXYZ, 687);
  let raf = 0,
    t0 = performance.now(),
    running = false;

  function draw(now, still) {
    const box = fit(canvas);
    const dpr = box.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, box.w, box.h);
    const tt = still ? 0 : (now - t0) / 1000;
    drawStars(ctx, stars, box.w, box.h, { dx: -tt * 2 });
    const portrait = box.h > box.w;
    const R = portrait ? Math.min(box.w * 0.43, box.h * 0.23) : Math.min(box.h * 0.48, box.w * 0.3);
    const cx = portrait ? box.w * 0.5 : box.w * 0.68,
      cy = portrait ? box.h * 0.745 : box.h * 0.52;
    const s = R / 1.66;
    const P = (x, y) => [cx + x * s, cy - y * s];
    const path = (pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const [X, Y] = P(x, y);
        i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
      });
    };
    // Sun
    const sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.32);
    sg.addColorStop(0, rgba('#fff3d6', 0.95));
    sg.addColorStop(0.08, rgba(C.warn, 0.55));
    sg.addColorStop(0.3, rgba(C.warn, 0.12));
    sg.addColorStop(1, rgba(C.warn, 0));
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(C.ink2, 0.22);
    path(eo);
    ctx.stroke();
    ctx.strokeStyle = rgba('#e08a5f', 0.3);
    path(mo);
    ctx.stroke();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = rgba(C.accInk, 0.45);
    path(arc);
    ctx.stroke();
    ctx.setLineDash([]);
    // a ship gliding along, a lap every 14 s
    const f = (((tt / 14) % 1) + 1) % 1;
    const ms = dep + (arr - dep) * (still ? 0.42 : f);
    const p = shipXYZ(tr.conic, dep, ms);
    const e = earthXYZ(ms),
      m = marsXYZ(ms);
    const dot = (q, col, r, label) => {
      const [X, Y] = P(q[0], q[1]);
      const halo = ctx.createRadialGradient(X, Y, 0, X, Y, r * 4);
      halo.addColorStop(0, rgba(col, 0.35));
      halo.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(X, Y, r * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(X, Y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.ink;
      ctx.font = `14px ${C.sans}`;
      const left = X + r + 7 + ctx.measureText(label).width > box.w - 10;
      ctx.textAlign = left ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, X + (left ? -1 : 1) * (r + 7), Y);
    };
    dot(e, '#7fb2ff', 4.5, 'Earth');
    dot(m, '#e08a5f', 4, 'Mars');
    const [X, Y] = P(p[0], p[1]);
    const g = ctx.createRadialGradient(X, Y, 0, X, Y, 16);
    g.addColorStop(0, rgba(C.accInk, 0.95));
    g.addColorStop(1, rgba(C.accInk, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(X, Y, 16, 0, Math.PI * 2);
    ctx.fill();
    // a spiral field line through the ship, faint
    const rs = Math.hypot(p[0], p[1]),
      ps = Math.atan2(p[1], p[0]);
    ctx.strokeStyle = rgba(C.ink2, 0.14);
    ctx.beginPath();
    for (let r = 0.05; r <= 2.2; r += 0.03) {
      const a = ps - WIND_K * (r - rs);
      const [x2, y2] = P(r * Math.cos(a), r * Math.sin(a));
      r === 0.05 ? ctx.moveTo(x2, y2) : ctx.lineTo(x2, y2);
    }
    ctx.stroke();
    // a wash so the text reads
    const wash = portrait
      ? ctx.createLinearGradient(0, 0, 0, box.h)
      : ctx.createLinearGradient(0, 0, box.w, 0);
    wash.addColorStop(0, rgba(C.bg, 0.92));
    wash.addColorStop(portrait ? 0.45 : 0.4, rgba(C.bg, 0.55));
    wash.addColorStop(1, rgba(C.bg, 0));
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, box.w, box.h);
  }

  return {
    start(still) {
      if (running) return;
      running = true;
      const loop = (now) => {
        draw(now, still());
        raf = still() ? 0 : requestAnimationFrame(loop);
        if (!raf) running = false;
      };
      raf = requestAnimationFrame(loop);
    },
    stop() {
      cancelAnimationFrame(raf);
      running = false;
    },
    redraw(still) {
      draw(performance.now(), still);
    },
  };
}
