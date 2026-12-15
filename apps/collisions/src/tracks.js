// Particle colors from the Barns & Neutrons Hall. Colors are a key, not emission spectra.
export function family(species) {
  if (species.startsWith('kaon')) return 'Kaons';
  if (species.startsWith('pi')) return 'Pions';
  if (species.startsWith('mu')) return 'Muons';
  if (species.includes('nu_')) return 'Neutrinos';
  return (
    {
      proton: 'Protons',
      neutron: 'Neutrons',
      'e-': 'Electrons',
      'e+': 'Positrons',
      gamma: 'Photons',
      alpha: 'Alpha particles',
    }[species] || 'Ions'
  );
}
export const colors = {
  Protons: '#c8544a',
  Neutrons: '#e9ddc2',
  Electrons: '#9ad0ff',
  Positrons: '#ffd27a',
  Photons: '#c8fff0',
  'Alpha particles': '#ffd24a',
  Neutrinos: '#cfd6ff',
  Muons: '#59edbb',
  Kaons: '#ff926b',
  Pions: '#f29bc8',
  Ions: '#b297ff',
};
export function counts(event) {
  const byType = new Map();
  for (const t of event.tracks) {
    const name = family(t.species);
    byType.set(name, 1 + (byType.get(name) || 0));
  }
  return [...byType.keys()].sort((a, b) => byType.get(b) - byType.get(a));
}
export function started(births, t) {
  let lo = 0,
    hi = births.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (births[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Follow individual branches in these two recorded events. IDs are local to these seeds.
export const examples = {
  wall: [323, 326, 340, 343],
  atmosphere: [17, 5449, 5450, 5900, 5901, 5917, 5918],
};
export function cabinEntries(event) {
  const bottom = -event.wall.thicknessM / 2;
  return event.tracks
    .flatMap((track) => {
      const { points } = track;
      for (let i = 1; i < points.length; i++) {
        const [t, , y] = points[i - 1],
          [end, , Y] = points[i];
        if (y >= bottom && Y < bottom) return [{ track, time: t + ((end - t) * (bottom - y)) / (Y - y) }];
      }
      return [];
    })
    .sort((a, b) => a.time - b.time);
}
export function entries(event) {
  return cabinEntries(event).map((entry) => entry.time);
}
