import { drawDrop } from './drop.js';
import { bead, glow, matterWave, particleColors as colors } from '../material.js';
import { spheres } from './atom-gpu.js';
import { packing } from './helium.js';
import { clamp, decayLabel, ease, reactionFlash, wake } from './decay-effects.js';

const event = 0.36;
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

function packet(c, symbol, x, y, angle, distance, size, t) {
  const { color, kind, cycles } = emitted[symbol];
  wake(c, x, y, angle, Math.min(distance, size * 0.36), size * 0.019, color);
  glow(c, x, y, size * 0.15, color, kind ? '50' : '86');
  if (kind) bead(c, x, y, size * 0.03, tone(kind));
  else matterWave(c, x, y, angle, size * 0.26, color, t * 31, cycles);
}

export function drawDecay(c, w, h, view, { progress: t, daughter, mode }) {
  if (mode.actor === 'fission' || mode.actor === 'alpha')
    return drawDrop(c, w, h, view, t, mode.actor === 'alpha', daughter);

  const { atom, yaw = 0, pitch = 0, panX = 0, panY = 0, zoom = 1 } = view;
  const size = Math.min(w, h);
  const active = t >= event;
  const dt = t - event;
  const recoil = ease(dt / 0.35);
  const cx = w / 2 + panX - size * 0.035 * recoil * zoom;
  const cy = h / 2 + panY + size * 0.025 * recoil * zoom;
  const { sites, reacted } = nucleusSites(atom, mode);
  const extent = 1 + Math.max(...sites.map(({ x, y, z }) => Math.hypot(x, y, z)));
  const tension = Math.sin(Math.PI * clamp(t / event)) ** 2;
  const rr = size * (0.25 + 0.013 * tension - 0.033 * recoil) * zoom;
  const r = rr / extent;
  const ca = Math.cos(yaw),
    sa = Math.sin(yaw);
  const cb = Math.cos(pitch),
    sb = Math.sin(pitch);
  const project = (p) => {
    const front = p.z * ca - p.x * sa;
    return {
      x: cx + (p.x * ca + p.z * sa) * r,
      y: cy + (p.y * cb + front * sb) * r,
      z: (front * cb - p.y * sb) * r,
      r,
      kind: p.kind,
    };
  };
  const bodies = sites.flatMap((p) => {
    const changed = active && reacted.includes(p);
    if (changed && !mode.from) return [];
    const body = project(p);
    if (changed) body.kind = p.kind === proton ? neutron : proton;
    return [body];
  });
  glow(c, cx, cy, rr * 1.65, '#365cbb', '86');
  glow(c, cx, cy, rr * 1.17, '#ff8b56', '42');
  if (!spheres(c, bodies, cx, cy))
    for (const p of bodies.sort((a, b) => a.z - b.z)) bead(c, p.x, p.y, p.r, tone(p.kind));

  const vertex = reacted[0] ? project(reacted[0]) : { x: cx, y: cy };
  if (!active) {
    if (mode.absorb) {
      const startX = cx - size * 0.42 * zoom;
      const startY = cy - size * 0.1 * zoom;
      const dx = vertex.x - startX,
        dy = vertex.y - startY;
      const u = (t / event) ** 1.65;
      const x = startX + dx * u,
        y = startY + dy * u;
      packet(c, mode.absorb, x, y, Math.atan2(dy, dx), Math.hypot(dx, dy) * u, size, t);
      decayLabel(c, w, h, mode.absorb, x, y - size * 0.08 - 12, colors.electron);
    }
    return;
  }

  reactionFlash(c, vertex.x, vertex.y, size, dt, '#9ed9ff');
  if (mode.from && dt < 0.27) {
    c.save();
    c.globalAlpha = ease(dt / 0.07) * (1 - ease((dt - 0.18) / 0.09));
    decayLabel(c, w, h, mode.from === proton ? 'p → n' : 'n → p', cx, cy - rr - 18, '#9ed9ff');
    c.restore();
  }
  mode.emit.forEach((symbol, i) => {
    const origin = !mode.from && reacted[i] ? project(reacted[i]) : vertex;
    const targetX = cx + (i ? -0.43 : 0.42) * size * zoom;
    const targetY = cy + (i ? 0.24 : -0.29) * size * zoom;
    const dx = targetX - origin.x,
      dy = targetY - origin.y;
    const u = 1 - (1 - clamp((dt * emitted[symbol].speed) / (1 - event))) ** 1.35;
    const x = origin.x + dx * u,
      y = origin.y + dy * u;
    c.save();
    c.globalAlpha = ease(u / 0.13);
    packet(c, symbol, x, y, Math.atan2(dy, dx), Math.hypot(dx, dy) * u, size, t);
    c.globalAlpha = ease((u - 0.32) / 0.27);
    if (c.globalAlpha > 0)
      decayLabel(c, w, h, symbol, x, y + (i ? 1 : -1) * (size * 0.071 + 13), emitted[symbol].color);
    c.restore();
  });
  if (daughter && dt > 0.18) {
    c.save();
    c.globalAlpha = ease((dt - 0.18) / 0.16);
    decayLabel(c, w, h, daughter.id, cx, cy + rr + 20, '#b5caff');
    c.restore();
  }
}
