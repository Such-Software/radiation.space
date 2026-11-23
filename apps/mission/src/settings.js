/**
 * Every game setting of Fly to Mars, with the reason it has its value.
 *
 * A game setting is a number the game chose, not one the model computed or a source gave: time
 * compression, habitat size, how many water panels a ship carries, the score's weights. Each one
 * is listed on the What is real card (rendered from this table) and shown with a "game" tag
 * wherever a player sees it. Physics never lives here: doses, fluences, dates and limits come from
 * data/mission.json, which the model and the cited sources fill.
 *
 * Shelter depths (hull, structure, panels) come from data/mission.json's own `depths` setting,
 * because the generator computed doses at exactly those depths.
 */
export const SETTINGS = {
  playSecPerDay: {
    value: 0.35,
    label: 'Cruise clock',
    shown: '0.35 s of play per mission day',
    reason: 'A cruise of about 300 days plays in under two minutes.',
  },
  stormClock: {
    value: {
      flareMaxSec: 8,
      flareMinPerSec: 5,
      riseMaxSec: 15,
      riseMinHPerSec: 1,
      ffSec: 4,
      decaySec: 14,
      longBeatSec: 20,
      longBeatRampSec: 8,
    },
    label: 'Storm clock',
    shown:
      'flare to first protons in at most 8 s, the rise in at most 15 s, the rest in about 4 s; after 20 s a beat speeds up',
    reason:
      'Storms last days; a beat lasts seconds, and storms that overlap should not hold the cruise for a minute. The storm clock on screen always shows the true storm time.',
  },
  shortStorm: {
    value: { flareMaxSec: 3, riseMaxSec: 5 },
    label: 'Smaller storms',
    shown: 'S2 storms play in about 5 s',
    reason: 'An S2 storm adds little dose behind a shelter; it should not stop the cruise for long.',
  },
  autoFastForward: {
    value: 3,
    label: 'Fast-forward in the shelter',
    shown: 'after 3 s inside, or once the rack is empty',
    reason: 'Waiting out a storm in real time would take days.',
  },
  habitatArea: {
    value: 120,
    label: 'Habitat wall area',
    shown: '120 m²',
    reason:
      'Turns a wall thickness into a mass: 1 g/cm² over 1 m² is 10 kg. A habitat of roughly this size makes 60 g/cm² cost tens of tonnes.',
  },
  panels: {
    value: { eco: 9, std: 7, fast: 6 },
    label: 'Water panels carried',
    shown: '9 on Economy, 7 on Standard, 6 on Fast',
    reason:
      'Water is carried to drink; a longer trip carries more. Nine is enough to bring every sector of a 3 g/cm² ship to 20 g/cm².',
  },
  structure: {
    value: [0, 10, 20, 0, 0, 10, 20, 10],
    label: 'Ship structure behind the shelter',
    shown: '0, 10 or 20 g/cm² by sector',
    reason:
      'The shelter sits against tanks and equipment on some sides and the bare hull on others, so some walls start thin.',
  },
  crew: {
    value: 4,
    label: 'Crew',
    shown: 'four: you and three others',
    reason: 'A small crew the habitat can draw clearly. The crew dose is the highest of the four.',
  },
  tasks: {
    value: { holdSec: 1.5, near: 10, far: 30 },
    label: 'Science tasks',
    shown: 'stay 1.5 s at a station; far stations are worth more',
    reason: 'Gives the cruise something to do and puts the best work far from the shelter.',
  },
  motion: {
    value: { push: 430, nudge: 170, maxSpeed: 560, grabDamp: 9, carryMass: 1.35 },
    label: 'Moving in zero g',
    shown: 'push off walls; a small mid-air nudge',
    reason:
      'You move by pushing off rails, which is real. The mid-air nudge is ours, so nobody gets stuck floating.',
  },
  assist: {
    value: { stopPfu: 300 },
    label: 'Assist in a storm',
    shown:
      'in a big storm, fetches water panels until the shelter meets NASA’s guideline, then more only while the >10 MeV flux is under 300 pfu',
    reason:
      'Assist always aims for the guideline the shelter star is built on. Past it, played through the cycle-23 windows, extra trips late in a big storm cost the commander more than the panels saved the crew.',
  },
  tcm: {
    value: {
      tolDeg: 7,
      rcsAccel: 2.4,
      maxRate: 2.2,
      burnSec: 3,
      settleSec: 0.45,
      windowSec: 16,
      disturb: 0.9,
      fuelStart: 100,
      rcsFuelPerSec: 2.2,
      burnFuel: 9,
    },
    label: 'Course corrections',
    shown: 'two burns; turn to the burn attitude and hold it',
    reason:
      'Real cruises fly a handful of short trajectory-correction burns. Their sizes, the steering and the fuel gauge are ours, with no units.',
  },
  aero: {
    value: { corridorWide: 15, corridorNarrow: 9, runSec: 34 },
    label: 'Aerocapture',
    shown: 'a corridor that narrows with arrival speed',
    reason:
      'Steering lift up and down is how a lifting entry is flown; the corridor, heating bar and timing are simplified and carry no units.',
  },
  launchNow: {
    value: { maxStorms: 4, minGapDays: 12 },
    label: 'Storms on a future cruise',
    shown: 'drawn from the cycle-23 Top 30, at most four',
    reason:
      "The future's storms are unknown. They are drawn by the launch date at the storm rate of the cycle-23 window whose solar modulation is nearest today's.",
  },
  score: {
    value: { base: 1000, wall: 5, dv: 50, dvFree: 3.5, fuel: 2, star: 100 },
    label: 'Mission score',
    shown: '1000 × (1 − dose / 600) − 5 × wall − 50 × (Δv − 3.5) + science + 2 × fuel + 100 per star',
    reason: 'For bragging only. Wall mass and launch Δv are what make 60 g/cm² and Fast not free.',
  },
};

/** The value of a setting by key. */
export const setting = (key) => {
  if (!(key in SETTINGS)) throw new Error(`unknown game setting "${key}"`);
  return SETTINGS[key].value;
};
