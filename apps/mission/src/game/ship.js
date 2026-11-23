/**
 * The habitat: its layout in world units (1000 × 560, landscape; the renderer turns it upright on
 * a phone), its walls as segments, and the commander's zero-g movement against them.
 *
 * Movement: no drag in open air; touching any wall grabs a rail and damps the velocity; pushing
 * away from a wall while touching it is a strong push-off; in mid-air a weak nudge (a liberty of
 * the game, so nobody gets stuck) steers. Carrying a water panel adds mass.
 */
import { setting } from '../settings.js';

export const W = 1000;
export const H = 560;
export const RING = { x: 610, y: 280, ro: 104, ri: 80, gap: 0.34 }; // hatch half-angle, rad, facing -x
export const RACK = { x: 74, y: 280, w: 44, h: 200 };
export const BULKHEAD = { x: 318, door: [205, 355] };
export const PERSON_R = 15;
/** Seconds after leaving a rail in which a push-off still works. */
const PUSH_GRACE_SEC = 0.12;

/** Science stations: where tasks appear. `far` stations are worth more. */
export const STATIONS = [
  { id: 'scope', name: 'Telescope', x: 168, y: 64, far: true },
  { id: 'gym', name: 'Exercise', x: 178, y: 494, far: true },
  { id: 'galley', name: 'Galley', x: 250, y: 280, far: true },
  { id: 'lab', name: 'Lab', x: 470, y: 64 },
  { id: 'med', name: 'Medical', x: 452, y: 496 },
  { id: 'hydro', name: 'Greenhouse', x: 790, y: 496 },
  { id: 'comms', name: 'Comms', x: 790, y: 64 },
  { id: 'nav', name: 'Flight deck', x: 930, y: 280 },
];

/** Crew posts in cruise, and seats in the shelter. */
export const CREW_POSTS = [
  { x: 520, y: 96 },
  { x: 900, y: 200 },
  { x: 720, y: 470 },
];
export const SEATS = [
  { x: RING.x + 28, y: RING.y - 30 },
  { x: RING.x + 38, y: RING.y + 18 },
  { x: RING.x - 4, y: RING.y + 40 },
];
/** Waypoints for paths around the ship (crew tweens and Assist). */
export const WP = {
  door: { x: BULKHEAD.x, y: 280 },
  hatchOut: { x: RING.x - RING.ro - 40, y: RING.y },
  hatchIn: { x: RING.x - RING.ri + 18, y: RING.y },
  center: { x: RING.x, y: RING.y },
  rack: { x: RACK.x + RACK.w / 2 + PERSON_R + 6, y: RACK.y },
};

/** Hull outline: a capsule (a rounded rectangle with round ends). */
function hullPoints() {
  const pts = [];
  const r = 150,
    m = 16;
  const corners = [
    [W - m - r, m + r, -Math.PI / 2, 0],
    [W - m - r, H - m - r, 0, Math.PI / 2],
    [m + r, H - m - r, Math.PI / 2, Math.PI],
    [m + r, m + r, Math.PI, 1.5 * Math.PI],
  ];
  for (const [cx, cy, a0, a1] of corners)
    for (let k = 0; k <= 10; k++) {
      const a = a0 + ((a1 - a0) * k) / 10;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  return pts;
}
export const HULL = hullPoints();

/** Every wall as a segment [x1, y1, x2, y2]. */
export function walls() {
  const segs = [];
  for (let i = 0; i < HULL.length; i++) {
    const a = HULL[i],
      b = HULL[(i + 1) % HULL.length];
    segs.push([a[0], a[1], b[0], b[1]]);
  }
  // bulkhead with a doorway
  segs.push([BULKHEAD.x, 30, BULKHEAD.x, BULKHEAD.door[0]]);
  segs.push([BULKHEAD.x, BULKHEAD.door[1], BULKHEAD.x, H - 30]);
  // the shelter ring: outer and inner circles, open at the hatch (facing -x)
  const n = 40;
  const g = RING.gap;
  const a0 = Math.PI + g,
    a1 = Math.PI + 2 * Math.PI - g;
  for (const r of [RING.ro, RING.ri])
    for (let k = 0; k < n; k++) {
      const p = a0 + ((a1 - a0) * k) / n,
        q = a0 + ((a1 - a0) * (k + 1)) / n;
      segs.push([
        RING.x + r * Math.cos(p),
        RING.y + r * Math.sin(p),
        RING.x + r * Math.cos(q),
        RING.y + r * Math.sin(q),
      ]);
    }
  for (const a of [a0, a1])
    segs.push([
      RING.x + RING.ro * Math.cos(a),
      RING.y + RING.ro * Math.sin(a),
      RING.x + RING.ri * Math.cos(a),
      RING.y + RING.ri * Math.sin(a),
    ]);
  // the rack is a block
  const { x, y, w, h } = RACK;
  segs.push([x - w / 2, y - h / 2, x + w / 2, y - h / 2]);
  segs.push([x + w / 2, y - h / 2, x + w / 2, y + h / 2]);
  segs.push([x + w / 2, y + h / 2, x - w / 2, y + h / 2]);
  return segs;
}
export const WALLS = walls();

/** Is a point inside the shelter (within the ring's inner wall)? */
export const inShelter = (p) => Math.hypot(p.x - RING.x, p.y - RING.y) < RING.ri - 4;
/**
 * The ring's eight sectors share the wall between the edges of the hatch: sector 0 starts at the
 * hatch's edge and they go around (clockwise on screen, angles in canvas sense) to sector 7 at
 * its other edge. The hatch is the shelter's door; the dose treats the ring as eight equal
 * sectors (a liberty of the game).
 */
export const SECTOR_W = (2 * Math.PI - 2 * RING.gap) / 8;
const SECTOR_0 = Math.PI + RING.gap;
/** The sector (0 to 7) in the direction of a point from the ring's center, or -1 in the hatch. */
export function sectorAt(p) {
  const a = Math.atan2(p.y - RING.y, p.x - RING.x);
  const rel = (((a - SECTOR_0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const k = Math.floor(rel / SECTOR_W);
  return k < 8 ? k : -1;
}
/** Center angle of sector k. */
export const sectorAngle = (k) => SECTOR_0 + (k + 0.5) * SECTOR_W;
/** Start and end angles of sector k. */
export const sectorSpan = (k) => [SECTOR_0 + k * SECTOR_W, SECTOR_0 + (k + 1) * SECTOR_W];

function closest(px, py, s) {
  const [x1, y1, x2, y2] = s;
  const dx = x2 - x1,
    dy = y2 - y1;
  const L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L));
  return [x1 + t * dx, y1 + t * dy];
}

/** A body: position, velocity, and contact state. */
export function body(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    touching: false,
    nx: 0,
    ny: 0,
    pushCd: 0,
    speed: 0,
    offWall: 9,
    pushedOff: false,
  };
}

/**
 * Advance the commander by dt with push vector u ({x, y}, length up to 1).
 * @param {object} b body
 * @param {{x: number, y: number}} u
 * @param {number} dt seconds
 * @param {{carrying?: boolean, nudge?: number, auto?: boolean}} [o] auto: Assist, which steers
 *   with the nudge alone and never pushes off
 * @returns {{pushed: boolean, bumped: number}} what happened, for effects
 */
export function move(b, u, dt, o = {}) {
  const m = setting('motion');
  const mass = o.carrying ? m.carryMass : 1;
  const mag = Math.min(1, Math.hypot(u.x, u.y));
  let pushed = false,
    bumped = 0;
  b.pushCd = Math.max(0, b.pushCd - dt);
  // A push asked for just after the hand left the rail still counts (a short grace, so a bounce off
  // a wall can be turned into a push without frame-perfect timing).
  const grace = !b.touching && b.offWall < PUSH_GRACE_SEC && !b.pushedOff;
  const away = (u.x * b.nx + u.y * b.ny) / (mag || 1);
  if ((b.touching || grace) && !o.auto && mag > 0.25 && away > 0.25 && b.pushCd <= 0) {
    // push off the rail
    const s = (m.push / mass) * Math.max(0.55, mag);
    b.vx = (u.x / mag) * s;
    b.vy = (u.y / mag) * s;
    b.pushCd = 0.22;
    b.pushedOff = true;
    pushed = true;
  } else if (b.touching && !o.auto) {
    // hold the rail: the motion into or off the wall stops at once
    const tx = -b.ny,
      ty = b.nx;
    let vn = b.vx * b.nx + b.vy * b.ny,
      vt = b.vx * tx + b.vy * ty;
    vn *= Math.exp(-m.grabDamp * 2 * dt);
    // hand over hand along the rail toward where the stick points, else hold still
    const ut = u.x * tx + u.y * ty;
    if (Math.abs(ut) > 0.15) {
      const want = (Math.sign(ut) * Math.min(1, Math.abs(ut) * 1.6) * m.push * 0.6) / mass;
      vt += (want - vt) * Math.min(1, 6 * dt);
    } else vt *= Math.exp(-m.grabDamp * dt);
    b.vx = vn * b.nx + vt * tx;
    b.vy = vn * b.ny + vt * ty;
  } else {
    const nudge = (o.nudge ?? m.nudge) / mass;
    b.vx += u.x * nudge * dt;
    b.vy += u.y * nudge * dt;
    const k = Math.exp(-0.08 * dt);
    b.vx *= k;
    b.vy *= k;
  }
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > m.maxSpeed) {
    b.vx *= m.maxSpeed / sp;
    b.vy *= m.maxSpeed / sp;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  // collisions: push out of every wall and reflect, softly
  b.touching = false;
  let nx = 0,
    ny = 0;
  for (let pass = 0; pass < 2; pass++)
    for (const s of WALLS) {
      const [cx, cy] = closest(b.x, b.y, s);
      const dx = b.x - cx,
        dy = b.y - cy;
      const d = Math.hypot(dx, dy);
      if (d < PERSON_R + 3) {
        b.touching = true;
        const ux = d > 1e-6 ? dx / d : 0,
          uy = d > 1e-6 ? dy / d : -1;
        nx += ux;
        ny += uy;
        if (d < PERSON_R) {
          b.x = cx + ux * PERSON_R;
          b.y = cy + uy * PERSON_R;
          const vn = b.vx * ux + b.vy * uy;
          if (vn < 0) {
            bumped = Math.max(bumped, -vn);
            b.vx -= 1.45 * vn * ux;
            b.vy -= 1.45 * vn * uy;
          }
        }
      }
    }
  const nl = Math.hypot(nx, ny);
  if (nl > 0) ((b.nx = nx / nl), (b.ny = ny / nl));
  if (b.touching) {
    if (b.offWall > 0.05) b.pushedOff = false;
    b.offWall = 0;
  } else b.offWall += dt;
  b.speed = Math.hypot(b.vx, b.vy);
  return { pushed, bumped };
}

/**
 * Steering toward a point (Assist): a push vector that arrives and stops. The speed it asks for
 * is one it can still brake from with the mid-air nudge `accel`.
 */
export function seek(b, tx, ty, { accel = 300, maxV = 420 } = {}) {
  const dx = tx - b.x,
    dy = ty - b.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return { x: -b.vx / 120, y: -b.vy / 120 };
  const want = Math.min(maxV, Math.sqrt(2 * accel * 0.7 * Math.max(0, d - 4)));
  const vx = (dx / d) * want - b.vx,
    vy = (dy / d) * want - b.vy;
  const l = Math.hypot(vx, vy);
  const k = Math.min(1, l / 40);
  return l > 0 ? { x: (vx / l) * k, y: (vy / l) * k } : { x: 0, y: 0 };
}

/** Do two segments come closer than `r`? */
function segClose(ax, ay, bx, by, s, r) {
  const [cx, cy, dx, dy] = s;
  const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  const near = (px, py, q) => {
    const [qx, qy] = closest(px, py, q);
    return Math.hypot(px - qx, py - qy) < r;
  };
  return (
    near(cx, cy, [ax, ay, bx, by]) || near(dx, dy, [ax, ay, bx, by]) || near(ax, ay, s) || near(bx, by, s)
  );
}

/** Can a person float straight from a to b without touching a wall? */
export function clearPath(a, b, r = PERSON_R - 2) {
  for (const s of WALLS) if (segClose(a.x, a.y, b.x, b.y, s, r)) return false;
  return true;
}

/** Region of a point, for paths: 'galley' (behind the bulkhead), 'ring' (inside), 'main'. */
export function region(p) {
  if (Math.hypot(p.x - RING.x, p.y - RING.y) < RING.ri + 2) return 'ring';
  return p.x < BULKHEAD.x ? 'galley' : 'main';
}

const DOOR_W = { x: BULKHEAD.x - 34, y: 280 };
const DOOR_E = { x: BULKHEAD.x + 44, y: 280 };
/** Beside the ring, above or below it on the side of p: from there the hatch is in sight. */
const SIDE = (p) => ({ x: RING.x - 124, y: p.y < RING.y ? RING.y - RING.ro - 56 : RING.y + RING.ro + 56 });
const FAR = (p) => ({ x: RING.x + 40, y: p.y < RING.y ? RING.y - RING.ro - 56 : RING.y + RING.ro + 56 });

/** Waypoints from `a` to `b` through the doorway and the hatch, in order. */
export function route(a, b) {
  const ra = region(a),
    rb = region(b);
  if (ra === rb) return [b];
  const path = [];
  if (ra === 'ring') path.push(WP.hatchIn, WP.hatchOut);
  if (ra === 'galley') path.push(DOOR_W, DOOR_E);
  if (ra === 'ring' && rb === 'main') path.push(SIDE(b), FAR(b));
  if (rb === 'galley') {
    if (ra === 'main') path.push(SIDE(a));
    path.push(DOOR_E, DOOR_W);
  }
  if (rb === 'ring') {
    if (ra === 'main') path.push(FAR(a), SIDE(a));
    path.push(WP.hatchOut, WP.hatchIn);
  }
  path.push(b);
  return path;
}

/** The furthest waypoint of `path` in clear sight of `p` (the first one if none is). */
export function nextWaypoint(p, path) {
  for (let i = path.length - 1; i > 0; i--) if (clearPath(p, path[i])) return path[i];
  return path[0];
}
