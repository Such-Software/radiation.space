// Source names refer to the incident population, even for particles born in aluminum.
export const sources = {
  gcr: ['Galactic cosmic rays (GCR)', 'These particles come from beyond our solar system.'],
  acr: [
    'Anomalous cosmic rays',
    'Atoms from interstellar space lose electrons. The resulting ions accelerate in the outer solar system.',
  ],
  sep: ['Solar energetic particles (SEP)', 'A burst from the Sun sends fast particles through space.'],
  trapped: [
    'Trapped in Earth’s radiation belts',
    'Earth’s magnetic field traps charged particles around the planet.',
  ],
  albedo: [
    'Atmospheric albedo',
    'Cosmic rays strike nuclei in the atmosphere. Some of the radiation escapes back into space.',
  ],
  secondary: [
    'Atmospheric secondaries',
    'Cosmic rays produce particles in the atmosphere. Some escape upward, then curve back toward Earth.',
  ],
  cxb: ['Cosmic X-rays and gamma rays', 'Distant sources fill the sky with high-energy light.'],
  solar: ['Quiet Sun', 'The Sun emits high-energy light even between flares.'],
  flare: ['Solar flare', 'A solar flare heats gas until it shines in X-rays.'],
  solar_wind: ['Solar wind', 'Plasma flows outward from the Sun, mostly protons and electrons.'],
  geo_plasma: ['Hot plasma', 'This shows an extreme case at geostationary orbit.'],
  jovian: ['Jupiter’s electrons', 'Electrons escape Jupiter’s magnetic field and travel through space.'],
  solar_n: ['Solar neutrons', 'Collisions in a solar flare knock neutrons loose.'],
  trapped_acr: [
    'Trapped anomalous cosmic rays',
    'Earth’s magnetic field catches ions of interstellar origin.',
  ],
  flare_hxr: ['Flare X-rays', 'Fast electrons slow down in solar gas and emit X-rays.'],
  flare_lines: ['Flare gamma rays', 'Excited nuclei in the flare release packets of light.'],
};

export const particles = {
  H: 'A proton is the nucleus of ordinary hydrogen.',
  n: 'Neutrons have no electric charge. They can transfer energy to nuclei by scattering.',
  'e-': 'An electron carries negative charge. Ejecting one from a neutral atom leaves a positive ion.',
  'e+': 'A positron is the electron’s antiparticle. It has the same mass and a positive charge.',
  gamma: 'Photons are packets of light. This graph starts at 1 keV. Sunlight is in the table.',
  pi: 'Pions are short-lived particles produced in nuclear collisions. Neutral pions usually decay into two photons.',
  ...Object.fromEntries(
    Object.entries({ He: 2, C: 6, O: 8, Si: 14, Fe: 26 }).map(([id, count]) => [
      id,
      `Each nucleus has ${count} protons. MeV/n means energy per proton or neutron.`,
    ]),
  ),
};

// All curves share the same sorted energy grid. Never count Total as a source or
// divide a rate by an event fluence. The readout compares only enabled source lines.
export function energySamples(spec, hidden, domain = spec.x.domain) {
  const lines = spec.series.filter((s) => !hidden.has(s.id) && s.role !== 'total');
  if (!lines.length) return [];
  return lines[0].x.filter(
    (e, i) =>
      e >= domain[0] &&
      e <= domain[1] &&
      lines.some((s) => s.y[i] > (spec.units[s.unit].floor ?? spec.floor)),
  );
}

export function leadingSource(spec, hidden, x, domain = spec.x.domain) {
  const lines = spec.series.filter((s) => !hidden.has(s.id) && s.role !== 'total');
  if (!lines.length) return null;
  const grid = lines[0].x;
  const i = grid.reduce((best, e, j) => {
    if (e < domain[0] || e > domain[1]) return best;
    if (best >= 0 && Math.abs(Math.log(e / x)) >= Math.abs(Math.log(grid[best] / x))) return best;
    return lines.some((s) => s.y[j] > (spec.units[s.unit].floor ?? spec.floor)) ? j : best;
  }, -1);
  if (i < 0) return null;
  const active = lines.filter((s) => s.y[i] > (spec.units[s.unit].floor ?? spec.floor));
  const rates = active.filter((s) => s.unit === 'rate');
  const group = rates.length ? rates : active;
  group.sort((a, b) => b.y[i] - a.y[i]);
  const lead = group[0];
  const sum = group.reduce((n, s) => n + s.y[i], 0);
  return {
    id: lead.id,
    x: grid[i],
    share: lead.y[i] / sum,
    unit: lead.unit,
    parts: group.map((s) => ({ id: s.id, label: s.label, share: s.y[i] / sum })),
  };
}
