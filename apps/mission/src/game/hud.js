/**
 * The heads-up display, as DOM: day and date, the crew dose against the career limit, the storm
 * strip (S level, the >10 MeV meter, the true storm clock), banners, the ticker of minor alerts,
 * coach lines, and an ARIA live region that narrates every beat.
 */
import { CAREER_MSV, HOUR_MS } from '../data.js';
import { show } from '../show.js';
import { fmt2 } from '../sim/score.js';

const $ = (id) => document.getElementById(id);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dateText = (ms) => {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const S_WORDS = ['', 'minor', 'moderate', 'strong', 'severe', 'extreme'];

/** "T+6 h", "T+40 min", "flare +20 min": the true storm time. */
export function stormClock(st, t) {
  if (st.flareMs != null && t < st.onsetMs) {
    const m = Math.round((t - st.flareMs) / 60000);
    return m < 120 ? `flare +${m} min` : `flare +${Math.round(m / 60)} h`;
  }
  const h = (t - st.onsetMs) / HOUR_MS;
  if (h < 2) return `T+${Math.max(0, Math.round(h * 60))} min`;
  return `T+${Math.round(h)} h`;
}

export function createHud() {
  let lastNarr = '';
  let bannerTimer = null;
  let coachTimer = null;

  function narrate(text) {
    if (!text || text === lastNarr) return;
    lastNarr = text;
    const el = $('narr');
    el.textContent = '';
    // a fresh node so screen readers announce a repeat
    setTimeout(() => (el.textContent = text), 30);
  }

  function banner(html, { kind = '', ms = 3200 } = {}) {
    const el = $('banner');
    el.className = `banner ${kind}`;
    el.innerHTML = html;
    el.hidden = false;
    el.classList.remove('in');
    void el.offsetWidth;
    el.classList.add('in');
    clearTimeout(bannerTimer);
    if (ms) bannerTimer = setTimeout(() => (el.hidden = true), ms);
  }

  function coach(text, ms = 6000) {
    const el = $('coach');
    if (!text) {
      el.hidden = true;
      return;
    }
    el.textContent = text;
    el.hidden = false;
    clearTimeout(coachTimer);
    coachTimer = setTimeout(() => (el.hidden = true), ms);
  }

  /**
   * Take down what belongs to the cabin (banner, coach line, ticker) when a scene of its own
   * starts: a course correction or the arrival must not open under a storm's debrief.
   */
  function clear() {
    clearTimeout(bannerTimer);
    clearTimeout(coachTimer);
    $('banner').hidden = true;
    $('coach').hidden = true;
    $('ticker').innerHTML = '';
  }

  function ticker(html) {
    const el = document.createElement('div');
    el.className = 'tick';
    el.innerHTML = html;
    $('ticker').appendChild(el);
    setTimeout(() => el.classList.add('out'), 5200);
    setTimeout(() => el.remove(), 6000);
  }

  /** Refresh the bar: run, plan, the scene. */
  function update(run, plan, { frozen = false, location = 'hab' } = {}) {
    $('h-day').textContent = `Day ${Math.min(plan.days, Math.floor(run.day))} of ${plan.days}`;
    $('h-date').textContent = dateText(run.t);
    const c = run.crewDose();
    $('h-dose').innerHTML = `Crew max ${show(c.mSv, 'mSv', 'model', { about: false })}`;
    const bar = document.querySelector('.hud .dbar');
    const scale = Math.max(CAREER_MSV * 1.1, c.mSv * 1.05);
    bar.querySelector('.g').style.width = `${(100 * c.gcr) / scale}%`;
    bar.querySelector('.s').style.width = `${(100 * c.storm) / scale}%`;
    bar.querySelector('.lim').style.left = `${(100 * CAREER_MSV) / scale}%`;
    $('h-rate').innerHTML = frozen
      ? 'dose frozen'
      : `${location === 'shelter' ? 'Shelter' : 'Cabin'} · cosmic rays ${show(run.rateNow(location), 'mSv/day', 'model', { about: false })}`;
    document.querySelector('.hud').classList.toggle('frozen', !!frozen);

    const act = run.active();
    const sb = $('stormbar');
    sb.hidden = !act.length;
    if (act.length) {
      const st = act.reduce((a, b) => (b.st.s > a.st.s ? b : a)).st;
      const f = run.fluxNow();
      const S = run.sNow();
      $('sb-s').innerHTML = S ? `S${S} <span>${S_WORDS[S]}</span>` : st.flareClass ? st.flareClass : 'S0';
      $('sb-s').className = `sl l${Math.min(S, 4)}`;
      $('sb-clock').textContent = stormClock(st, run.t);
      sb.querySelector('.meter i').style.width =
        `${Math.max(0, Math.min(100, (Math.log10(Math.max(1, f)) / 5) * 100))}%`;
      const rising = run.t < st.maxMs;
      $('sb-what').innerHTML =
        run.t < st.onsetMs
          ? 'Protons on the way'
          : `${show(f < 100 ? Math.round(f) : fmt2(f), 'pfu', 'model', { about: false })} protons &gt;10 MeV, ${rising ? 'rising' : 'falling'}`;
    }
  }

  return { update, banner, coach, ticker, narrate, clear };
}
