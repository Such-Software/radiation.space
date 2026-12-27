// The teaching script that sits on top of the scenes. Each lesson opens with
// a question (ask). The scene and its captions answer it, the quiz checks the
// answer, and a solved lesson shows where the idea matters in space (space).
// Lesson files keep the plain statement of the idea in `body`.
export const course = {
  atom: {
    ask: 'Where is an atom’s mass?',
    space: 'Space radiation is these pieces.',
  },
  ion: {
    ask: 'What is an ion?',
    space: 'The solar wind is ions like these.',
  },
  radiation: {
    ask: 'What actually travels from the Sun to Earth?',
    space: 'Light crosses in eight minutes. Charged particles take a bent, slower route.',
  },
  photon: {
    ask: 'Is light a wave or a stream of particles?',
    space: 'X-ray telescopes count photons one hit at a time.',
  },
  spectrum: {
    ask: 'What separates a radio wave from a gamma ray?',
    space: 'A large solar flare can brighten across this whole range.',
  },
  infrared: {
    ask: 'How can light make a molecule vibrate?',
    space: 'These fingerprints reveal the gases in a distant planet’s air.',
  },
  visible: {
    ask: 'Why can dim blue light free electrons when bright red cannot?',
    space: 'Sunlight knocks electrons off spacecraft this way and charges their surfaces.',
  },
  ultraviolet: {
    ask: 'Why does hydrogen take some UV photons and ignore others?',
    space: 'Extreme UV from the Sun ionizes the upper atmosphere and makes the ionosphere.',
  },
  ionization: {
    ask: 'How much energy does it take to pull an electron free?',
    space: 'Radiation that clears this bar is called ionizing. That is the kind we track.',
  },
  'xray-gamma': {
    ask: 'If the energies can match, what separates an X-ray from a gamma ray?',
    space: 'GOES satellites grade solar flares by their X-ray brightness.',
  },
  interactions: {
    ask: 'What can a high-energy photon do when it meets an atom?',
    space: 'The Fermi telescope finds gamma rays by the pairs they create.',
  },
  silicon: {
    ask: 'Which light crosses a silicon wafer? Green shows what gets through.',
    space: 'Spacecraft cameras and solar cells are silicon. This sets what they catch.',
  },
  protons: {
    ask: 'What makes a nucleus push other charges away?',
    space: 'About nine in ten cosmic-ray nuclei are protons.',
  },
  beams: {
    ask: 'How do we give a particle energy and aim it?',
    space: 'Earth’s magnetic field steers incoming particles the same way.',
  },
  'alpha-sources': {
    ask: 'Where do alpha particles come from?',
    space: 'Alpha decay of plutonium-238 keeps deep-space probes powered.',
  },
  stopping: {
    ask: 'Where does a proton lose the most energy?',
    space: 'Shielding works by stopping particles before they reach the crew.',
  },
  water: {
    ask: 'Why does iron lose far more energy than a proton?',
    space: 'Rare heavy cosmic rays deliver an outsized share of the dose in deep space.',
  },
  fragments: {
    ask: 'What happens when a fast nucleus hits another nucleus?',
    space: 'In a spacecraft wall, one heavy ion can become a spray of lighter ones.',
  },
  plasma: {
    ask: 'What is the Sun made of, if not solid, liquid or gas?',
    space: 'The Sun and the solar wind are plasma.',
  },
  acceleration: {
    ask: 'How does a magnetic field turn into fast particles and X-rays?',
    space: 'This is the engine of a solar flare.',
  },
  sun: {
    ask: 'After an eruption, what reaches Earth first?',
    space: 'That order is the warning time for astronauts and satellites.',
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

// Where the learner stands in one lesson: steps left to look at, a quiz to
// answer, or done. `next` is the first step not yet seen.
export function stageOf(lesson, seen, solved) {
  const next = lesson.variants.findIndex((_, i) => !seen.has(i));
  if (solved) return { stage: 'done', next: -1 };
  return next < 0 ? { stage: 'check', next } : { stage: 'explore', next };
}
