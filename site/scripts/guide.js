// Articles can link to an activity. An optional lesson renders
// the very same figure, input values and captions as the particle primer.
export const activities = {
  index: ['radiation', 0, 'Follow the energy from the Sun'],

  particles: ['visible', 2, 'Free an electron from sodium'],
  silicon: ['silicon', 0, 'Sweep the photon energy'],
  photons: ['interactions', 1, 'Compare three photon interactions'],
  plasma: ['plasma', 0, 'Compare plasma with neutral gas'],
  'galactic-cosmic-rays': ['protons', 2, 'Compare cosmic ray nuclei'],
  'solar-flares': ['acceleration', 2, 'Follow an electron as it emits an X-ray'],
  'solar-energetic-particles': ['sun', 1, 'Follow a solar eruption'],
  'visual-encoding': ['photon', 0, 'Compare photon wavelengths'],
  dose: ['water', 2, 'Compare energy loss in water'],
  shielding: ['fragments', 0, 'Follow a nucleus through aluminum'],
  'live-space-weather': ['sun', 2, 'Compare arrival times at Earth'],
};
export const destinations = [
  [
    'Air shower',
    'Trace a shower in the atmosphere',
    '../collisions/?scene=atmosphere',
    'atmospheric-secondaries',
  ],
  ['Silicon lab', 'Change the wafer thickness', '../silicon/?mode=sweep', 'silicon'],
  [
    'Collision lab',
    'Compare yields by impact parameter',
    '../lab/?mode=impact&run=Fe56-1&b=0.6&metric=neutrons',
    'impact reactions',
  ],
  [
    'ISS wall',
    'Trace fragments from an iron impact',
    '../collisions/?scene=wall&particle=Fe56',
    'collisions shielding',
  ],
  [
    'Collision lab',
    'Compare reaction angles and speeds',
    '../lab/?mode=events&run=Fe56-1&event=1&view=polar&t=1',
    'lab lab-methods',
  ],
  ['Collision lab', 'Explore Coulomb deflection', '../lab/?mode=geometry&b=1.15', 'lab'],
  [
    'Pair production',
    'Trace an electron and a positron',
    '../collisions/?scene=wall&particle=gamma&moment=impact',
    'photons',
  ],
  ['Silicon crystal', 'Trace an atomic displacement', '../particles/?id=alpha&mode=lattice', ''],
  [
    'Silicon lab',
    'Inspect simulated energy deposits',
    '../silicon/?mode=deposits&energyKeV=100',
    'validation',
  ],
  ['Silicon lab', 'Follow an induced charge pulse', '../silicon/?mode=pulse', ''],
  ['Silicon lab', 'Estimate nuclear battery power', '../silicon/?mode=power', ''],
  ['Magnetic deflection', 'Bend a proton beam', '../particles/?id=proton&mode=field', ''],
  ['Photoelectric effect', 'Eject an electron with an X-ray', '../particles/?id=xray&mode=photo', ''],
  ['Compton scattering', 'Change the scattering angle', '../particles/?id=gamma&mode=compton', ''],

  [
    'Spectrum explorer',
    'Compare particle flux by energy',
    '../explorer/',
    'models reading-the-numbers anomalous-cosmic-rays jovian-electrons solar-neutrons',
  ],
  ['Space plasma', 'Watch a solar storm', '../?watch=storm', 'solar-flares solar-energetic-particles'],
  ['Fly to Mars', 'Plan a crewed mission to Mars', '../mission/', 'mission'],
  [
    'Earth orbit',
    'Explore the ISS orbit',
    '../?v=2&f=iss',
    'quick-start radiation-belts geomagnetic-shielding',
  ],
];
