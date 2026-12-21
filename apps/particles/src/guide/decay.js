import { drawDrop, dropStage } from './drop.js';
import { bead, glow, matterWave, particleColors as colors } from '../material.js';
import { spheres } from './atom-gpu.js';
import { drawNuclearDensity } from './nuclear-density.js';
import { betaMomenta } from './decay-energy.js';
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
  if (mode.actor === 'fission') return 19800;
  return mode.from || mode.actor === 'alpha' ? 18400 : 14800;
}

export function decayCaption(mode, t, atom) {
  if (mode.actor === 'alpha' && atom?.a === 8) {
    if (t < 0.24) return 'Two alpha clusters in Be-8';
    if (t < 0.58) return 'Two helium nuclei separate';
    return 'Each has two protons and two neutrons';
  }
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

export function decayExplanation(mode, atom) {
  if (mode.actor === 'fission')
    return 'The neck breaks. Electric repulsion accelerates the fragments. Most prompt neutrons come from these hot, moving fragments. Some may escape at the split. Gamma rays usually follow as the fragments lose energy. The tracks show one possible sequence.';
  if (mode.actor === 'alpha')
    return atom.a === 8
      ? 'Beryllium-8 breaks into two helium nuclei. They have equal masses and recoil in opposite directions. The four spheres in each density surface count its two protons and two neutrons.'
      : 'An alpha particle can tunnel through the energy barrier around the nucleus. The four spheres reveal what the smooth density encloses. The daughter recoils with equal and opposite momentum. Its greater mass means it moves more slowly.';
  if (mode.absorb)
    return 'A proton captures a bound electron and becomes a neutron. An electron neutrino escapes. The daughter recoils. The animation leaves out the X-rays or electrons that can follow as the atomic electrons rearrange.';
  if (mode.from)
    return (
      (mode.from === 'neutron'
        ? 'A neutron becomes a proton, creating an electron and an antineutrino.'
        : 'A proton becomes a neutron, creating a positron and a neutrino.') +
      ' The endpoint is the maximum kinetic energy of the charged particle. Excited daughters lower it.'
    );
  return 'The daughter recoils opposite the total momentum of the escaping particles. The drawing follows one possible path. Energy estimates assume a ground-state daughter.';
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
  // Order the pair along the upper and lower exit directions.
  // Sorting in model space keeps each trajectory attached when the user rotates.
  if (reacted.length === 2) reacted.sort((a, b) => a.y - b.y);
  return { sites, reacted };
}

const emitted = {
  'e⁻': { color: colors.electron, speed: 1, charge: -1 },
  'e⁺': { color: colors.positron, speed: 1, charge: 1 },
  ν: { color: colors.neutrino, speed: 1.12 },
  ν̄: { color: colors.neutrino, speed: 1.12 },
  n: { color: '#9adff8', kind: neutron, speed: 1 },
  p: { color: '#ffad86', kind: proton, speed: 1 },
};

function packet(c, symbol, x, y, angle, distance, size, t, radius) {
  const { color, kind, charge } = emitted[symbol];
  const length = Math.min(distance, size * 0.36);
  wake(c, x, y, angle, length, size * (charge ? 0.034 : 0.018), color);
  glow(c, x, y, size * 0.15, color, kind ? '50' : '86');
  if (kind) bead(c, x, y, radius, tone(kind));
  else if (charge) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    const trail = c.createLinearGradient(-length, 0, 0, 0);
    trail.addColorStop(0, color + '00');
    trail.addColorStop(1, '#ffffff');
    c.strokeStyle = trail;
    c.lineWidth = Math.max(1.6, size * 0.004);
    c.beginPath();
    c.moveTo(-length, 0);
    c.lineTo(0, 0);
    c.stroke();
    c.restore();
    bead(c, x, y, Math.max(9, size * 0.034), color, charge);
  } else matterWave(c, x, y, angle, Math.min(size * 0.23, distance * 1.3), color, t * 44, 3.5);
}

// Draw the electron and (anti)neutrino at an illustrative opening angle.
// Velocities are compressed for visibility. Arrows share one momentum scale.
export function flight(mode, budget) {
  const directions =
    mode.emit.length === 1
      ? [[0.8, -0.6]]
      : [
          [0.6, -0.8],
          [0.6, 0.8],
        ];
  let weights = [1, 1],
    share;
  if (budget?.endpoint) {
    const [[x, y], [u, v]] = directions;
    share = betaMomenta(budget, x * u + y * v);
    const { charged, neutral } = share;
    const largest = Math.max(charged, neutral);
    weights = [charged / largest, neutral / largest];
  }
  const momenta = directions.map(([x, y], i) => [x * weights[i], y * weights[i]]);
  const rx = -momenta.reduce((sum, p) => sum + p[0], 0);
  const ry = -momenta.reduce((sum, p) => sum + p[1], 0);
  return { directions, momenta, rx, ry, share };
}

export function drawDecay(c, w, h, view, { progress: t, daughter, mode, budget }) {
  if (mode.actor === 'fission' || mode.actor === 'alpha')
    return drawDrop(c, w, h, view, t, mode.actor === 'alpha', daughter);

  const { atom, yaw = 0, pitch = 0, panX = 0, panY = 0, zoom = 1 } = view;
  const size = Math.min(w, h);
  const active = t >= event;
  const dt = t - event;

  const recoil = ease(dt / 0.48);
  const { directions, momenta, rx, ry } = flight(mode, budget);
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
  const axes = (p) => {
    const front = p.z * ca - p.x * sa;
    return {
      x: p.x * ca + p.z * sa,
      y: p.y * cb + front * sb,
      z: front * cb - p.y * sb,
    };
  };
  const rotate = (p) => {
    const { x, y, z } = axes(p);
    return { x: x * r, y: y * r, z: z * r, r, kind: p.kind };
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
  const visible = !active
    ? sites
    : sites.flatMap((p) => {
        if (!reacted.includes(p)) return [p];
        return mode.from ? [{ ...p, kind: p.kind === proton ? neutron : proton }] : [];
      });
  const bodies = visible.map(project);
  c.save();
  glow(c, cx, cy, rr * 1.65, '#365cbb', '86');
  glow(c, cx, cy, rr * 1.17, '#ff8b56', '42');
  // Bring up a translucent surface in register with the schematic. The
  // changing nucleon stays opaque in front of both layers throughout.
  if (mode.from && focus) {
    c.globalAlpha = 0.48 * focus;
    drawNuclearDensity(c, cx, cy, rr, visible, axes, 1, null, 160);
  }
  c.globalAlpha = 1 - (mode.from ? 0.57 : 0.68) * focus;
  if (!spheres(c, bodies, cx, cy))
    for (const p of bodies.sort((a, b) => a.z - b.z)) bead(c, p.x, p.y, p.r, tone(p.kind));

  c.restore();
  const vertex = project(reacted[0]);
  if (active)
    for (const p of reacted) {
      const { x, y } = project(p);
      reactionFlash(c, x, y, (0.74 * size) / Math.sqrt(reacted.length), dt, '#9ed9ff');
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
    // At conversion the camera has centered the reacting nucleon. Both
    // outgoing tracks start there even as the daughter recoils away.
    const origin = mode.from ? { x: w / 2 + panX, y: h / 2 + panY } : project(reacted[i]);
    const [vx, vy] = directions[i];
    const targetX = w / 2 + panX + vx * 0.436 * size * zoom;
    const targetY = h / 2 + panY + vy * 0.436 * size * zoom;
    const dx = targetX - origin.x,
      dy = targetY - origin.y;
    const elapsed = Math.min(1, (dt * emitted[symbol].speed) / (1 - event));
    const u = mode.from ? 1 - (1 - elapsed) ** 2 : ease(elapsed);
    const x = origin.x + dx * u,
      y = origin.y + dy * u;
    c.save();
    const radius = r + (size * 0.03 - r) * u;
    if (!mode.from) {
      const source = face(emitted[symbol].kind);
      spotlight(c, x, y, radius, 1 - ease(u / 0.3), source, source, 0);
    }
    c.globalAlpha = mode.from ? ease((u - 0.13) / 0.16) : ease(u / 0.3);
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
    momentumArrow(c, size, x - size * 0.12, y, ...momenta[i], emitted[symbol].color, t);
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
