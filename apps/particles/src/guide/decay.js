// Adapted from Barns & Neutrons NucleusActor. Paths and time are illustrative.
import { bead, glow, photonPacket, matterWave, particleColors as colors } from '../material.js';
import { drawAtom } from './helium.js';

function particle(c, symbol, x, y, r, angle, t) {
  if (symbol === 'α') {
    glow(c, x, y, r * 3, colors.alpha, 'cf');
    for (const i of [-1, 1]) {
      bead(c, x + i * r * 0.55, y + i * r * 0.5, r * 0.59, colors.boundProton, 1);
      bead(c, x - i * r * 0.55, y + i * r * 0.5, r * 0.59, colors.boundNeutron, 0);
    }
  } else if (symbol === 'n' || symbol === 'p') {
    bead(
      c,
      x,
      y,
      r * 0.68,
      symbol === 'p' ? colors.boundProton : colors.boundNeutron,
      Number(symbol === 'p'),
    );
  } else {
    const color = symbol === 'e⁻' ? colors.electron : symbol === 'e⁺' ? colors.positron : colors.neutrino;
    matterWave(c, x, y, angle, r * 3, color, t * 10);
  }
  c.save();
  c.font = 'bold 19px sans-serif';
  c.textAlign = 'center';
  c.lineWidth = 4;
  c.strokeStyle = '#07121f';
  c.fillStyle = '#fff';
  c.strokeText(symbol, x, y + r + 18);
  c.fillText(symbol, x, y + r + 18);
  c.restore();
}

export function drawDecay(c, w, h, view, { progress, daughter, mode }) {
  if (mode.actor === 'fission') return fission(c, w, h, view, progress);
  const u = (progress - 0.35) / 0.65;
  const r = Math.min(w, h);
  const cx = w / 2,
    cy = h / 2;
  // Leave room around the nucleus for the outgoing particles.
  const state = { ...view, panX: 0, panY: 0, zoom: 0.52, atom: u >= 0 && !mode.from ? daughter : view.atom };
  const bodies = drawAtom(c, w, h, 1, 1, state);
  const vertex = bodies.findLast((p) => p.kind === mode.from) ?? { x: cx, y: cy, r: r * 0.05 };
  const { x, y } = vertex;
  glow(c, x, y, vertex.r * 2.5, '#ffcf80', 'aa');
  if (u < 0) {
    if (mode.absorb) particle(c, mode.absorb, x + (w * 0.09 - x) * -u * 1.85, y, r * 0.045, 0, progress);
    return;
  }
  if (mode.from) {
    const proton = mode.from === 'neutron';
    bead(c, x, y, vertex.r, proton ? colors.boundProton : colors.boundNeutron, Number(proton));
  }
  mode.emit.forEach((symbol, i) => {
    const dx = (i ? 0.1 : 0.9) * w - x,
      dy = (i ? 0.66 : 0.21) * h - y;
    const tail = c.createLinearGradient(x, y, x + dx * u, y + dy * u);
    tail.addColorStop(0, '#ffffff00');
    tail.addColorStop(1, symbol === 'α' ? '#ffd27cc0' : '#a1d9ffbb');
    c.strokeStyle = tail;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + dx * u, y + dy * u);
    c.stroke();
    particle(c, symbol, x + dx * u, y + dy * u, r * 0.045, Math.atan2(dy, dx), progress);
  });
}

// Split the visible beads themselves. No fixed fragment identities or yields.
function fission(c, w, h, view, progress) {
  const r = Math.min(w, h);
  const u = Math.max(0, (progress - 0.35) / 0.65);
  const stretch = Math.sin(Math.PI * Math.min(1, progress / 0.65));
  const shift = 0.27 * w * (1 - (1 - u) ** 2);
  const state = { ...view, zoom: 0.46, panX: 0, panY: 0 };
  c.save();
  c.globalAlpha = 0;
  const bodies = drawAtom(c, w, h, 1, 1, state);
  c.restore();
  const free = bodies.filter((p) => p.kind === 'neutron').slice(-3);
  const flash = Math.exp(-(((progress - 0.4) * 11) ** 2));
  glow(c, w / 2, h / 2, r * 0.65, '#ff9759', '80');
  for (const b of bodies) {
    const side = b.x < w / 2 ? -1 : 1;
    const i = free.indexOf(b);
    let x = b.x + (b.x - w / 2) * 0.38 * stretch + side * shift;
    let y = b.y + side * shift * 0.13;
    if (i >= 0 && u) {
      x = b.x + u * w * [-0.22, 0.08, 0.24][i];
      y = b.y + u * h * [-0.54, 0.61, -0.57][i];
      glow(c, x, y, b.r * 2.8, '#ffe4af', 'be');
    }
    const proton = b.kind === 'proton';
    bead(c, x, y, b.r, proton ? colors.boundProton : colors.boundNeutron, Number(proton));
  }
  c.globalAlpha = flash;
  glow(c, w / 2, h / 2, r * 0.42, '#ffcc85', 'ee');
  c.globalAlpha = 1;
  if (u > 0)
    photonPacket(
      c,
      w * (0.5 - u * 0.41),
      h * (0.5 + u * 0.39),
      Math.atan2(h * 0.39, -w * 0.41),
      r * 0.19,
      colors.gamma,
      4,
      u * 15,
    );
}
