// Answers are stable variant indices. Each choice changes the scene.
export const tasks = {
  atom: ['Which view maps likely electron positions?', 2, 'Denser dots mean a higher probability.'],
  ion: ['How can helium-4 become an alpha particle?', 1, 'Removing both electrons leaves the bare nucleus.'],
  radiation: ['Which traveler has electric charge?', 2, 'Each proton carries charge +e.'],
  photon: [
    'Where do individual hits build up fringes?',
    2,
    'Interference shapes the probability of each detection.',
  ],
  spectrum: ['Which example has the longest wavelength?', 0, 'Lower photon energy means longer wavelength.'],
  ionization: ['Which photon frees the fastest electron?', 1, '50 eV leaves 25.4 eV for motion.'],
  infrared: ['Which CO₂ motion absorbs near 15 µm?', 0, 'Bending changes the angle between bonds.'],
  visible: ['Which preset starts above the escape threshold?', 2, 'Each blue photon exceeds 2.46 eV.'],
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
  sun: [
    'Which structure can accelerate solar protons?',
    1,
    'Scattering across the shock can increase their energy.',
  ],
};

// A wrong choice is a chance to inspect evidence in that scene. Keep the
// correct slot empty so hints cannot accidentally reveal the next choice.
const hints = {
  atom: ['The rings group electrons by shell.', 'The nucleus contains protons and neutrons.', null],
  ion: ['He⁺ still binds one electron.', null, 'Capturing electrons reduces the positive charge.'],
  radiation: [
    'Visible photons have no charge.',
    'X-ray photons have no charge.',
    null,
    'Gravity bends light even though photons have no charge.',
  ],
  photon: [
    'Look for a pattern of individual hits.',
    'A single detection tells you where one photon arrived.',
    null,
  ],
  spectrum: [
    null,
    'Try a lower frequency than this microwave.',
    'Look beyond infrared toward lower frequencies.',
    'Red light is only hundreds of nanometers long.',
    'UV wavelengths are shorter than visible wavelengths.',
    'Look for much lower photon energy.',
    'These photons have the highest energy here.',
  ],
  ionization: ['Only 0.4 eV remains for motion.', null, '3 eV cannot free this electron.'],
  infrared: [
    null,
    'This stretch absorbs near 4.26 µm.',
    'FTIR measures a spectrum. Choose the matching vibration.',
  ],
  visible: ['The sweep starts below threshold in red light.', 'Each red photon still falls short.', null],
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
    'Most of this UV reflects.',
    'Most of these X-rays interact.',
    null,
  ],
  protons: ['Hydrogen-1 has no neutrons.', null, 'Iron-56 has 30 neutrons.'],
  beams: ['The source strips electrons.', 'Wider dot spacing means increasing speed.', null],
  'alpha-sources': ['Americium leaves neptunium-237.', 'Thorium leaves radium-228.', null],
  stopping: ['Look at energy loss across many atoms.', 'The lower energy beam stops sooner.', null],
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
        'Electric field',
        q === 0
          ? 'Two electrons screen the nucleus. The distant field nearly vanishes.'
          : 'Amber arrows show the ion’s field alone. At equal distance far outside the cloud, He²⁺ gives twice the field of He⁺.',
      ],
      [
        q ? 'Photoionization' : 'Radiative recombination',
        q
          ? 'Extreme UV frees each electron. Ground-state thresholds are 24.6 and 54.4 eV. Recoil is enlarged.'
          : 'Direct ground-state capture reverses photoionization. Each extreme ultraviolet photon carries binding plus kinetic energy, less tiny recoil. Other electron speeds give different energies.',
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
