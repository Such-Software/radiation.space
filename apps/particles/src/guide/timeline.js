// All transitions depend only on the playhead, including on a backward seek.
export const atomDuration = 24000;
export const sampleCount = 6000;

function ease(t, start, end) {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

const stages = [
  [0.09, 'From the nucleus out to the electron cloud.', 'One sphere per nucleon.'],
  [0.2, 'Each sphere represents one nucleon.', 'One sphere per nucleon.'],
  [0.36, 'Shading reveals the nuclear density.', 'Nuclear density'],
  [0.46, 'The nucleus is shown enlarged.', 'Nucleus enlarged'],
  [0.59, 'Each marker represents one electron.', 'One marker per electron.'],
  [0.69, 'Rings group electrons by shell.', 'One ring per shell.'],
  [0.84, 'Samples show possible positions.', 'Possible electron positions'],
  [Infinity, 'Denser regions mean higher electron probability.', 'Density shows probability.'],
];

// The step tab that names what the tour shows at t: nucleus, then shells, then cloud.
export const tourStep = (t) => (t < 0.46 ? 1 : t < 0.69 ? 0 : 2);

export function atomStage(t, atom) {
  let [, caption, shortCaption] = stages.find(([end]) => t < end);
  if (atom?.a === 1 && t >= 0.09 && t < 0.2) {
    caption = 'One proton forms the nucleus.';
    shortCaption = 'One proton';
  } else if (atom?.z === 1 && t >= 0.46 && t < 0.59) {
    caption = 'The blue marker represents one electron.';
    shortCaption = 'One electron';
  }
  const samples = ease(t, 0.69, 0.96);
  return {
    caption,
    shortCaption,
    turn: ease(t, 0, 0.12),
    merge: ease(t, 0.12, 0.32),
    pullback: ease(t, 0.36, 0.55),
    reveal: ease(t, 0.46, 0.59),
    dissolve: ease(t, 0.69, 0.84),
    count: Math.round(sampleCount * samples ** 1.5),
  };
}
