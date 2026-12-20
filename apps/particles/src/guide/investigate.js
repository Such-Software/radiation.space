// Answers are stable variant indices. Each choice changes the scene.
export const tasks = {
  atom: ['Which view maps likely electron positions?', 2, 'Denser dots mean a higher probability.'],
  ion: ['How can helium-4 become an alpha particle?', 1, 'Removing both electrons leaves the bare nucleus.'],
  radiation: ['Which radiation carries electric charge?', 2, 'Each proton carries one positive charge.'],
  photon: ['Which color has the shortest wavelength?', 2, 'Six blue cycles fit across the same distance.'],
  spectrum: ['Which example has the longest wavelength?', 0, 'Lower photon energy means longer wavelength.'],
  ionization: ['Which photon frees the fastest electron?', 1, '50 eV leaves 25.4 eV for motion.'],
  infrared: ['Which vibration absorbs the longer wavelength?', 0, 'Bending absorbs 15 µm light.'],
  visible: ['Which light can free an electron here?', 2, 'Blue exceeds the 2.46 eV escape threshold.'],
  ultraviolet: [
    'Which photon excites hydrogen without ionizing it?',
    0,
    'The electron gains energy but stays bound.',
  ],
  'xray-gamma': ['Which source emits a gamma ray here?', 2, 'The nucleus releases its excess energy.'],
  interactions: [
    'Which interaction leaves a lower-energy photon?',
    1,
    'The electron takes some of the photon’s energy.',
  ],
  silicon: ['Which example has the highest transmission?', 4, 'Over 99% of these gamma rays pass unchanged.'],
  protons: ['Which nucleus has two neutrons?', 1, 'An alpha has two protons and two neutrons.'],
  beams: ['Where does the path bend at constant speed?', 2, 'A magnetic field changes the direction.'],
  'alpha-sources': ['Which decay leaves lead-206?', 2, 'Polonium-210 loses four nucleons.'],
  stopping: ['Which proton beam deposits energy deepest?', 2, 'More starting energy moves the peak deeper.'],
  water: [
    'At equal energy per nucleon, which loses most per micrometer?',
    2,
    'Iron has the greatest charge here.',
  ],
  fragments: ['Which single iron track stays intact?', 1, 'Iron ionizes aluminum without losing nucleons.'],
  plasma: ['Where are electrons bound to individual atoms?', 1, 'Each hydrogen atom holds one electron.'],
  acceleration: ['Where does an electron radiate near an ion?', 2, 'The electron bends and emits an X-ray.'],
  sun: ['What speeds up protons ahead of the plasma?', 1, 'The expanding shock transfers energy to protons.'],
};

// A wrong choice is a chance to inspect evidence in that scene. Keep the
// correct slot empty so hints cannot accidentally reveal the next choice.
const hints = {
  atom: ['The rings group electrons by shell.', 'The nucleus contains protons and neutrons.', null],
  ion: ['One electron still surrounds helium.', null, 'Recombination restores a missing electron.'],
  radiation: ['Visible photons have no charge.', 'X-ray photons have no charge.', null],
  photon: ['Four red cycles span the screen.', 'Can more than five cycles fit?', null],
  spectrum: [
    null,
    'Look below visible light in energy.',
    'UV wavelengths are shorter than visible wavelengths.',
    'Find a wavelength measured in micrometers.',
    'These photons have the highest energy.',
  ],
  ionization: ['Only 0.4 eV remains for motion.', null, '3 eV cannot free this electron.'],
  infrared: [null, 'Stretching absorbs 4.26 µm light. Compare bending.'],
  visible: [
    'One red photon falls short.',
    'Each red photon still falls short.',
    null,
    'This shows the crystal’s structure.',
  ],
  ultraviolet: [null, '15 eV frees the electron.', '4 eV cannot reach the next level.'],
  'xray-gamma': ['A shell transition releases an X-ray.', 'The slowing electron releases an X-ray.', null],
  interactions: [
    'Absorption removes the incoming photon.',
    null,
    'The photon becomes two charged particles.',
  ],
  silicon: [
    'About half pass. Can more get through?',
    'Almost none cross the wafer.',
    'The surface absorbs most of this UV.',
    'Most of these X-rays interact.',
    null,
  ],
  protons: ['Hydrogen-1 has no neutrons.', null, 'Iron-56 has 30 neutrons.'],
  beams: ['The source strips electrons.', 'Wider dot spacing means increasing speed.', null],
  'alpha-sources': ['Americium leaves neptunium-237.', 'Thorium leaves radium-228.', null],
  stopping: ['Compare the two beam energies.', 'Compare the solid peak with the dashed peak.', null],
  water: ['Find the marker farthest right.', 'Another beam loses even more energy.', null],
  fragments: ['Iron loses two nucleons here.', null, 'Compare shows three different beams.'],
  plasma: ['These electrons move freely.', null, 'Free electrons drift against the field.'],
  acceleration: ['Watch how the field lines reconnect.', 'These jets carry plasma away.', null],
  sun: ['A flare sends out light.', null, 'Trace the proton back toward the Sun.'],
};
export const retryHint = (id, v) => hints[id][v];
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
        q ? 'Photoionization' : 'Radiative recombination',
        q
          ? 'Blue waves mark free electrons. Removing the first requires about 24.6 eV and the second 54.4 eV.'
          : 'He⁺ can bind a free electron and release energy as light. An isolated ion can stay charged indefinitely.',
      ],
    ];
  return [
    [
      ['The nucleus', 'Mass and charge', 'The electron cloud'][v],
      [
        'Helium-4 is helium’s most abundant isotope. Two protons (Z) plus two neutrons (N) give mass number A=4.',
        'Almost all the mass sits here. Each proton has positive charge. Neutrons are electrically neutral.',
        'The shell diagram shows both electrons. The cloud shows where repeated measurements would tend to find them.',
      ][v],
    ],
    [
      v === 1 ? 'Why the 4?' : v === 2 ? 'What changes?' : 'The cloud',
      [
        'Both electrons share one orbital. We enlarge the nucleus for visibility.',
        'Z counts protons. N counts neutrons. Their sum A is the mass number. Electrons affect charge only.',
        'Each dot samples a spherical 1s model. Even with thousands of dots, helium still has two electrons.',
      ][v],
    ],
  ];
}
