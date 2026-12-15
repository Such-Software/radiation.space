import data from '../../../../site/static/water-stopping.json' with { type: 'json' };
export const waterReading = (t) => data.rows[Math.round(t * (data.rows.length - 1))];
const keys = ['proton', 'alpha', 'iron'],
  colors = ['#ff907e', '#ffd177', '#c4a2ff'];
const number = (x) => Number(x.toPrecision(3));
export const water = {
  id: 'water',
  title: 'Energy loss in water',
  short: 'Water',
  body: 'At similar speeds, which nucleus loses energy fastest per micrometer of water?',
  variants: ['Proton', 'Alpha', 'Iron-56'],
  position: () => 0.5,
  caption: [
    'Move the slider to change beam energy.',
    'Alpha particles lose about four times as much as protons.',
    'Iron strips electrons from many more molecules.',
  ],
  detail:
    'Each step compares equal kinetic energy per nucleon (proton or neutron). Each tick multiplies the energy loss by ten. Geant4 calculates average losses to electrons. Ejected electrons can carry energy away, so this does not measure local dose.',
  refs: [
    [
      'Geant4 electromagnetic models',
      'https://geant4.web.cern.ch/documentation/dev/plg_html/PhysicsListGuide/electromagnetic/Opt4.html',
    ],
    ['NASA beam values', 'https://doi.org/10.1371/journal.pbio.3000669.t003'],
    ['Brookhaven iron beams', 'https://www.bnl.gov/nsrl/userguide/beam-ion-species-and-energies.php'],
  ],
  draw(c, w, h, t, v) {
    const row = waterReading(t),
      s = Math.min(1.65, w / 355, h / 310),
      left = Math.max(23, w * 0.09),
      right = w - left,
      x = (a) => left + ((right - left) * (Math.log10(a) + 1)) / 5;
    function label(text, u, y, color, align = 'left', size = 16) {
      c.font = '600 ' + Math.max(14, s * size) + 'px system-ui';
      c.textAlign = align;
      c.textBaseline = 'middle';
      c.fillStyle = color;
      c.fillText(text, u, y);
    }
    label(row.energyMeVPerNucleon + ' MeV per nucleon', w / 2, h * 0.09, '#72efd4', 'center', 21);
    for (const k of [0.1, 1, 10, 100, 1000, 10000]) {
      c.fillStyle = '#c2dfff22';
      c.fillRect(x(k), h * 0.17, 1, h * 0.62);
      label(k, x(k), h * 0.845, '#b4c8dd', 'center', 14);
    }
    label('Energy loss (keV/µm)', w / 2, h * 0.947, '#dfebfa', 'center');
    keys.forEach((key, i) => {
      const y = h * (0.32 + 0.22 * i),
        u = x(row[key]),
        color = colors[i];
      c.fillStyle = '#354863';
      c.fillRect(left, y, right - left, 1);
      const g = c.createLinearGradient(left, 0, u, 0);
      g.addColorStop(0, color + '24');
      g.addColorStop(1, color);
      c.fillStyle = g;
      c.fillRect(left, y - 1.5 * s, u - left, 3 * s);
      c.beginPath();
      c.arc(u, y, 5 * s, 0, 2 * Math.PI);
      c.shadowColor = color;
      c.shadowBlur = 14;
      c.fillStyle = color;
      c.fill();
      c.shadowBlur = 0;
      if (i === v) {
        c.beginPath();
        c.arc(u, y, 10 * s, 0, 2 * Math.PI);
        c.strokeStyle = color;
        c.stroke();
      }
      label(water.variants[i], left, y - h * 0.085, color);
      label(number(row[key]) + ' keV/µm', right, y - h * 0.085, '#f2f7ff', 'right');
    });
  },
  reading(t, v) {
    const row = waterReading(t);
    return (
      row.energyMeVPerNucleon +
      ' MeV per nucleon, ' +
      this.variants[v] +
      ' loses ' +
      number(row[keys[v]]) +
      ' keV per micrometer'
    );
  },
};
