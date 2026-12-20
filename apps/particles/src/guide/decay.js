import { drawDrop, dropStage } from './drop.js';
import { bead, glow, matterWave, particleColors as colors } from '../material.js';
import { spheres } from './atom-gpu.js';
import { packing } from './nucleus.js';
import { decayLabel, ease, momentumArrow, reactionFlash, spotlight, wake } from './decay-effects.js';

const event = 0.48;
// Spend the final three seconds reading the separated products. The
// normalized scene clock remains shared by drawing, captions and counts.
export function decayPhase(progress) {
  if (progress < 0.32) return progress * 1.5;
  return Math.min(1, event + (progress - 0.32) * (0.52 / 0.5));
}

export function decayDuration(mode) {
  if (mode.actor === 'fission' || mode.absorb) return 16800;
  return mode.from || mode.actor === 'alpha' ? 16000 : 14800;
}

export function decayCaption(mode, t) {
  if (mode.actor === 'alpha' || mode.actor === 'fission') return dropStage(t, mode.actor === 'alpha');
  if (!mode.from) {
    const pair = mode.emit.length === 2;
    const name = mode.emit[0] === 'p' ? 'proton' : 'neutron';
    if (t < event) return pair ? 'Two ' + name + 's in focus' : 'One ' + name + ' in focus';
    if (t < 0.78) return pair ? 'Two ' + name + 's escape' : 'One ' + name + ' escapes';
    return 'The daughter nucleus recoils';
  }
  if (t < 0.36) return mode.absorb ? 'An orbital electron approaches' : 'Watch the ' + mode.from;
  if (t < 0.62)
    return mode.absorb
      ? 'Proton + electron → neutron'
      : mode.from === 'proton'
        ? 'Proton → neutron'
        : 'Neutron → proton';
  if (t < 0.85)
    return mode.absorb
      ? 'A neutrino escapes'
      : mode.from === 'proton'
        ? 'Positron and neutrino escape'
        : 'Electron and antineutrino escape';
  return mode.from === 'proton' ? 'One fewer proton' : 'One more proton';
}

const proton = 'proton';
const neutron = 'neutron';
const tone = (kind) => (kind === proton ? colors.boundProton : colors.boundNeutron);

function nucleusSites(atom, mode) {
  const sites = packing(atom);
  // Choose outward-facing sites in model space. Their identities stay fixed
  // through camera motion, so scrubbing cannot move the reaction to a new site.
  const bySurface = [...sites].sort((a, b) => b.z + b.x * 0.34 - a.z - a.x * 0.34);
  const reacted = mode.from
    ? [bySurface.find((p) => p.kind === mode.from)]
    : mode.emit.map(
        (symbol, i) => bySurface.filter((p) => p.kind === (symbol === 'p' ? proton : neutron))[i],
      );
  // Match a pair to the upper-right and lower-left exits in the default view.
  // Sorting in model space keeps each trajectory attached when the user rotates.
  if (reacted.length === 2) reacted.sort((a, b) => b.x - b.y * 0.7 - (a.x - a.y * 0.7));
  return { sites, reacted };
}

const emitted = {
  'e⁻': { color: colors.electron, speed: 1.13, cycles: 2.45 },
  'e⁺': { color: colors.positron, speed: 1.13, cycles: 2.45 },
  ν: { color: colors.neutrino, speed: 1.4, cycles: 4 },
  ν̄: { color: colors.neutrino, speed: 1.4, cycles: 4 },
  n: { color: '#9adff8', kind: neutron, speed: 1 },
  p: { color: '#ffad86', kind: proton, speed: 1 },
};

function packet(c, symbol, x, y, angle, distance, size, t, radius) {
  const { color, kind, cycles } = emitted[symbol];
  wake(c, x, y, angle, Math.min(distance, size * 0.36), size * 0.019, color);
  glow(c, x, y, size * 0.15, color, kind ? '50' : '86');
  if (kind) bead(c, x, y, radius, tone(kind));
  else matterWave(c, x, y, angle, size * 0.26, color, t * 31, cycles);
}

export function drawDecay(c, w, h, view, { progress: t, daughter, mode }) {
  if (mode.actor === 'fission' || mode.actor === 'alpha')
    return drawDrop(c, w, h, view, t, mode.actor === 'alpha', daughter);

  const { atom, yaw = 0, pitch = 0, panX = 0, panY = 0, zoom = 1 } = view;
  const size = Math.min(w, h);
  const active = t >= event;
  const dt = t - event;

  const recoil = ease(dt / 0.48);
  // Schematic rest-frame momenta. Equal weights give a visible resultant
  // even in the two-emission illustration. Distances are exaggerated.
  const directions =
    mode.emit.length === 1
      ? [[0.8, -0.6]]
      : [
          [0.64, -0.768],
          [0.64, 0.768],
        ];
  const rx = -directions.reduce((sum, p) => sum + p[0], 0);
  const ry = -directions.reduce((sum, p) => sum + p[1], 0);
  const focus = ease(t / 0.26) * (1 - ease((t - 0.56) / 0.3));
  const { sites, reacted } = nucleusSites(atom, mode);
  const extent = 1 + Math.max(...sites.map(({ x, y, z }) => Math.hypot(x, y, z)));
  // Dolly toward the centroid of the selected sites and back out with the products.
  const rr = size * (0.25 + 0.13 * focus - 0.04 * recoil) * zoom;
  const r = rr / extent;

  const ca = Math.cos(yaw),
    sa = Math.sin(yaw);
  const cb = Math.cos(pitch),
    sb = Math.sin(pitch);
  const rotate = (p) => {
    const front = p.z * ca - p.x * sa;
    return {
      x: (p.x * ca + p.z * sa) * r,
      y: (p.y * cb + front * sb) * r,
      z: (front * cb - p.y * sb) * r,
      r,
      kind: p.kind,
    };
  };

  const points = reacted.map(rotate);
  const cx =
    w / 2 +
    panX +
    size * rx * 0.091 * recoil * zoom -
    (focus * points.reduce((sum, p) => sum + p.x, 0)) / points.length;
  const cy =
    h / 2 +
    panY +
    size * ry * 0.091 * recoil * zoom -
    (focus * points.reduce((sum, p) => sum + p.y, 0)) / points.length;
  const project = (p) => {
    const body = rotate(p);
    body.x += cx;
    body.y += cy;
    return body;
  };
  const bodies = sites.flatMap((p) => {
    const changed = active && reacted.includes(p);
    if (changed && !mode.from) return [];
    const body = project(p);
    if (changed) body.kind = p.kind === proton ? neutron : proton;
    return [body];
  });
  c.save();
  c.globalAlpha = 1 - 0.72 * focus;
  glow(c, cx, cy, rr * 1.65, '#365cbb', '86');
  glow(c, cx, cy, rr * 1.17, '#ff8b56', '42');
  if (!spheres(c, bodies, cx, cy))
    for (const p of bodies.sort((a, b) => a.z - b.z)) bead(c, p.x, p.y, p.r, tone(p.kind));

  c.restore();
  const vertex = project(reacted[0]);
  if (active)
    for (const p of reacted) {
      const { x, y } = project(p);
      reactionFlash(c, x, y, size / Math.sqrt(reacted.length), dt, '#9ed9ff');
    }
  const face = (kind) => ({ kind, color: tone(kind), tint: kind === proton ? '#ff9770' : '#9ed9ff' });
  const closeRadius = r + focus * Math.max(0, size * 0.15 * zoom - r);
  if (mode.from) {
    spotlight(
      c,
      vertex.x,
      vertex.y,
      closeRadius,
      focus,
      face(mode.from),
      face(mode.from === proton ? neutron : proton),
      ease((dt + 0.1) / 0.2),
    );
  } else if (!active) {
    for (const p of reacted) {
      const { x, y } = project(p);
      spotlight(c, x, y, r, focus, face(p.kind), face(p.kind), 0);
    }
  }
  if (!active) {
    if (mode.absorb) {
      const startX = w / 2 + panX - size * 0.42 * zoom;
      const startY = h / 2 + panY - size * 0.1 * zoom;
      const dx = vertex.x - startX,
        dy = vertex.y - startY;
      const u = (t / event) ** 2;
      c.save();
      c.globalAlpha = 1 - ease((t - 0.38) / 0.1);
      const x = startX + dx * u,
        y = startY + dy * u;
      packet(c, mode.absorb, x, y, Math.atan2(dy, dx), Math.hypot(dx, dy) * u, size, t);
      c.globalAlpha = 1 - ease((t - 0.21) / 0.1);
      decayLabel(c, w, h, mode.absorb, x, y - size * 0.08 - 12, colors.electron);
      c.restore();
    }
    return;
  }

  mode.emit.forEach((symbol, i) => {
    const origin = !mode.from && reacted[i] ? project(reacted[i]) : vertex;
    const [vx, vy] = directions[i];
    const targetX = w / 2 + panX + vx * 0.436 * size * zoom;
    const targetY = h / 2 + panY + vy * 0.436 * size * zoom;
    const dx = targetX - origin.x,
      dy = targetY - origin.y;
    const u = ease((dt * Math.min(1.12, emitted[symbol].speed)) / (1 - event));
    const x = origin.x + dx * u,
      y = origin.y + dy * u;
    c.save();
    const radius = r + (size * 0.03 - r) * u;
    if (!mode.from) {
      const source = face(emitted[symbol].kind);
      spotlight(c, x, y, radius, 1 - ease(u / 0.3), source, source, 0);
    }
    c.globalAlpha = mode.from ? ease(u / 0.2) : ease(u / 0.3);
    packet(c, symbol, x, y, Math.atan2(dy, dx), Math.hypot(dx, dy) * u, size, t, radius);
    c.globalAlpha = ease((u - 0.32) / 0.27);
    if (c.globalAlpha > 0) {
      // Very short viewports have spare width beside the products.
      const side = size < 290 && x + 52 < w;
      decayLabel(
        c,
        w,
        h,
        symbol,
        side ? x + 36 : x,
        side ? y : y + (i ? 1 : -1) * (size * 0.071 + 13),
        emitted[symbol].color,
      );
    }
    c.restore();
    momentumArrow(c, size, x - size * 0.115, y, vx, vy, emitted[symbol].color, t);
  });
  if (daughter && dt > 0.18) {
    c.save();
    c.globalAlpha = ease((dt - 0.18) / 0.16);
    momentumArrow(
      c,
      size,
      cx + (rx * rr) / Math.hypot(rx, ry),
      cy + (ry * rr) / Math.hypot(rx, ry),
      rx,
      ry,
      '#afead9',
      t,
    );
    decayLabel(c, w, h, daughter.id, cx, cy + rr + 20, '#b5caff');
    c.restore();
  }
}
