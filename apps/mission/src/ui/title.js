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
  const counter = document.getElementById('flight-day');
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
    ctx.clearRect(0, 0, box.w, box.h);
    const tt = still ? 0 : (now - t0) / 1000;
    drawStars(ctx, stars, box.w, box.h, { dx: -tt * 2 });
    const R = Math.min(box.h * 0.46, box.w * 0.44);
    const cx = box.w / 2,
      cy = box.h / 2;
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
    ctx.strokeStyle = rgba('#7fb2ff', 0.5);
    path(eo);
    ctx.stroke();
    ctx.strokeStyle = rgba('#ff9974', 0.5);
    path(mo);
    ctx.stroke();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = rgba(C.accInk, 0.45);
    path(arc);
    ctx.stroke();
    ctx.setLineDash([]);
    // a ship gliding along, a lap every 14 s
    const f = still ? 0.42 : (tt / 14) % 1;
    const day = Math.floor(f * tr.days) + 1;
    canvas.parentElement.style.setProperty('--progress', f);
    const label = `Day ${day} of ${tr.days}`;
    if (counter.textContent !== label) counter.textContent = label;
    const ms = dep + (arr - dep) * f;
    const p = shipXYZ(tr.conic, dep, ms);
    // The bright segment is the part already flown.
    const flown = arc.slice(0, Math.floor(f * (arc.length - 1)) + 1);
    path([...flown, p]);
    ctx.lineWidth = 2.5;
    ctx.save();
    ctx.shadowBlur = 10 * dpr;
    ctx.shadowColor = C.acc;
    ctx.strokeStyle = C.accInk;
    ctx.stroke();
    ctx.restore();
    const e = earthXYZ(ms),
      m = marsXYZ(ms);
    const dot = (q, col, r) => {
      const [X, Y] = P(q[0], q[1]);
      const halo = ctx.createRadialGradient(X, Y, 0, X, Y, r * 4);
      halo.addColorStop(0, rgba(col, 0.35));
      halo.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(X, Y, r * 4, 0, Math.PI * 2);
      ctx.fill();
      const disc = ctx.createRadialGradient(X - r / 3, Y - r / 3, 0, X, Y, r);
      disc.addColorStop(0, '#fff');
      disc.addColorStop(0.55, col);
      disc.addColorStop(1, rgba(col, 0.5));
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(X, Y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    dot(e, '#7fb2ff', 6);
    dot(m, '#ff9974', 5);
    const [X, Y] = P(p[0], p[1]);
    const g = ctx.createRadialGradient(X, Y, 0, X, Y, 16);
    g.addColorStop(0, rgba(C.accInk, 0.95));
    g.addColorStop(1, rgba(C.accInk, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(X, Y, 16, 0, Math.PI * 2);
    ctx.fill();
    // A spiral field line through the ship.
    ctx.lineWidth = 1;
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
    ctx.beginPath();
    ctx.arc(X, Y, 3, 0, 2 * Math.PI);
    ctx.fillStyle = C.ink;
    ctx.fill();

    // Place labels clear of the other planet, the ship, the Sun and the canvas edges.
    const obstacles = [P(...e), P(...m), [X, Y], [cx, cy]].map(([x, y]) => [x - 9, y - 9, x + 9, y + 9]);
    ctx.font = `14px ${C.sans}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const name = (q, text) => {
      const [x, y] = P(...q);
      const half = ctx.measureText(text).width / 2 + 3;
      const offset = x < cx ? -1 : 1;
      const candidates = [
        [offset, 0],
        [-offset, 0],
        [0, -1],
        [0, 1],
        [offset, -1],
        [offset, 1],
        [-offset, -1],
        [-offset, 1],
      ];
      for (const [dx, dy] of candidates) {
        const u = x + dx * (half + 10),
          v = y + dy * 20;
        if (u - half < 0 || u + half > box.w || v < 10 || v > box.h - 10) continue;
        if (obstacles.some(([l, t, r, b]) => u + half > l && u - half < r && v + 9 > t && v - 9 < b))
          continue;
        obstacles.push([u - half, v - 10, u + half, v + 10]);
        ctx.strokeStyle = C.bg;
        ctx.lineWidth = 3;
        ctx.strokeText(text, u, v);
        ctx.fillText(text, u, v);
        return;
      }
    };
    name(e, 'Earth');
    name(m, 'Mars');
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
