/**
 * The result: the headline against the career limit, band, stars and score, the dose chart, the
 * what-ifs (all lookups), the facts of the flight, the Curiosity check, and sharing.
 */
import { DATA, TRANSIT_NAMES, phiLatestText } from '../data.js';
import { planMission, estimate, wallMassT } from '../sim/plan.js';
import { band, stars, starMask, score, shareWords, fmt2 } from '../sim/score.js';
import { show } from '../show.js';
import { term } from '../../../shared/terms/term.js';
import { dateText } from '../game/hud.js';
import { palette, fit } from '../game/view.js';
import { drawDoseChart } from './chart.js';

const $ = (id) => document.getElementById(id);

/** Everything the result screen and the card need, from the game's output. */
export function buildResult(plan, out) {
  const run = out.run;
  const c = run.crewDose();
  const crew = c.mSv;
  const st = stars({
    crewMSv: crew,
    checks: run.checks,
    canReach: plan.canReach,
    cleanCapture: out.aero.clean,
  });
  const n = st.filter(Boolean).length;
  const sc = score({
    crewMSv: crew,
    wall: plan.wall,
    dv: plan.dv,
    science: out.science,
    fuel: out.fuel,
    starCount: n,
  });
  return {
    plan,
    crew,
    who: c.who,
    gcr: c.gcr,
    storm: c.storm,
    you: run.persons[0].gcr + run.persons[0].storm,
    persons: run.persons.map((p) => ({ name: p.name, mSv: p.gcr + p.storm })),
    samples: run.samples,
    episodes: run.episodes,
    checks: run.checks,
    band: band(crew),
    stars: st,
    mask: starMask(st),
    score: sc,
    science: out.science,
    tasks: out.tasks,
    tcms: out.tcms,
    fuel: out.fuel,
    aero: out.aero,
    assist: out.assist,
  };
}

const STAR_TEXT = [
  'Crew under the career limit',
  'Shelter met NASA’s guideline in every big storm',
  'Clean aerocapture',
];

function whatIfs(res) {
  const p = res.plan;
  const base = estimate(p);
  const lines = [];
  if (p.storms.length) {
    const ns = estimate(p, { shelter: false });
    lines.push(`Without the shelter: ${show(ns.total - base.total, 'mSv', 'model')} more.`);
  } else
    lines.push(
      'No big storm met this cruise: the shelter had nothing to do. Cosmic rays were the whole dose.',
    );
  const alt = p.wall === 30 ? 10 : 30;
  const a = estimate({ ...p, wall: alt }, { wall: alt });
  const d = a.total - base.total;
  const mass = wallMassT(alt) - wallMassT(p.wall);
  lines.push(
    `Behind ${alt} ${term('gcm2', 'g/cm²')}: ${show(Math.abs(d), 'mSv', 'model')} ${d < 0 ? 'less' : 'more'}, for ${show(Math.abs(mass), 't', 'setting:habitatArea')} ${mass > 0 ? 'more' : 'less'} wall.`,
  );
  if (p.era === 'cycle23' || p.mode === 'n') {
    const quiet = p.phiMean > 720;
    const other = planMission({ mode: 'w', win: quiet ? 1996 : 2003, tr: p.tr, wall: p.wall });
    const o = estimate(other);
    const og = estimate(other, { stormsToo: false }).gcr;
    const mine = estimate(p, { stormsToo: false }).gcr;
    lines.push(
      quiet
        ? `In the 1996 window, near solar minimum: ${show(og - mine, 'mSv', 'model')} more from cosmic rays, and no storms.`
        : `In the 2003 window, near solar maximum: ${show(Math.abs(mine - og), 'mSv', 'model')} ${og < mine ? 'less' : 'more'} from cosmic rays, but ${other.storms.length} storms (${show(o.storm, 'mSv', 'model', { about: false })} in the shelter).`,
    );
  }
  if (p.tr !== 'fast' && p.mode !== 'd') {
    const f = planMission({
      mode: p.mode,
      win: p.winId,
      tr: 'fast',
      wall: p.wall,
      seed: p.mode === 'n' ? p.seed : undefined,
    });
    const ef = estimate(f, { stormsToo: false }).gcr;
    const mine = estimate(p, { stormsToo: false }).gcr;
    lines.push(
      `On the Fast transit (${f.days} days): ${show(mine - ef, 'mSv', 'model')} less from cosmic rays, for ${show(f.dv - p.dv, 'km/s', 'trajectory', { about: false })} more at launch and a harder arrival.`,
    );
  }
  return lines;
}

export function renderResult(res, { root }) {
  const p = res.plan;
  const C = palette();
  const winName = p.era === 'future' ? `the ${p.winId} window` : `the ${p.winId} window`;
  $('r-h').innerHTML =
    `Your crew reached Mars on ${dateText(p.arrMs)} with ${show(res.crew, 'mSv', 'model')}, ${shareWords(res.crew)}.`;
  $('r-sub').innerHTML =
    `${TRANSIT_NAMES[p.tr]} transit in ${winName}, ${p.wall} ${term('gcm2', 'g/cm²')} wall. Outbound only: the surface stay and the way home come on top. ` +
    `<a href="${root ?? '../'}wiki/models.html">How good is this number?</a>`;
  $('r-band').innerHTML =
    `<span class="lbl">Band</span><b class="${res.band.key}">${res.band.name}</b><span class="note">model good to a factor of 2 to 3</span>`;
  $('r-stars').innerHTML =
    `<span class="lbl">Stars, ${res.stars.filter(Boolean).length} of 3</span><ul class="starlist">` +
    res.stars
      .map(
        (on, i) =>
          `<li class="${on ? 'on' : ''}"><i aria-hidden="true">${on ? '★' : '☆'}</i>${STAR_TEXT[i]}<span class="sr">: ${on ? 'yes' : 'no'}</span></li>`,
      )
      .join('') +
    '</ul>';
  $('r-score').innerHTML =
    `<span class="lbl">Score <sup class="gtag">game</sup></span><b>${res.score}</b>${res.assist ? '<span class="note">with Assist</span>' : ''}`;

  // chart
  const cv = $('r-chart');
  const box = fit(cv);
  const ctx = cv.getContext('2d');
  ctx.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
  ctx.clearRect(0, 0, box.w, box.h);
  const left = 44;
  drawDoseChart(ctx, { x: left, y: 8, w: box.w - left - 10, h: box.h - 34 }, res, C, {
    font: box.w < 500 ? 11 : 12,
  });
  const storms = p.storms.length;
  const mSv = term('sv', 'mSv');
  $('r-chart-cap').innerHTML =
    `Crew dose over the cruise: ${fmt2(res.gcr)} ${mSv} from cosmic rays (gray) and ${fmt2(res.storm)} ${mSv} from ${storms} storm${storms === 1 ? '' : 's'} (amber), against the 600 ${mSv} career limit (dashed).`;
  cv.setAttribute('aria-label', $('r-chart-cap').textContent);

  $('r-whatif').innerHTML = whatIfs(res)
    .map((l) => `<li>${l}</li>`)
    .join('');

  const full = p.storms.filter((s) => s.full).length,
    small = p.storms.length - full;
  const t1 = res.tcms[0],
    t2 = res.tcms[1];
  const tcmTxt = (t) => (t ? (t.miss < 1 ? 'on target' : `off by ${t.miss.toFixed(1)} windows`) : '–');
  const rows = [
    [
      'Launch',
      `${dateText(p.depMs)}, ${show(p.dv, 'km/s', 'trajectory', { about: false })} from a 400 km orbit`,
    ],
    [
      'Arrival',
      `${dateText(p.arrMs)}, ${p.days} days, ${show(p.vinfArr, 'km/s', 'trajectory', { about: false })} over escape`,
    ],
    [
      'The Sun',
      `${p.phase}, ${term('phi', 'φ')} ${show(Math.round(p.phiMean), 'MV', '[ref:usoskin_2017]')}${p.mode === 'n' ? `, held at the newest published month (${phiLatestText()})` : ''}`,
    ],
    [
      'Storms met',
      p.storms.length
        ? `${full} strong (${term('sscale', 'S3')} and up), ${small} smaller${p.mode === 'n' ? ', drawn' : ''}`
        : 'none',
    ],
    ...(p.alerts.length
      ? [['Smaller alerts', `${p.alerts.length}, not counted: their dose is not in our sources`]]
      : []),
    ...res.persons.map((x, i) => [
      i === 0 ? 'You (commander)' : x.name,
      // "highest" only when it is, as shown: not when another rounds to the same value
      `${show(x.mSv, 'mSv', 'model')}${i === res.who && res.persons.filter((y) => fmt2(y.mSv) === fmt2(x.mSv)).length === 1 ? ' <span class="note">highest</span>' : ''}`,
    ]),
    ['Science', `${show(res.science, 'points', 'setting:tasks')} from ${res.tasks} tasks`],
    [
      'Course corrections',
      `${tcmTxt(t1)}, ${tcmTxt(t2)}; ${show(Math.round(res.fuel), 'fuel left', 'setting:tcm')}`,
    ],
    [
      'Aerocapture',
      res.aero.clean
        ? 'clean'
        : res.aero.phase === 'skipped'
          ? 'skipped out, backup burn'
          : 'too hot, backup burn',
    ],
  ];
  $('r-table').innerHTML = rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');

  const m = DATA.msl;
  $('r-msl').innerHTML =
    `On its way to Mars in 2011 and 2012, Curiosity’s RAD measured ${show(m.measured_mrad_si_day, 'mrad(Si)/day', '[ref:zeitlin_2013]')}; ` +
    `this model gives ${show(m.model_mrad_si_day, 'mrad(Si)/day', 'model')} behind ${m.wall_gcm2} ${term('gcm2', 'g/cm²')} at that cruise’s ${term('phi', 'φ')} (silicon, at the wall: like for like). ` +
    `Your crew’s number is ${term('doseeq', 'dose equivalent')} to organs 5 ${term('gcm2', 'g/cm²')} inside the body, which is why it is lower than RAD’s ${show(1.84, 'mSv/day', '[ref:zeitlin_2013]')}.`;
}
