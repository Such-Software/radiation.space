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
      ? 'Follow one photon, a packet of high-energy light.'
      : air
        ? article + name + ' starts 40 km above Earth.'
        : tally
          ? 'This iron nucleus travels at 87.6% of light speed.'
          : article + name + ' approaches 2 cm of aluminum.',
    detail: gamma
      ? 'A photon has no electric charge. Watch for the exact spot where its trail ends and two charged particles set off.'
      : air
        ? 'The beam menu gives the energy of the whole incoming particle. Watch the first collision. Can you spot a track heading back up?'
        : 'The center panel represents 2 cm of aluminum. The cabin gives a sense of scale. Only the sheet and surrounding material affect the simulation.',
    follow: primary,
    track: primary,
    color: '#a5e1ff',
  };
  const pair = (electron, positron) => ({
    title: 'Pair production',
    text: 'A gamma ray converts into an electron and its antimatter partner, a positron.',
    detail:
      'Threshold near a nucleus ≈ 1.022 MeV. Rest energy (E = mc²) accounts for 0.511 MeV per particle. Excess energy becomes motion, including nuclear recoil.',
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
            ? 'Iron-56 fragments in air. One track belongs to titanium-47.'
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
      : 'Collisions and decays multiply the particles. Each fork marks a new generation.',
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
        : 'Three muons reach the ground in this shower.',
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
      'The cabin counter records each track the first time it crosses the underside of the sheet. Other particles stop in the metal or fly back into space. To estimate dose, we also need to know how much energy reaches a person and stays there.',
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
      text: 'A neutral pion decays into two gamma rays. Follow the fork.',
      point: tracks.get(5449).points[0],
      symbol: 'π⁰  →  γ  +  γ',
      detail:
        'The pion lasts for such a short time that its own track is almost invisible. The two photons start at its endpoint. One will disappear at the next split.',
      track: tracks.get(5449),
      color: '#f29bc8',
    };
    conversion = pair(tracks.get(5900), tracks.get(5901));
    annihilation = {
      title: 'Annihilation',
      text: 'The positron meets an electron and annihilates. Two photons fly out.',
      point: tracks.get(5917).points[0],
      symbol: 'e⁺  +  e⁻  →  γ  +  γ',
      detail:
        'The pair’s rest energy and kinetic energy leave as light. At rest, each photon would carry 0.511 MeV. Here the positron was moving. The photons carry 305 and 294 MeV.',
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
      count +
      (count === 1 ? ' track enters the cabin.' : ' tracks enter the cabin.') +
      (gamma ? ' Only one photon went in.' : ' One particle went in.');
    return cabin;
  };
}
