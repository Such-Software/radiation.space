import { drawDrop } from './drop.js';
// Adapted from Barns & Neutrons NucleusActor. Paths and time are illustrative.
import { bead, glow, matterWave, particleColors as colors } from '../material.js';
import { drawAtom } from './helium.js';

function particle(c, symbol, x, y, r, angle, t) {
  if (symbol === 'n' || symbol === 'p') {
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
  if (mode.actor === 'fission' || mode.actor === 'alpha')
    return drawDrop(c, w, h, view, progress, mode.actor === 'alpha');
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
