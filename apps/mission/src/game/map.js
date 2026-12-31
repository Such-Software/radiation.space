/**
 * The heliosphere minimap: the Sun, the orbits of Earth and Mars, the transfer arc, the ship, and
 * the interplanetary magnetic field line through the ship.
 *
 * The field line is the Parker spiral [ref:parker_1958] for the model's solar rotation rate and
 * 400 km/s wind (the same constants as the model's Jovian-electron connection and the 3D
 * explorer; typical values without a catalog citation yet, flagged on the wiki page). Solar particles stream out along it: in a storm the line fills with amber
 * points that pass the ship and spread around it. The flare site is drawn on the Sun at its listed
 * longitude, measured from the Sun-Earth line, west positive.
 */
import { JOV } from '../../../../model/src/jovian.js';
import { AU_KM } from '../../../../model/src/constants.js';
import { DAY_MS, HOUR_MS } from '../data.js';
import { arcPoints, earthXYZ, marsXYZ } from '../sim/ephem.js';
import { shipAt } from '../sim/plan.js';
import { rgba } from './view.js';

const TAU = Math.PI * 2;
/** Spiral winding, radians per AU: solar rotation over wind speed. */
export const WIND_K = (JOV.omega * AU_KM) / JOV.vsw;

function orbit(fn, startMs, days) {
  const pts = [];
  for (let k = 0; k <= 120; k++) {
    const p = fn(startMs + (days * DAY_MS * k) / 120);
    pts.push([p[0], p[1]]);
  }
  return pts;
}

/** Words of `text` in lines no wider than `maxW` at `size` px. */
function fitLines(ctx, text, maxW, size, family) {
  ctx.font = `${size}px ${family}`;
  if (ctx.measureText(text).width <= maxW) return [text];
  const lines = [];
  let cur = '';
  for (const w of text.split(' ')) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function createMap(C) {
  let cache = null;
  const streams = Array.from({ length: 90 }, (_, i) => ({ f: (i * 0.618) % 1, off: ((i * 0.37) % 1) - 0.5 }));

  function prepare(plan) {
    if (cache && cache.plan === plan) return cache;
    const arcDep = plan.conicMs;
    cache = {
      plan,
      earth: orbit(earthXYZ, plan.depMs, 366),
      mars: orbit(marsXYZ, plan.depMs, 687),
      arc: arcPoints(plan.conic, arcDep, arcDep + plan.days * DAY_MS, 120),
    };
    return cache;
  }

  /**
   * Draw the map.
   * @param {object} s state: plan, t (ms), storms (active storm instances), time (s), still,
   *   big (expanded), launch (0..1 departure animation), arrive (0..1)
   */
  function draw(ctx, box, s) {
    const { plan } = s;
    const c = prepare(plan);
    const u = Math.max(1, Math.min(2.2, Math.min(box.w, box.h) / 420));
    const dpr = box.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, box.w, box.h);
    ctx.fillStyle = rgba(C.bg, s.big ? 0.94 : 0.86);
    ctx.fillRect(0, 0, box.w, box.h);
    // Keep the route above the caption even on wide, shallow phone screens.
    const space = s.big ? 42 * u : 0;
    const R = Math.max(12, Math.min(box.w, box.h - space) / 2 - (s.big ? 16 : 10));
    const scale = R / 1.72;
    const cx = box.w / 2,
      cy = (box.h - space) / 2;
    const P = (x, y) => [cx + x * scale, cy - y * scale];
    const line = (pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const [X, Y] = P(x, y);
        i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
      });
    };
    // orbits
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(C.ink2, 0.28);
    line(c.earth);
    ctx.stroke();
    ctx.strokeStyle = rgba('#e08a5f', 0.35);
    line(c.mars);
    ctx.stroke();
    // the Sun
    const [sx, sy] = P(0, 0);
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, s.big ? 22 : 12);
    sg.addColorStop(0, '#fff6dc');
    sg.addColorStop(0.35, rgba(C.warn, 0.9));
    sg.addColorStop(1, rgba(C.warn, 0));
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, s.big ? 22 : 12, 0, TAU);
    ctx.fill();

    const t = s.t;
    const ship = shipAt(plan, t);
    const e = earthXYZ(t),
      m = marsXYZ(t);
    // transfer arc: flown part solid, the rest dashed
    const f = Math.max(0, Math.min(1, (t - plan.depMs) / (plan.arrMs - plan.depMs)));
    const k = Math.round(f * (c.arc.length - 1));
    ctx.strokeStyle = rgba(C.accInk, 0.35);
    ctx.setLineDash([3, 4]);
    line(c.arc.slice(k));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = rgba(C.accInk, 0.85);
    ctx.lineWidth = 1.6;
    line(c.arc.slice(0, k + 1).concat([[ship[0], ship[1]]]));
    ctx.stroke();

    // the field line through the ship: phi(r) = phi_ship - k (r - r_ship)
    const rs = Math.hypot(ship[0], ship[1]),
      ps = Math.atan2(ship[1], ship[0]);
    const fl = [];
    for (let r = 0.04; r <= 1.8; r += 0.02) {
      const a = ps - WIND_K * (r - rs);
      fl.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    const storms = s.storms || [];
    ctx.strokeStyle = storms.length ? rgba(C.warn, 0.45) : rgba(C.ink2, 0.22);
    ctx.lineWidth = 1;
    line(fl);
    ctx.stroke();

    // flare sites, and particles streaming along the field line
    for (const st of storms) {
      if (st.lon != null && !st.backside) {
        const le = Math.atan2(e[1], e[0]);
        const a = le + (st.lon * Math.PI) / 180;
        const [fx, fy] = P(0.07 * Math.cos(a), 0.07 * Math.sin(a));
        ctx.fillStyle = C.warn;
        ctx.beginPath();
        ctx.arc(fx, fy, s.big ? 3.5 : 2.5, 0, TAU);
        ctx.fill();
      }
      const h = (t - st.onsetMs) / HOUR_MS;
      if (h <= 0) continue;
      const fill = Math.min(1, h / Math.max(2, st.riseH));
      for (const p of streams) {
        const r = 0.05 + ((p.f + s.time * (s.still ? 0 : 0.35)) % 1) * 1.7 * Math.min(1, 0.35 + fill);
        const spread = p.off * 0.12 * Math.min(1, r / Math.max(0.3, rs));
        const a = ps - WIND_K * (r - rs) + spread;
        const [X, Y] = P(r * Math.cos(a), r * Math.sin(a));
        ctx.fillStyle = rgba(C.warn, 0.75);
        ctx.fillRect(X - 1, Y - 1, 2, 2);
      }
    }

    // planets and the ship
    const dot = (p, col, rad) => {
      const [X, Y] = P(p[0], p[1]);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(X, Y, rad, 0, TAU);
      ctx.fill();
      return [X, Y, rad];
    };
    const de = dot(e, '#7fb2ff', s.big ? 5 : 3.5);
    const dm = dot(m, '#e08a5f', s.big ? 4.5 : 3);
    const [X, Y] = P(ship[0], ship[1]);
    const glow = ctx.createRadialGradient(X, Y, 0, X, Y, s.big ? 14 : 9);
    glow.addColorStop(0, rgba(C.accInk, 0.9));
    glow.addColorStop(1, rgba(C.accInk, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(X, Y, s.big ? 14 : 9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(X, Y, s.big ? 2.6 : 2, 0, TAU);
    ctx.fill();
    if (!s.big || box.w < 235 || box.h < 190) return;

    // Labels only on the big map, each kept inside the box and clear of the others: tried right of
    // its dot, then left, then above and below; the caption shrinks or wraps to the box's width.
    const pad = 8;
    const fs = 13 * u;
    const capFs = 14 * u;
    const capLines = fitLines(
      ctx,
      s.launch
        ? `Leaving Earth · ${plan.days} days to Mars. Follow the dashed blue route.`
        : storms.some((st) => t > st.onsetMs)
          ? 'The amber dots are solar protons following the curved magnetic field.'
          : storms.length
            ? 'A solar flare has erupted. The amber curve is the magnetic field through your ship.'
            : 'The solid blue line is the route you’ve flown. The dashes lead to Mars.',
      box.w - 2 * pad,
      capFs,
      C.sans,
    );
    const capTop = box.h - pad - capLines.length * capFs * 1.25;
    const taken = [[0, capTop - 4, box.w, box.h]];
    const overlaps = (r) => taken.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    const label = (text, [x, y, rad], col, weight = 400) => {
      ctx.font = `${weight} ${fs}px ${C.sans}`;
      const w = ctx.measureText(text).width,
        h = fs * 1.2,
        g = rad + 5;
      const tries = [
        [x + g, y - h / 2],
        [x - g - w, y - h / 2],
        [x - w / 2, y - g - h],
        [x - w / 2, y + g],
        [x + g, y - h - 2],
        [x + g, y + 2],
        [x - g - w, y - h - 2],
        [x - g - w, y + 2],
      ];
      let pick = null;
      for (const [lx, ly] of tries) {
        const r = [lx, ly, lx + w, ly + h];
        if (lx < pad || ly < pad || lx + w > box.w - pad || ly + h > capTop - 2 || overlaps(r)) continue;
        pick = r;
        break;
      }
      if (!pick) return;
      taken.push(pick);
      ctx.fillStyle = col;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(text, pick[0], pick[1] + fs * 0.1);
    };
    // the dots themselves are kept clear too
    for (const [x, y, r] of [de, dm, [X, Y, 6], [sx, sy, 13]]) taken.push([x - r, y - r, x + r, y + r]);
    label('Your ship', [X, Y, 8], C.accInk, 500);
    label('Earth', de, C.ink2);
    label('Mars', dm, C.ink2);
    label('Sun', [sx, sy, 15], C.warn);
    ctx.fillStyle = C.ink2;
    ctx.font = `${capFs}px ${C.sans}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    capLines.forEach((l, i) => ctx.fillText(l, cx, capTop + i * capFs * 1.25));
  }

  return { draw };
}
