// Answers are stable variant indices. Each choice changes the scene.
export const tasks = {
  atom: ['Which view maps likely electron positions?', 2, 'Denser dots mean a higher probability.'],
  ion: ['How can helium-4 become an alpha particle?', 1, 'Removing both electrons leaves the bare nucleus.'],
  radiation: ['Which carries positive charge?', 2, 'Each proton carries charge +e.'],
  photon: [
    'Where do photon hits form bright bands?',
    2,
    'Interference makes hits more likely in bright bands.',
  ],
  spectrum: ['Which band has the longest waves?', 0, 'Lower photon energy means longer wavelength.'],
  ionization: ['Which photon frees the fastest electron?', 1, '50 eV leaves 25.4 eV for motion.'],
  infrared: ['Which CO₂ vibration absorbs 15 µm light?', 0, 'Bending changes the angle between bonds.'],
  visible: ['Which starts above sodium’s 2.46 eV threshold?', 2, 'Each blue photon exceeds 2.46 eV.'],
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
  silicon: [
    'Which beam passes through this wafer most easily?',
    4,
    'Over 99% of these gamma rays pass unchanged.',
  ],
  protons: ['Which nucleus has two neutrons?', 1, 'An alpha has two protons and two neutrons.'],
  beams: ['Which step bends the beam at constant speed?', 2, 'A magnetic field changes the direction.'],
  'alpha-sources': ['Which parent emits an alpha and leaves lead-206?', 2, '210 − 4 = 206 nucleons remain.'],
  stopping: ['Which beam’s energy loss peaks deepest?', 2, 'More starting energy moves the peak deeper.'],
  water: ['At equal MeV/u, which loses most energy per micrometer?', 2, 'Iron has the greatest charge here.'],
  fragments: ['When does iron keep all 56 nucleons?', 1, 'Iron ionizes aluminum without losing nucleons.'],
  plasma: ['Where are electrons bound to individual atoms?', 1, 'Each hydrogen atom holds one electron.'],
  acceleration: [
    'What can a deflected electron emit near an ion?',
    2,
    'The electron bends and emits an X-ray.',
  ],
  sun: [
    'What speeds up protons in this eruption?',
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
  photon: ['The traces show fields. Look for detector hits.', 'One slit gives a broad, bright center.', null],
  spectrum: [
    null,
    'Try a lower frequency than this microwave.',
    'Look beyond infrared toward lower frequencies.',
    'Red light is only hundreds of nanometers long.',
    'UV wavelengths are shorter than visible wavelengths.',
    'X-rays have shorter waves than visible light.',
    'These photons have the highest energy here.',
  ],
  ionization: ['Only 0.4 eV remains for motion.', null, '3 eV cannot free this electron.'],
  infrared: [
    null,
    'This stretch absorbs near 4.26 µm.',
    'FTIR measures a spectrum. Choose the matching vibration.',
  ],
  visible: [
    'The sweep starts below threshold in red light.',
    'More red light adds photons at the same energy.',
    null,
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
    'Most of this UV reflects.',
    'Most of these X-rays interact.',
    null,
  ],
  protons: ['Hydrogen-1 has no neutrons.', null, 'Iron-56 has 30 neutrons.'],
  beams: ['The source strips electrons.', 'Wider dot spacing means increasing speed.', null],
  'alpha-sources': ['Americium leaves neptunium-237.', 'Thorium leaves radium-228.', null],
  stopping: ['Compare the peak depths for both beams.', 'The lower energy beam stops sooner.', null],
  water: ['The proton has the smallest charge here.', 'Look for a higher nuclear charge.', null],
  fragments: ['Count the escaping proton and neutron.', null, 'Compare shows three different beams.'],
  plasma: ['These electrons move freely.', null, 'Free electrons drift against the field.'],
  acceleration: ['Reconnection changes the magnetic field.', 'These jets carry plasma away.', null],
  sun: ['Follow the fast plasma front beyond the flare.', null, 'Trace the proton back toward the Sun.'],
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
        'Blue markers sample a spherical 1s cloud. The field arrows bend toward free electrons. Separated opposite charges form a dipole.',
      ],
      [
        q ? 'Photoionization' : 'Radiative recombination',
        q
          ? 'A photon (γ) frees an electron. Energy left after binding and recoil becomes electron kinetic energy. Recoil is exaggerated.'
          : 'Capture releases a photon (γ). Its energy equals binding plus electron kinetic energy, less recoil. Faster electrons give higher energies.',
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
