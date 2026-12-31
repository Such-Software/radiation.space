/**
 * The What is real card: every liberty the game takes, and every game setting with its reason,
 * rendered from settings.js so the list cannot fall behind the code.
 */
import { SETTINGS } from '../settings.js';
import { term } from '../../../shared/terms/term.js';

/** The liberties, in the order the wiki page explains them. */
export const LIBERTIES = [
  'Time runs at several speeds. The storm clock on screen always shows the true storm time.',
  'Inside the ship you move by pushing off rails. The small mid-air nudge is ours.',
  'Water panels are moved into the shelter when an alert sounds. NASA’s standard recommends reconfigurable shielding already in the vehicle for missions beyond low Earth orbit, because the timeline of a solar particle event allows for it (NASA-STD-3001 Vol. 1 Rev. C, Table 4.8-4). The panel count and depth are ours.',
  'The model knows only aluminum, so water counts as the same mass of aluminum. Water shields better per gram; this undersells it. The shelter guideline check adds the hull’s aluminum to the water gram for gram, which flatters the hull.',
  'The shelter is a ring of eight equal sectors. A real shelter is three-dimensional; the dose method is the same sector method the 3D explorer uses for the ISS interior.',
  'Your ship sees each storm as GOES saw it at Earth: same timing, same intensity. A ship far from Earth in longitude can see much more or much less (Lario et al. 2006).',
  'Beyond 1 AU the model holds a storm at its 1 AU strength, its own conservative rule.',
  'Within a storm the dose follows the >10 MeV time profile; the spectrum does not change shape.',
  'Storms not in the Top 30 list sound an alert but add no dose: their fluence is not in our sources.',
  'Launch now: the future’s storms are unknown, so they are drawn by the launch date from the cycle-23 Top 30, at the rate of the cycle-23 window whose solar modulation is nearest today’s, and φ is held at its newest monthly value.',
  'Dose equivalent at 5 g/cm² body depth stands in for effective dose, as on the 3D explorer’s dose ladder. The model is good to a factor of 2 to 3.',
  'The two course corrections are real kinds of events, flown in a simplified form: the turn, the steadiness and the fuel gauge are ours, and no radiation is at stake.',
  'Arrival is by aerocapture, flown in a simplified, compressed form with no units.',
];

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const TERMS = { MeV: 'mev', pfu: 'pfu', 'g/cm²': 'gcm2', ISS: 'iss', AU: 'au', S2: 'sscale', φ: 'phi' };
/** Escaped text with its units and abbreviations explaining themselves. */
const plain = (s) =>
  esc(s).replace(/(?<![\p{L}\p{N}/])(MeV|pfu|g\/cm²|ISS|AU|S2|φ)(?![\p{L}\p{N}])/gu, (w) =>
    term(TERMS[w], w),
  );

export function realHtml(root = '') {
  const rows = Object.entries(SETTINGS)
    .map(
      ([, s]) =>
        `<tr><th>${esc(s.label)}</th><td>${plain(s.shown)}</td><td class="why">${plain(s.reason)}</td></tr>`,
    )
    .join('');
  const wiki =
    root != null ? `<p><a href="${root}wiki/mission.html">The whole story, with sources</a></p>` : '';
  return (
    '<p>Every dose is the radiation.space model’s, computed ahead of time; every date, flare and fluence is from a cited list. These are the liberties the game takes.</p>' +
    `<ol class="liberties">${LIBERTIES.map((l) => `<li>${plain(l)}</li>`).join('')}</ol>` +
    '<p><b>What the game never implies.</b> You cannot dodge or outrun solar particles: they arrive along the magnetic field and fill the space around the ship. More wall is not always better against cosmic rays: past about 30 ' +
    term('gcm2', 'g/cm²') +
    ' the model’s crew dose rises again. The shelter is for storms: the cosmic-ray counter keeps ticking inside it.</p>' +
    '<h3>Game settings</h3>' +
    `<div class="tablewrap"><table class="settings">${rows}</table></div>` +
    wiki
  );
}
