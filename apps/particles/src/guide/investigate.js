// Answers are stable variant indices. A guess actually changes the scene.
// The feedback belongs to that choice, so keep comparisons available.
export const tasks = {
  atom: ['Where is most mass concentrated?', 1, 'Protons and neutrons dominate the mass.'],
  ion: ['Make an alpha particle.', 1, 'Only the helium-4 nucleus remains.'],
  radiation: ['What can a magnetic field deflect in space?', 2, 'Protons carry electric charge.'],
  photon: ['Which photon has the shortest wavelength?', 2, 'Blue has the most cycles here.'],
  spectrum: ['Find the example with the longest wavelength.', 0, 'Lower energy means longer wavelength.'],
  ionization: ['Which photon frees the fastest electron?', 1, '50 eV leaves about 25.4 eV for motion.'],
  infrared: ['Change the angle between the bonds.', 0, 'Bending changes the shape of the molecule.'],
  visible: ['Which light can eject an electron here?', 2, 'Blue clears the sodium threshold.'],
  ultraviolet: ['Excite hydrogen without ionizing it.', 0, 'The electron gains energy but stays bound.'],
  'xray-gamma': ['Which source emits a gamma ray here?', 2, 'The nucleus loses excitation energy.'],
  interactions: [
    'Which interaction leaves a lower-energy photon?',
    1,
    'The photon transfers energy to an electron.',
  ],
  silicon: ['Which example crosses this wafer most easily?', 4, 'Most of these gamma rays pass unchanged.'],
  protons: ['Find a nucleus with two neutrons.', 1, 'An alpha particle also has two protons.'],
  beams: ['Turn the beam without changing its speed.', 2, 'Magnetic forces steer the charged particles.'],
  'alpha-sources': ['Which decay leaves lead-206?', 2, 'Polonium loses two protons and two neutrons.'],
  stopping: ['Which beam has the deeper dose peak?', 2, 'Faster protons here reach farther into matter.'],
  water: [
    'Which nucleus loses energy fastest per micrometer?',
    2,
    'Iron transfers the most energy per micrometer.',
  ],
  fragments: ['Keep iron intact while ionizing atoms.', 1, 'The iron nucleus survives this pass.'],
  plasma: [
    'Where are electrons bound to individual atoms?',
    1,
    'Each neutral hydrogen atom holds one electron.',
  ],
  acceleration: ['Find light emitted by a deflected electron.', 2, 'The deflected electron emits an X-ray.'],
  sun: [
    'What accelerates protons ahead of escaping plasma?',
    1,
    'The expanding shock transfers energy to protons.',
  ],
};
export const chargeFor = (id, v) => (id === 'atom' ? 0 : [1, 2, 0][v]);
export const species = ['⁴He', '⁴He⁺', '⁴He²⁺'];
export function composition(id, v) {
  const charge = chargeFor(id, v);
  return { proton: 2, neutron: 2, electron: 2 - charge };
}
export function anatomy(id, v) {
  const q = chargeFor(id, v);
  if (id === 'ion')
    return [
      [
        'Charge',
        q === 0
          ? 'Two electrons balance two protons. The atom is neutral.'
          : q === 1
            ? 'Two protons and one bound electron give He⁺ a net charge of +1.'
            : 'Removing both electrons leaves an alpha particle with charge +2.',
      ],
      [
        'Reading the model',
        q
          ? 'Each blue wave packet represents a free electron. It carries one negative charge. The ripples illustrate wave behavior.'
          : 'The blue spheres mark possible positions of two bound electrons. Remove one and the nucleus still holds two protons and two neutrons.',
      ],
    ];
  return [
    [
      ['The nucleus', 'Mass and charge', 'The electron cloud'][v],
      [
        'Two protons identify the element as helium. Two neutrons bring the total to four nucleons.',
        'Almost all the mass sits here. Each proton has positive charge. Neutrons are electrically neutral.',
        'Each dot represents a possible electron position. Denser regions represent higher probability per unit volume.',
      ][v],
    ],
    [
      v === 1 ? 'Why the 4?' : v === 2 ? 'What changes?' : 'The cloud',
      [
        'The blue spheres show two possible electron positions. Resample to see another pair. We enlarge the nucleus for visibility.',
        'The 4 counts protons and neutrons together. Changing the electrons changes the charge, while the nucleus stays helium-4.',
        'Sampling again gives another possible arrangement. We approximate the cloud with a spherical 1s orbital. Helium still has only two electrons.',
      ][v],
    ],
  ];
}
