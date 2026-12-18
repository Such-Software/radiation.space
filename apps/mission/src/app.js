/**
 * Fly to Mars, once its table is loaded (main.js): read the link, start the live chip, and move
 * between the screens (title, plan, game, result) and the What is real card.
 */
import { decode, encode } from './state.js';
import { planMission, dayKey, windowNow } from './sim/plan.js';
import { phiNow } from './sim/cycle.js';
import { fmt2, starsFromMask } from './sim/score.js';
import { show } from './show.js';
import { TRANSIT_NAMES } from './data.js';
import { dateText } from './game/hud.js';
import { play } from './game/game.js';
import { createTitleArt } from './ui/title.js';
import { renderPlan } from './ui/plan.js';
import { buildResult, renderResult } from './ui/result.js';
import { realHtml } from './ui/real.js';
import { cardBlob } from './ui/card.js';
import { share, shareUrl } from '../../shared/share.js';
import { saveBlob } from '../../shared/save.js';
import { startLive, siteRoot } from './ui/live.js';

const $ = (id) => document.getElementById(id);
const root = siteRoot();
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** "2025-12" as "December 2025". */
const monthName = (ym) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;

// ------------------------------------------------------------------ options

const store = {
  get(k) {
    try {
      return localStorage.getItem(`mission.${k}`);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`mission.${k}`, v);
    } catch {
      /* private mode */
    }
  },
};
const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const opts = {
  assist: store.get('assist') === '1',
  reduced: store.get('calm') != null ? store.get('calm') === '1' : !!(mq && mq.matches),
};
const setAssist = (v) => {
  opts.assist = v;
  store.set('assist', v ? '1' : '0');
  $('opt-assist').checked = v;
};
const setReduced = (v) => {
  opts.reduced = v;
  store.set('calm', v ? '1' : '0');
  $('opt-calm').checked = v;
  document.documentElement.classList.toggle('calm', v);
  if (!$('title').hidden) titleArt.start(() => opts.reduced);
};

// ------------------------------------------------------------------ state

const link = decode(location.search);
const live = { summary: null, S: null, ge10: null, fresh: false };
let cfg = {
  mode: link.mode || 'n',
  win: link.win,
  tr: link.tr || 'eco',
  wall: link.wall ?? 10,
  seed: link.seed,
};
let game = null;
let lastResult = null;

function show1(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  document.body.dataset.screen = id;
  if (id === 'title') titleArt.start(() => opts.reduced);
  else titleArt.stop();
}

// ------------------------------------------------------------------ title

const titleArt = createTitleArt($('title-bg'));

function renderTitle() {
  const now = Date.now();
  const w = windowNow(now);
  const open = now >= Date.parse(w.open) && now <= Date.parse(w.close) + 86400000;
  const phi = phiNow(live.summary, now);
  const S = live.fresh ? live.S : null;
  $('go-now').textContent = !open
    ? 'Plan the next launch'
    : S >= 1
      ? `Plan for today’s S${S} storm`
      : 'Plan today’s launch';
  $('now-note').innerHTML =
    (open
      ? `The ${w.id} Mars window is open: depart today, ${dateText(now)}.`
      : `The next Mars window opens ${dateText(Date.parse(w.open))}.`) +
    ` Solar modulation φ · ${show(phi.phi, 'MV', '[ref:usoskin_2017]')} in ${monthName(phi.month)}.`;
  if (link.result) {
    const r = link.result;
    const where =
      link.mode === 'n' && link.seed
        ? `launching on ${dateText(Date.UTC(+link.seed.slice(0, 4), +link.seed.slice(4, 6) - 1, +link.seed.slice(6)))}`
        : link.mode === 'd'
          ? 'on a daily mission'
          : `in the ${link.win} window`;
    const st = starsFromMask(r.stars).filter(Boolean).length;
    $('challenge').innerHTML =
      `A crew reached Mars with about ${fmt2(r.mSv)} mSv ${where}${link.tr && link.mode !== 'd' ? `, ${TRANSIT_NAMES[link.tr]}` : ''}, ${link.wall ?? 10} g/cm² wall, ${st} star${st === 1 ? '' : 's'}. ` +
      '<button id="go-same" class="btn acc sm">Fly the same mission</button>';
    $('challenge').hidden = false;
    $('go-same').onclick = () => openPlan({ ...cfg });
  }
}

$('go-now').onclick = () => openPlan({ mode: 'n', win: undefined, seed: undefined });
$('go-pick').onclick = () => openPlan({ mode: 'w', win: cfg.win || 2003, seed: undefined });
$('go-daily').onclick = () => openPlan({ mode: 'd', win: undefined, seed: dayKey(Date.now()) });
$('opt-assist').checked = opts.assist;
$('opt-calm').checked = opts.reduced;
document.documentElement.classList.toggle('calm', opts.reduced);
$('opt-assist').onchange = (e) => setAssist(e.target.checked);
$('opt-calm').onchange = (e) => setReduced(e.target.checked);

// ------------------------------------------------------------------ plan

let currentPlan = null;
let previousChoice;
function openPlan(c) {
  cfg = { ...cfg, ...c };
  show1('plan');
  refreshPlan();
  $('launch').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function refreshPlan(previous) {
  previousChoice = previous;
  currentPlan = renderPlan(cfg, {
    now: Date.now(),
    live,
    previous,
    onChange: (d) => {
      cfg = { ...cfg, ...d, seed: d.mode === 'd' ? cfg.seed : d.mode ? undefined : cfg.seed };
      if (cfg.mode !== 'n' && cfg.mode !== 'd') cfg.seed = undefined;
      refreshPlan(currentPlan);
    },
  });
}
$('plan-back').onclick = () => show1('title');
$('launch').onclick = () => launch();

// ------------------------------------------------------------------ game

function launch() {
  const plan = planMission({ ...cfg, now: Date.now(), live: live.summary, liveFresh: live.fresh });
  currentPlan = plan;
  show1('game');
  game = play(plan, {
    assist: opts.assist,
    reduced: opts.reduced,
    setAssist,
    setReduced,
    onReal: () => openReal(),
    onQuit: () => {
      game = null;
      show1('title');
    },
    onDone: (out) => {
      game = null;
      lastResult = buildResult(plan, out);
      const q = encode({
        mode: plan.mode,
        win: plan.winId,
        tr: plan.tr,
        wall: plan.wall,
        seed: plan.seed,
        result: { mSv: Number(fmt2(lastResult.crew)), stars: lastResult.mask, clean: lastResult.aero.clean },
      });
      lastResult.query = q;
      try {
        history.replaceState(null, '', `?${q}`);
      } catch {
        /* file: pages */
      }
      show1('result');
      window.scrollTo(0, 0);
      renderResult(lastResult, { root });
      $('r-h').focus?.();
    },
  });
}

// ------------------------------------------------------------------ result

/** The result's link on the public site, whatever origin the game runs on (apps/shared/share.js). */
const missionUrl = (query) => shareUrl(query, { path: '/mission/' });
const shareText = (r) =>
  `My crew reached Mars with about ${fmt2(r.crew)} mSv in the ${r.plan.winId} window (${r.band.name.toLowerCase()} the career limit band). Fly the same mission:`;
$('r-share').onclick = async () => {
  const r = lastResult;
  const blob = await cardBlob(r);
  const files =
    blob && typeof File === 'function' ? [new File([blob], 'fly-to-mars.png', { type: 'image/png' })] : [];
  const how = await share({
    url: missionUrl(r.query),
    title: 'Fly to Mars',
    text: shareText(r),
    files,
  }).catch(() => 'failed');
  $('r-shared').textContent =
    how === 'copied'
      ? 'Link copied.'
      : how === 'shared'
        ? 'Shared.'
        : how === 'failed'
          ? 'Could not share.'
          : '';
};
$('r-copy').onclick = async () => {
  const how = await share({ url: missionUrl(lastResult.query) }, { copy: true }).catch(() => 'failed');
  $('r-shared').textContent = how === 'copied' ? 'Link copied.' : 'Could not copy.';
};
$('r-card').onclick = async () => saveBlob(await cardBlob(lastResult), 'fly-to-mars.png');
$('r-again').onclick = () => openPlan({});
$('r-home').onclick = () => {
  renderTitle();
  show1('title');
};
$('r-real').onclick = () => openReal();

// ------------------------------------------------------------------ what is real

let realReturn = null;
function openReal() {
  $('real-body').innerHTML = realHtml(root);
  realReturn = document.activeElement;
  $('real').hidden = false;
  $('real-close').focus();
}
function closeReal() {
  $('real').hidden = true;
  if (realReturn && realReturn.focus) realReturn.focus();
}
$('open-real').onclick = openReal;
$('real-close').onclick = closeReal;
$('real').onclick = (e) => {
  if (e.target === $('real')) closeReal();
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('real').hidden) {
    e.stopPropagation();
    closeReal();
  }
});

// ------------------------------------------------------------------ boot

startLive($('wx'), (n) => {
  live.summary = n.summary;
  live.S = n.S;
  live.ge10 = n.ge10;
  live.fresh = n.fresh;
  if (!$('title').hidden) renderTitle();
});
window.addEventListener('resize', () => {
  if (!$('title').hidden && opts.reduced) titleArt.redraw(true);
  if (!$('plan').hidden) refreshPlan(previousChoice);
  if (!$('result').hidden && lastResult) renderResult(lastResult, { root });
});
renderTitle();
show1('title');
void game;
