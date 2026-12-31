// The teaching script that sits on top of the scenes. Each lesson opens with
// a question (ask). The scene and its captions answer it, the quiz checks the
// answer, and a solved lesson shows where the idea matters in space (space).
// Lesson files keep the plain statement of the idea in `body`. Each `space` line
// has its own source in `refs`, listed with the lesson's sources. `units` are the glossary entries
// for what the canvas writes in symbols, where nothing can be tapped. Details opens with them.
export const course = {
  atom: {
    ask: 'Where is an atom’s mass?',
    space: 'Space radiation is these pieces.',
    refs: [
      [
        'NASA · Space radiation',
        'https://www.nasa.gov/missions/analog-field-testing/why-space-radiation-matters/',
      ],
    ],
  },
  ion: {
    ask: 'What is an ion?',
    space: 'The solar wind is ions like these.',
    units: ['gamma', 'eminus', 'ev', 'nm'],
    refs: [['NASA JSC · Solar wind', 'https://srag.jsc.nasa.gov/spaceradiation/what/what.cfm']],
  },
  radiation: {
    ask: 'What actually travels from the Sun to Earth?',
    space: 'Light crosses in eight minutes. Charged particles take a bent, slower route.',
    units: ['au', 'nm', 'ev', 'kev'],
    refs: [
      [
        'NOAA NWS · Space weather drivers',
        'https://training.weather.gov/nwstc/spacewx/wmo/lesson2/drivers.html',
      ],
      ['NASA · Solar energetic particles', 'https://science.nasa.gov/svs/solar-energetic-particles/'],
    ],
  },
  photon: {
    ask: 'Is light a wave or a stream of particles?',
    space: 'The Chandra X-ray telescope records photons one at a time.',
    units: ['nm', 'hz', 'ev', 'um', 'lambda', 'nu', 'c'],
    refs: [['Chandra X-ray Center · ACIS detector', 'https://cxc.harvard.edu/cal/Acis/index.html']],
  },
  spectrum: {
    ask: 'What separates a radio wave from a gamma ray?',
    space: 'A large solar flare can brighten across this whole range.',
    units: ['ev', 'hz', 'nm', 'fm'],
    refs: [['NASA · Solar flares', 'https://science.nasa.gov/sun/solar-storms-and-flares/']],
  },
  infrared: {
    ask: 'How can light make a molecule vibrate?',
    space: 'These fingerprints reveal the gases in a distant planet’s air.',
    units: ['um'],
    refs: [
      [
        'NASA · Webb CO₂ on WASP-39 b',
        'https://science.nasa.gov/missions/webb/nasas-webb-detects-carbon-dioxide-in-exoplanet-atmosphere/',
      ],
    ],
  },
  visible: {
    ask: 'Why can dim blue light free electrons when bright red cannot?',
    space: 'Sunlight knocks electrons off spacecraft this way and charges their surfaces.',
    units: ['nm', 'hz', 'ev'],
    refs: [
      [
        'NASA · Spacecraft charging handbook',
        'https://standards.nasa.gov/sites/default/files/standards/NASA/B/0/2022-06-07-NASA-HDBK-4002B-Approved.pdf',
      ],
    ],
  },
  ultraviolet: {
    ask: 'Why does hydrogen take some UV photons and ignore others?',
    space: 'Extreme UV from the Sun ionizes the upper atmosphere and makes the ionosphere.',
    units: ['ev', 'nm'],
    refs: [['NOAA · Ionosphere', 'https://www.spaceweather.gov/phenomena/ionosphere']],
  },
  ionization: {
    ask: 'How much energy does it take to pull an electron free?',
    space: 'Radiation that clears this bar is called ionizing. That is the kind we track.',
    units: ['ev', 'hz', 'nm', 'lambda', 'nu', 'c'],
    refs: [['EPA · Radiation basics', 'https://www.epa.gov/radiation/radiation-basics']],
  },
  'xray-gamma': {
    ask: 'If the energies can match, what separates an X-ray from a gamma ray?',
    space: 'GOES satellites grade solar flares by their X-ray brightness.',
    units: ['kev'],
    refs: [['NOAA · Solar flares', 'https://www.spaceweather.gov/phenomena/solar-flares-radio-blackouts']],
  },
  interactions: {
    ask: 'What can a high-energy photon do when it meets an atom?',
    space: 'The Fermi telescope finds gamma rays by the pairs they create.',
    units: ['kev', 'mev', 'c'],
    refs: [['NASA · Fermi LAT', 'https://fermi.gsfc.nasa.gov/science/instruments/lat.html']],
  },
  silicon: {
    ask: 'Which light crosses a silicon wafer? Green shows what gets through.',
    space: 'Camera chips on space telescopes are silicon. This sets what they catch.',
    units: ['um', 'ev', 'kev', 'mev', ['abslen', '1/e']],
    refs: [['Chandra X-ray Center · ACIS CCDs', 'https://cxc.harvard.edu/proposer/POG/html/chap6.html']],
  },
  protons: {
    ask: 'What makes a nucleus push other charges away?',
    space: 'About nine in ten cosmic-ray nuclei are protons.',
    refs: [['NASA · Cosmic rays', 'https://imagine.gsfc.nasa.gov/science/toolbox/cosmic_rays1.html']],
  },
  beams: {
    ask: 'How do we give a particle energy and aim it?',
    space: 'Earth’s magnetic field steers incoming particles the same way.',
    units: ['ev', 'mev', 'mv'],
    refs: [['NOAA · Galactic cosmic rays', 'https://www.spaceweather.gov/phenomena/galactic-cosmic-rays']],
  },
  'alpha-sources': {
    ask: 'Where do alpha particles come from?',
    space: 'Alpha decay of plutonium-238 keeps deep-space probes powered.',
    units: ['mev', 'kev'],
    refs: [
      [
        'NASA · Plutonium-238',
        'https://science.nasa.gov/planetary-science/programs/radioisotope-power-systems/about-plutonium-238/',
      ],
    ],
  },
  stopping: {
    ask: 'Where does a proton lose the most energy?',
    space: 'Shielding absorbs particles before they reach the crew.',
    units: ['ev', 'kev', 'mev'],
    refs: [
      [
        'NASA · Radiation shielding',
        'https://www.nasa.gov/science-research/heliophysics/real-martians-how-to-protect-astronauts-from-space-radiation-on-mars/',
      ],
    ],
  },
  water: {
    ask: 'Why does iron lose far more energy than a proton?',
    space: 'Rare heavy cosmic rays deliver an outsized share of the dose in deep space.',
    units: ['um', 'kev', ['mevn', 'MeV/u']],
    refs: [['Frontiers in Oncology · Heavy-ion dose', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4810318/']],
  },
  fragments: {
    ask: 'What happens when a fast nucleus hits another nucleus?',
    space: 'In shielding, a heavy ion can break up into lighter ions.',
    refs: [
      ['Frontiers in Oncology · Nuclear fragmentation', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4810318/'],
    ],
  },
  plasma: {
    ask: 'What is the Sun made of, if not solid, liquid or gas?',
    space: 'The Sun and the solar wind are plasma.',
    refs: [
      ['NASA · Sun facts', 'https://science.nasa.gov/sun/facts/'],
      ['NOAA · Solar wind', 'https://www.spaceweather.gov/phenomena/solar-wind'],
    ],
  },
  acceleration: {
    ask: 'How does a magnetic field turn into fast particles and X-rays?',
    space: 'Reconnection releases the energy of a solar flare.',
    units: ['kev'],
    refs: [['NOAA · Magnetic reconnection', 'https://www.spaceweather.gov/phenomena/coronal-mass-ejections']],
  },
  sun: {
    ask: 'After an eruption, what reaches Earth first?',
    space: 'Flare light takes 8 minutes, protons up to hours, the plasma 1 to 4 days.',
    units: ['cme'],
    refs: [
      [
        'NOAA NWS · Space weather drivers',
        'https://training.weather.gov/nwstc/spacewx/wmo/lesson2/drivers.html',
      ],
    ],
  },
};

// One short promise for each chapter, in chapter order.
export const promises = [
  'Atoms and ions',
  'Radio to gamma rays',
  'Fast nuclei in matter',
  'How the Sun erupts',
];

// What a learner has done, kept on this device only. Storage can be missing or
// refuse (private windows, file pages), and then progress lasts for the visit.
const KEY = 'rs-primer-1';
export function progress(storage = globalThis.localStorage, known = Object.keys(course)) {
  let data = {};
  try {
    data = JSON.parse(storage?.getItem(KEY)) ?? {};
  } catch {
    data = {};
  }
  const valid = (id) => known.includes(id);
  const solved = new Set((Array.isArray(data.solved) ? data.solved : []).filter(valid));
  const seen = new Map();
  for (const [id, list] of Object.entries(data.seen && typeof data.seen === 'object' ? data.seen : {}))
    if (valid(id) && Array.isArray(list)) seen.set(id, new Set(list.filter(Number.isInteger)));
  let last = valid(data.last) ? data.last : null;
  function write() {
    try {
      storage?.setItem(
        KEY,
        JSON.stringify({
          solved: [...solved],
          seen: Object.fromEntries([...seen].map(([id, set]) => [id, [...set]])),
          last,
        }),
      );
    } catch {
      // Progress then lasts only for this visit.
    }
  }
  return {
    solved,
    seen: (id) => seen.get(id) ?? new Set(),
    last: () => last,
    started: () => !!last,
    solve(id) {
      if (solved.has(id)) return false;
      solved.add(id);
      write();
      return true;
    },
    see(id, variants) {
      const set = seen.get(id) ?? new Set();
      const before = set.size;
      for (const v of [].concat(variants)) set.add(v);
      seen.set(id, set);
      if (set.size !== before) write();
      return set.size !== before;
    },
    visit(id) {
      if (last === id) return;
      last = id;
      write();
    },
  };
}

// The lesson Continue opens: the one last visited, or when its quiz is solved the next unsolved
// one after it, then any unsolved one before it. With every quiz solved it stays where it was.
export function resumeAt(ids, last, solved) {
  const at = Math.max(0, ids.indexOf(last));
  if (!solved.has(ids[at])) return at;
  const open = (id) => !solved.has(id);
  const after = ids.findIndex((id, i) => i > at && open(id));
  if (after >= 0) return after;
  const before = ids.findIndex(open);
  return before >= 0 ? before : at;
}

// Where the learner stands in one lesson: steps left to look at, a quiz to
// answer, or done. `next` is the first step not yet seen.
export function stageOf(lesson, seen, solved) {
  const next = lesson.variants.findIndex((_, i) => !seen.has(i));
  if (solved) return { stage: 'done', next: -1 };
  return next < 0 ? { stage: 'check', next } : { stage: 'explore', next };
}
