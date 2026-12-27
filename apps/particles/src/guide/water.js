import data from '../../../../site/static/water-stopping.json' with { type: 'json' };
export const waterReading = (t) => data.rows[Math.round(t * (data.rows.length - 1))];
const keys = ['proton', 'alpha', 'iron'],
  colors = ['#ff907e', '#ffd177', '#c4a2ff'];
const number = (x) => Number(x.toPrecision(3));

// A cutaway along the beam axis. Only the indicated water path has a length.
// The moving glints suggest direction, with no scale in time, energy or yield.
function apparatus(c, w, h, t, v, label, scale) {
  const color = colors[v],
    y = h * 0.51,
    x1 = w * 0.355,
    x2 = w * 0.801,
    span = x2 - x1,
    r = Math.min(h * 0.209, w * 0.145),
    dx = Math.min(r * 0.69, w * 0.067),
    dy = 0.46 * dx,
    u = Math.max(1, scale);
  function fill(points, color, edge, width = 1) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    if (color) {
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    if (edge) {
      c.lineWidth = width;
      c.strokeStyle = edge;
      c.stroke();
    }
  }
  const line = (a, b, color, width = 1) => fill([a, b], null, color, width);
  function ramp(x1, y1, x2, y2, stops) {
    const g = c.createLinearGradient(x1, y1, x2, y2);
    stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
    return g;
  }
  function flare(cx, cy, radius, tone) {
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, radius);
    g.addColorStop(0, tone + 'bd');
    g.addColorStop(0.24, tone + '56');
    g.addColorStop(1, tone + '00');
    c.fillStyle = g;
    c.fillRect(cx - radius, cy - radius, 2 * radius, 2 * radius);
  }
  function dot(x, y, r, color) {
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  }
  // Water prism, with the center line intersecting the midpoint of each end.
  const A = [x1 - dx, y - r + dy],
    B = [x2 - dx, y - r + dy],
    C = [x2 + dx, y - r - dy],
    D = [x1 + dx, y - r - dy];
  const [E, F, G, H] = [A, B, C, D].map(([x, y]) => [x, y + 2 * r]);
  flare((x1 + x2) / 2, y, r * 1.85, '#08587c');
  fill([D, C, G, H], ramp(0, C[1], 0, G[1], ['#186a9b', '#0b385d', '#041932']), '#58a7da91');
  fill([E, F, G, H], ramp(E[0], E[1], H[0], H[1], ['#287890', '#39b7e750', '#125681']), '#acfdff7d');
  fill([A, D, H, E], ramp(A[0], 0, D[0], 0, ['#519fc4', '#1575ac99', '#4ecbff55']), '#a2e4fa');
  fill([B, C, G, F], ramp(B[0], 0, C[0], 0, ['#276c90', '#1167a5aa', '#2793de77']), '#b7f4ff94');
  fill([A, B, C, D], ramp(0, C[1], 0, B[1], ['#8deaff', '#3cbee1', '#2284ad', '#bdffff']), '#a7efff');
  for (let i = 1; i < 27; i++) {
    const x = A[0] + (i / 28) * span,
      top = A[1],
      f = Math.sin(i * 1.32);
    line([x, top], [x + dx * (1.4 + 0.4 * f), top - dy * (1.4 + 0.4 * f)], '#ffffff35', 0.5 * u);
  }
  // Incident beamline. The annular aperture and guide rings share a 3D axis.
  function cylinder(a, b, rad, ring = false) {
    const metal = ring
      ? ['#4c291e', '#ffcf88', '#bc673b', '#683721', '#261318', '#bf6a45']
      : ['#364d64', '#b8d7ee', '#536885', '#20364b', '#091323', '#273949'];
    const axis = y - rad;
    c.fillStyle = ramp(0, axis, 0, y + rad, metal);
    c.beginPath();
    c.ellipse(a, y, rad * 0.23, rad, 0, Math.PI / 2, Math.PI * 1.5);
    c.lineTo(b, axis);
    c.ellipse(b, y, rad * 0.23, rad, 0, -Math.PI / 2, Math.PI / 2);
    c.closePath();
    c.fill();
    c.beginPath();
    c.ellipse(b, y, rad * 0.23, rad, 0, 0, 2 * Math.PI);
    c.fillStyle = ring ? '#733c2d' : '#203247';
    c.fill();
    c.strokeStyle = ring ? '#fcaf63' : '#82a3bb';
    c.lineWidth = 0.7 * u;
    c.stroke();
  }
  cylinder(0.02 * w, 0.151 * w, r * 0.56);
  for (let i = 0; i < 5; i++) cylinder(w * (0.025 + 0.017 * i), w * (0.036 + 0.017 * i), r * 0.7, true);
  cylinder(w * 0.105, w * 0.14, r * 0.56);
  cylinder(w * 0.132, w * 0.165, r * 0.665);
  cylinder(w * 0.164, w * 0.202, r * 0.384);
  c.beginPath();
  c.ellipse(w * 0.202, y, 0.079 * r, 0.305 * r, 0, 0, 2 * Math.PI);
  c.fillStyle = '#071321';
  c.fill();
  flare(w * 0.208, y, 0.38 * r, color);
  // Direction is indicated by a pulsing bead in the beam. The faint side
  // branches illustrate energy transfer to electrons. Their count has no units.
  const start = 0.202 * w,
    end = 0.95 * w;
  line([start, y], [end, y], color + '35', u * 11);
  line([start, y], [end, y], color + '99', u * 4);
  line([start, y], [end, y], '#fffbf1', u * 1.55);
  // Keep the three densities distinguishable across a >600-fold range.
  // The absolute intensity is read from the chart, never by counting flecks.
  const losses = waterReading(t);
  const count = Math.round(8 + Math.log10(losses[keys[v]] / losses.proton) * 8);
  for (let i = 0; i < count; i++) {
    const a = x1 + span * 0.91 * ((i + 0.7) / count),
      sign = i % 2 === 0 ? 1 : -1,
      phase = (i * 7.53 + t * 6) % 1;
    const b = a + span * 0.085,
      k = sign * r * (0.25 + 0.49 * (0.5 + 0.5 * Math.sin(i * 4.24)));
    const col = '#99f6ff';
    const mid = [a + (b - a) * 0.7, y + k * 0.44];
    c.globalAlpha = 0.5 + 0.4 * Math.cos(phase * Math.PI * 2);
    fill([[a, y], mid, [b, y + k]], null, col, 0.95 * u);
    dot(b, y + k, 1.6 * u, col);
    flare(b, y + k, 5 * u, col);
    c.globalAlpha = 1;
  }
  const ex = x1 + span * 0.43,
    ey = y - r * 0.78;
  line([ex - span * 0.096, y], [ex, ey], '#d5fbff', 1.3 * u);
  flare(ex, ey, 11 * u, '#7cffff');
  dot(ex, ey, 2.6 * u, '#eaffff');
  label('Ejected electron', ex, h * 0.114, '#adf3ff', 'center', 14);
  const stemStart = h * 0.114 + 8 * u;
  line([ex, stemStart], [ex, ey - 5 * u], '#083d60', 2.7 * u);
  line([ex, stemStart], [ex, ey - 5 * u], '#c3f3ff', 1.1 * u);
  // Glazed front face and reeds of reflected light.
  fill(
    [A, B, F, E],
    ramp(0, A[1], 0, E[1], ['#94eaff40', '#65cbff10', '#0043960a', '#43deff23']),
    '#93edff99',
  );
  for (const x of [A[0], B[0]]) line([x, A[1]], [x, E[1]], '#e2fcffaa', u);
  fill([A, [A[0] + span * 0.14, A[1]], [E[0] + span * 0.02, E[1]], E], '#e3fcff12');
  const beamPhase = (t * 6 + 0.52) % 1,
    head = start + (end - start) * beamPhase;
  flare(head, y, r * 0.56, color);
  line(
    [Math.max(start, head - 0.08 * w), y],
    [head, y],
    ramp(head - 0.08 * w, 0, head, 0, [color + '00', '#fff6e8']),
    3 * u,
  );
  dot(head, y, 3.8 * u, '#fff9f4');
  fill(
    [
      [end - 2 * u, y - 5 * u],
      [end + 6 * u, y],
      [end - 2 * u, y + 5 * u],
    ],
    color,
  );
  // Path length is along the center line, not the apparent width of the glass.
  const guide = h * 0.9;
  for (const x of [x1, x2]) {
    c.setLineDash([3 * u, 3 * u]);
    line([x, y + 5 * u], [x, guide], '#bcecf7a1');
    c.setLineDash([]);
    line([x, guide - 3 * u], [x, guide + 4 * u], '#bcecf7', u);
  }
  const mid = (x1 + x2) / 2,
    txt = '1 µm of water';
  const half = label(txt, mid, guide, '#d4f5ff', 'center', 15) / 2 + 6 * u;
  if (half < span / 2) {
    line([x1, guide], [mid - half, guide], '#bcecf7', u);
    line([mid + half, guide], [x2, guide], '#bcecf7', u);
  }
}
export const water = {
  id: 'water',
  title: 'Energy loss in water',
  short: 'Water',
  body: 'At equal speed, energy loss grows with the square of the ion’s charge.',
  variants: ['Proton', 'Alpha', 'Iron-56'],
  position: () => 0.5,
  duration: 16000,
  caption: [
    'Each tick means ten times the energy loss.',
    'Alphas lose about four times as much as protons.',
    'Iron’s +26e charge makes a dense track.',
  ],
  detail:
    'Geant4 estimates mean energy lost to electrons per micrometer of water. MeV/u expresses kinetic energy per nucleon. Ticks multiply loss by ten. The tracks are schematic. Ejected electrons can carry energy out of the water, so loss alone cannot determine dose.',
  refs: [
    ['NIST stopping power', 'https://physics.nist.gov/PhysRefData/Star/Text/appendix.html'],
    [
      'Geant4 electromagnetic models',
      'https://geant4.web.cern.ch/documentation/dev/plg_html/PhysicsListGuide/electromagnetic/Opt4.html',
    ],
    ['NASA beam values', 'https://doi.org/10.1371/journal.pbio.3000669.t003'],
    ['Brookhaven iron beams', 'https://www.bnl.gov/nsrl/userguide/beam-ion-species-and-energies.php'],
  ],
  describe(v) {
    return (
      this.variants[v] +
      ' beam crossing a one-micrometer path in water. Each chart step multiplies energy loss by ten.'
    );
  },
  draw(c, w, h, t, v) {
    const row = waterReading(t),
      s = Math.max(0.82, Math.min(1.85, w / 410, h / 330)),
      left = Math.max(6, w * 0.027),
      right = w - left;
    function label(text, u, y, color, align = 'left', size = 16) {
      c.font = '600 ' + Math.max(15, s * size) + 'px system-ui';
      c.textAlign = align;
      c.textBaseline = 'middle';
      c.fillStyle = color;
      c.fillText(text, u, y);
      return c.measureText(text).width;
    }
    const top = Math.min(h * 0.065, 21 * s);
    const ratio = number(row[keys[v]] / row.proton);
    label(v === 0 ? 'Proton beam' : ratio + '× proton loss', left, top, colors[v], 'left', 18);
    label(
      row.energyMeVPerNucleon + (w < 390 ? ' MeV/u' : ' MeV per nucleon'),
      right,
      top,
      '#d2efff',
      'right',
      18,
    );
    c.save();
    c.translate(0, top * 1.42);
    apparatus(c, w, h * 0.54 - top * 1.42, t, v, label, s);
    c.restore();
    const xStart = left + 70 * s,
      xEnd = right - 70 * s;
    const x = (a) => xStart + ((xEnd - xStart) * (Math.log10(a) + 1)) / 5;
    const y0 = h * 0.586,
      step = h * 0.115;
    label('Mean loss', left, y0, '#adc9df', 'left', 14);
    label('keV/µm', right, y0, '#adc9df', 'right', 14);
    for (const k of [1, 10, 100, 1000]) {
      c.fillStyle = '#c2dfff30';
      c.fillRect(x(k), y0 + 11 * s, 1, h * 0.39 - 11 * s);
      label(w < 365 && k === 1000 ? '1k' : k, x(k), y0, '#adc9df', 'center', 14);
    }
    keys.forEach((key, i) => {
      const y = y0 + step * (i + 1),
        u = x(row[key]),
        color = colors[i];
      if (i === v) {
        c.beginPath();
        c.roundRect(left / 4, y - 0.46 * step, w - left / 2, 0.92 * step, 6 * s);
        c.fillStyle = color + '16';
        c.fill();
        c.fillStyle = color;
        c.fillRect(left / 4, y - 0.31 * step, 2 * s, 0.62 * step);
      }
      c.fillStyle = '#354863';
      c.fillRect(xStart, y, xEnd - xStart, 1);
      const g = c.createLinearGradient(xStart, 0, u, 0);
      g.addColorStop(0, color + '24');
      g.addColorStop(1, color);
      c.fillStyle = g;
      c.fillRect(xStart, y - 1.5 * s, u - xStart, 3 * s);
      c.beginPath();
      c.arc(u, y, 4 * s, 0, 2 * Math.PI);
      c.shadowColor = color;
      c.shadowBlur = 9 * s;
      c.fillStyle = color;
      c.fill();
      c.shadowBlur = 0;
      if (i === v) {
        c.beginPath();
        c.arc(u, y, 7 * s, 0, 2 * Math.PI);
        c.strokeStyle = color;
        c.lineWidth = 1.2 * s;
        c.stroke();
      }
      label(water.variants[i], left, y, color, 'left', 16);
      label(number(row[key]), right, y, '#f2f7ff', 'right', 17);
    });
  },
  reading(t, v) {
    const row = waterReading(t);
    return (
      row.energyMeVPerNucleon +
      ' MeV per nucleon, ' +
      this.variants[v] +
      ' beam. ' +
      number(row[keys[v]] / row.proton) +
      ' times the proton loss. Mean loss in keV per micrometer. ' +
      keys.map((key, i) => this.variants[i] + ' ' + number(row[key])).join(', ')
    );
  },
};
