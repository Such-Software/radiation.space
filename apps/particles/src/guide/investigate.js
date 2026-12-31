// Answers are stable variant indices. Each choice changes the scene.
export const tasks = {
  atom: [
    'Which view maps likely electron positions?',
    2,
    'Each dot samples a possible position. Denser patches mean an electron is more likely there.',
  ],
  ion: [
    'How can helium-4 become an alpha particle?',
    1,
    'Removing both electrons exposes helium’s bare nucleus, an alpha particle.',
  ],
  radiation: [
    'Which carries positive charge?',
    2,
    'Each proton carries charge +e. Sunlight and X-rays consist of electrically neutral photons.',
  ],
  photon: [
    'Where do photon hits form bright bands?',
    2,
    'The slits’ waves reinforce where hits cluster into bands.',
  ],
  spectrum: [
    'Which band has the longest waves?',
    0,
    'At 100 MHz, each cycle spans 3 m. Lower frequencies give longer wavelengths.',
  ],
  ionization: [
    'Which photon frees the fastest electron?',
    1,
    'Ionization costs 24.6 eV, leaving about 25.4 eV for motion.',
  ],
  infrared: [
    'Which CO₂ vibration absorbs 15 µm light?',
    0,
    'The angle between the bonds oscillates. Light near 15 µm matches this bending vibration.',
  ],
  visible: [
    'Which starts above sodium’s 2.46 eV threshold?',
    2,
    'Each blue photon exceeds 2.46 eV, leaving energy for electron motion.',
  ],
  ultraviolet: [
    'Which photon excites hydrogen without ionizing it?',
    0,
    '10.2 eV matches the level gap, so the electron stays bound.',
  ],
  'xray-gamma': [
    'Which source emits a gamma ray here?',
    2,
    'The nucleus loses excess energy by emitting a gamma ray.',
  ],
  interactions: [
    'Which interaction leaves a lower-energy photon?',
    1,
    'The recoiling electron takes energy from the photon. The scattered photon leaves with a longer wavelength.',
  ],
  silicon: [
    'Which beam crosses this wafer most easily?',
    4,
    'Over 99% pass through because these gamma rays rarely interact here.',
  ],
  protons: [
    'Which nucleus has two neutrons?',
    1,
    'Four nucleons minus two protons leaves two neutrons in the alpha particle.',
  ],
  beams: [
    'What bends the beam at constant speed?',
    2,
    'Magnetic force bends the path sideways. Dot spacing stays constant.',
  ],
  'alpha-sources': [
    'Which alpha emitter leaves lead-206?',
    2,
    'The alpha carries away two protons and two neutrons. Polonium-210 becomes lead-206.',
  ],
  stopping: [
    'Which beam’s energy loss peaks deepest?',
    2,
    'Higher-energy protons travel farther before reaching peak energy loss.',
  ],
  water: [
    'At equal MeV/u, which loses most energy per µm?',
    2,
    'Iron’s +26e charge pulls hardest on surrounding electrons.',
  ],
  fragments: [
    'When does iron keep all 56 nucleons?',
    1,
    'Iron ejects electrons from aluminum while keeping its nucleus intact.',
  ],
  plasma: [
    'Where are electrons bound to individual atoms?',
    1,
    'Each electron binds to a proton, forming a neutral hydrogen atom.',
  ],
  acceleration: [
    'What can a deflected electron emit?',
    2,
    'As the ion bends its path, the electron radiates an X-ray.',
  ],
  sun: [
    'What speeds up protons in this eruption?',
    1,
    'Repeated crossings of the moving shock can accelerate protons.',
  ],
};

// A wrong choice is a chance to inspect evidence in that scene. Keep the
// correct slot empty so hints cannot accidentally reveal the next choice.
const hints = {
  atom: [
    'The rings group electrons by shell. Look for regions where dots cluster.',
    'This close-up shows nucleons. Look outside the nucleus for the electron distribution.',
    null,
  ],
  ion: [
    'He⁺ retains one electron. Alpha particles have none.',
    null,
    'Capture reduces positive charge. An alpha carries +2e.',
  ],
  radiation: [
    'Sunlight consists of photons. They carry energy but have zero electric charge.',
    'X-rays have energetic photons. Higher energy leaves their electric charge at zero.',
    null,
    'Gravity curves the light’s path. Those photons still carry zero charge.',
  ],
  photon: [
    'These traces show fields. Look for detector hits.',
    'One slit produces a broad peak. Look for stripes.',
    null,
  ],
  spectrum: [
    null,
    'These microwaves span about 12 cm. A lower frequency gives a longer wave.',
    'Infrared measures 10 µm here. Lower frequencies give longer waves.',
    'This green wave spans 550 nm. Look for a wavelength measured in meters.',
    'At 365 nm, this UV wavelength is even shorter than visible light.',
    'X-rays have high frequencies, so their wavelengths are very short.',
    'These photons have the most energy here. That gives them the shortest wavelength.',
  ],
  ionization: [
    'Ionization costs 24.6 eV. Only about 0.4 eV remains for motion.',
    null,
    'Helium needs 24.6 eV. At 3 eV the electron stays bound.',
  ],
  infrared: [
    null,
    'The bonds lengthen and shorten. This stretch absorbs near 4.26 µm.',
    'These fingerprints are absorption peaks. Which vibration produces the peak near 15 µm?',
  ],
  visible: [
    'Each red photon starts below the escape threshold.',
    'More red photons still fall short individually.',
    null,
  ],
  ultraviolet: [
    null,
    '15 eV exceeds the 13.6 eV ionization threshold. The electron escapes.',
    '4 eV falls short of the 10.2 eV gap.',
  ],
  'xray-gamma': [
    'An electron fills a shell vacancy, releasing an X-ray.',
    'The deflected electron radiates an X-ray. Look for an excited nucleus.',
    null,
  ],
  interactions: [
    'The atom absorbs the photon. Its energy helps free an electron.',
    null,
    'The photon’s energy creates an electron and positron. No scattered photon remains.',
  ],
  silicon: [
    'About half pass through. Reflection sends many photons back.',
    'Silicon absorbs most of these visible photons. Few reach the far side.',
    'Most of these UV photons reflect. The rest barely penetrate the surface.',
    'About nine in ten interact. Few cross unchanged.',
    null,
  ],
  protons: [
    'This hydrogen nucleus is a single proton, so its neutron count is zero.',
    null,
    'Iron has 26 protons. Subtracting 26 from 56 leaves 30 neutrons.',
  ],
  beams: [
    'Stripping electrons creates ions. Look for a curved path.',
    'Wider dot spacing means the electric field increases speed.',
    null,
  ],
  'alpha-sources': [
    'Four nucleons leave, so the daughter is neptunium-237.',
    'Thorium leaves radium-228. Add four to the target mass number.',
    null,
  ],
  stopping: [
    'One collision transfers energy. Look for a peak along the track.',
    'These protons stop sooner. The dashed curve peaks deeper.',
    null,
  ],
  water: [
    'The proton has the smallest charge and weakest pull.',
    'An alpha carries +2e. Higher charge increases energy loss.',
    null,
  ],
  fragments: [
    'Two nucleons escape, leaving 54 in the fragment.',
    null,
    'Compare shows three different beams.',
  ],
  plasma: [
    'Free electrons move between the protons in plasma.',
    null,
    'These free electrons drift against the applied field.',
  ],
  acceleration: [
    'Reconnection rearranges magnetic fields. Look for a photon leaving the bending electron.',
    'Jets carry plasma away. Look for the light radiated by one electron.',
    null,
  ],
  sun: [
    'This flare releases light. Look for a moving front.',
    null,
    'These protons arrived fast. Trace them toward the Sun.',
  ],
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
