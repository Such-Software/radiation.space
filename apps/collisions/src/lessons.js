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
    text: 'A gamma ray creates an electron and its antimatter twin, a positron.',
    detail:
      'Near a nucleus, the gamma ray disappears. Its energy supplies the mass and motion of two particles. The nucleus recoils. The electron and positron have equal mass and opposite charges.',
    symbol: 'γ  →  e⁻  +  e⁺',
    color: '#ffd27a',
    point: positron.points[0],
    track: positron,
    other: electron,
  });
  const collision = gamma
    ? pair(tracks.get(2), tracks.get(3))
    : {
        title: !air && tally ? 'Fragmentation' : 'Nuclear collision',
        text: !tally
          ? 'The ' +
            name +
            ' hits ' +
            (air ? 'a nucleus in the air' : 'an aluminum nucleus') +
            '. New particles burst out.'
          : air
            ? 'The proton strikes nitrogen-14, creating 20 particles.'
            : 'Iron hits aluminum-27 and breaks into smaller nuclei.',
        detail: tally
          ? air
            ? 'At 25.6 km altitude, the proton strikes the nucleus of a nitrogen atom. Among the 20 new particles are six neutral pions. Follow one to see what it turns into.'
            : 'The iron nucleus breaks apart inside the metal. One piece is magnesium-25. Follow its purple line from the collision into the cabin.'
          : 'The incoming particle transfers energy to the nucleus. Some energy goes into motion and some into creating particles. Each trail begins where a particle was born.',
        track: tally
          ? tracks.get(air ? 17 : 340)
          : event.tracks.find((t) => t.parent === 1 && t.process === event.impactProcess),
        color: '#ffd27a',
        point: vertex,
      };
  const shower = {
    title: gamma ? 'Particle shower' : 'Air shower',
    text: gamma
      ? 'The electron and positron can emit photons that make new pairs.'
      : 'Each new collision can send more particles flying. Watch the branches multiply.',
    detail: gamma
      ? 'A passing nucleus can deflect an electron or positron, causing it to radiate a photon. This is called bremsstrahlung. Another photon can start the cycle again by producing a pair.'
      : 'Each branch starts where a particle interacts or decays. We hide many low-energy tracks so you can follow a single branch. The creation tally, when shown, includes those hidden particles.',
    color: '#84f1ce',
    point: vertex,
    track: gamma ? tracks.get(2) : collision.track,
  };
  const ground = lastMuon && {
    title: 'Muons at sea level',
    text:
      muons.length === 2
        ? 'Two muons reach Earth, 3.62 km apart.'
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
      text: 'A neutral pion splits into two photons. Follow the fork.',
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
        'The electron and positron disappear together. Two photons carry away their energy and momentum. The pair was moving, so the photons leave at an angle.',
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
    if (ns < change) return collision;
    if (air) return lastMuon && ns >= lastMuon[0] ? ground : shower;
    const count = started(crossings, ns);
    cabin.text =
      count +
      (count === 1 ? ' track enters the cabin.' : ' tracks enter the cabin.') +
      (gamma ? ' Only one photon went in.' : ' One particle went in.');
    return cabin;
  };
}
