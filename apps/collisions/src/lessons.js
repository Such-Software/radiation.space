import { started } from './tracks.js';

// Each cue points to an actual vertex or track in the selected history.
// Track IDs for the guided branches belong to the two original event seeds.
export function lessons(event, tally, crossings) {
  const air = event.id === 'atmosphere',
    primary = event.tracks[0];
  const tracks = new Map(event.tracks.map((t) => [t.id, t]));
  const gamma = primary.species === 'gamma';
  const hit = event.impactNs;
  const vertex = [hit, ...event.impact];

  const name = { alpha: 'helium nucleus', Fe56: 'iron nucleus', proton: 'proton' }[primary.species];
  const incident = gamma ? 'photon' : name;
  const article = primary.species === 'Fe56' ? 'An ' : 'A ';
  const muons = air
    ? event.tracks
        .filter((t) => t.species.startsWith('mu') && t.points.at(-1)[2] === 0)
        .sort((a, b) => a.points.at(-1)[0] - b.points.at(-1)[0])
    : [];
  const lastMuon = muons.at(-1)?.points.at(-1);
  const start = {
    title: gamma ? 'Gamma ray' : air ? 'Into the atmosphere' : 'Toward the wall',
    text: gamma
      ? 'A gamma ray is a high-energy photon.'
      : air
        ? article + name + ' enters the simulation at 40 km altitude.'
        : tally
          ? 'This iron nucleus travels at 87.6% of light speed.'
          : article + name + ' approaches 2 cm of aluminum.',
    detail: gamma
      ? 'The photon carries no electric charge. Where its track ends, look for two new tracks. One belongs to an electron, the other to a positron.'
      : air
        ? 'The menu gives the kinetic energy of the whole incident particle. At the first collision, look for particles scattered back toward space.'
        : 'We simulated a 2 cm aluminum sheet with air below it. The cabin equipment illustrates the scale. It has no effect on the particle tracks.',
    follow: primary,
    track: primary,
    color: '#a5e1ff',
  };
  const pair = (electron, positron) => ({
    title: 'Pair production',
    text: 'A gamma ray converts into an electron and a positron near a nucleus.',
    detail:
      'The threshold is about 1.022 MeV. Each particle has 0.511 MeV of rest energy (E = mc²). The remaining energy goes into motion, including nuclear recoil.',
    energies: [tracks.get(positron.parent), electron, positron].map(
      (t) => t.energyMeV.toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' MeV',
    ),
    color: '#ffd27a',
    point: positron.points[0],
    track: positron,
    other: electron,
  });
  const iron = primary.species === 'Fe56';
  const products = event.tracks.filter(
    (t) => t.parent === 1 && t.process === event.impactProcess && t.points[0][0] === hit,
  );
  const pion = products.find((t) => t.species === 'pi0') ?? products.find((t) => t.species.startsWith('pi'));
  const collision = gamma
    ? pair(tracks.get(2), tracks.get(3))
    : {
        title: iron ? 'Fragmentation' : 'Pion production',
        text: iron
          ? air
            ? 'Iron-56 fragments in air. One fragment is titanium-47.'
            : 'Iron-56 strikes aluminum-27. One fragment is magnesium-25.'
          : tally
            ? 'A proton breaks up nitrogen-14. The reaction yields 20 particles, including 12 pions.'
            : 'The ' +
              name +
              ' strikes ' +
              (air ? 'a nucleus in the air' : 'an aluminum nucleus') +
              '. The reaction produces ' +
              (pion.species === 'pi0' ? 'neutral pions.' : 'a positive pion.'),
        detail: iron
          ? 'The collision breaks nuclei into smaller pieces. Follow the ' +
            (air
              ? 'titanium-47 fragment through the air.'
              : 'purple magnesium-25 track from the metal into the cabin.')
          : tally
            ? 'At 25.6 km, the proton breaks up a nitrogen nucleus. This collision is inelastic. Some kinetic energy creates short-lived particles called pions. Six are neutral. Follow one as it decays into two photons.'
            : 'In an inelastic collision, some kinetic energy can supply the rest mass of new particles. ' +
              (pion.species === 'pi0'
                ? 'A neutral pion usually decays into two photons.'
                : 'A positive pion usually decays into a positive muon and a neutrino.'),
        track: iron
          ? products.find((t) => t.species === (air ? 'Ti47' : 'Mg25'))
          : tally
            ? tracks.get(17)
            : pion,
        color: '#ffd27a',
        point: vertex,
      };
  // Anchor braking radiation to a recorded emission, downstream of pair production.
  const photon =
    air &&
    gamma &&
    event.tracks
      .filter((t) => t.process === 'eBrem' && t.parent === collision.track.id)
      .sort((a, b) => b.energyMeV - a.energyMeV)[0];
  const shower = {
    title: photon ? 'Bremsstrahlung' : 'Air shower',
    text: photon
      ? 'The positron emits a ' +
        (photon.energyMeV / 1000).toFixed(1) +
        ' GeV photon as a nucleus deflects it.'
      : 'The shower grows as particles collide with air nuclei or decay.',
    detail: gamma
      ? 'Bremsstrahlung means “braking radiation.” As the nucleus’s electric field bends the positron’s path, the positron loses kinetic energy by emitting light. This photon has enough energy to produce another pair.'
      : 'Each branch starts where a particle interacts or decays. We hide many low-energy tracks so you can follow a single branch. The creation tally, when shown, includes those hidden particles.',
    color: '#84f1ce',
    point: photon ? photon.points[0] : vertex,
    track: photon || collision.track,
  };
  const ground = lastMuon && {
    title: 'Muons at sea level',
    text:
      muons.length === 2
        ? 'Two positive muons reach sea level 3.62 km apart.'
        : 'Three negative muons reach sea level in this shower.',
    detail:
      'A muon is a heavier relative of the electron. These muons were moving so close to light speed that time dilation helped them survive the trip before decaying.',
    color: '#59edbb',
    point: lastMuon,
    track: muons.at(-1),
  };
  const cabin = {
    title: 'Inside the cabin',
    point: vertex,
    color: '#84f1ce',
    track: collision.track,
    detail:
      'We count each displayed track once, when it first crosses the underside of the aluminum sheet. The timeline counts tracks on both sides of the wall. Absorbed dose depends on the energy deposited per unit mass.',
  };
  const fragments = tally &&
    !air && {
      ...collision,
      title: 'Nuclear fragments',
      text: 'Follow the magnesium fragment, helium nucleus, proton and neutron.',
    };
  let decay, conversion, annihilation;
  if (air && tally) {
    decay = {
      title: 'Pion decay',
      text: 'A neutral pion decays into two gamma rays.',
      point: tracks.get(5449).points[0],
      symbol: 'π⁰  →  γ  +  γ',
      detail:
        'The neutral pion decays almost immediately. Both photons originate at its decay point. Follow the photon that converts into an electron and a positron.',
      track: tracks.get(5449),
      color: '#f29bc8',
    };
    conversion = pair(tracks.get(5900), tracks.get(5901));
    annihilation = {
      title: 'Annihilation',
      text: 'The positron annihilates with an electron, producing two photons.',
      point: tracks.get(5917).points[0],
      symbol: 'e⁺  +  e⁻  →  γ  +  γ',
      detail:
        'The photons carry the pair’s rest energy and kinetic energy. If both particles were at rest, each photon would carry 0.511 MeV. Here the moving positron contributes enough energy for photons of 305 and 294 MeV.',
      track: tracks.get(5917),
      other: tracks.get(5918),
      color: '#c8fff0',
    };
  }
  const change = hit + event.durationNs * (gamma ? 0.32 : 0.195);
  return (ns, trace) => {
    if (ns < hit) return start;
    if (trace && decay)
      return ns < conversion.point[0] ? decay : ns < annihilation.point[0] ? conversion : annihilation;
    if (trace && fragments) return fragments;
    if (ns < change || (photon && ns < photon.points[0][0])) return collision;
    if (air) return lastMuon && ns >= lastMuon[0] ? ground : shower;
    const count = started(crossings, ns);
    cabin.text =
      'One ' +
      incident +
      ' struck the wall. ' +
      count +
      (count === 1 ? ' track entered the cabin.' : ' tracks entered the cabin.');
    return cabin;
  };
}
