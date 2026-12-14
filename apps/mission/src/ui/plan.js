/**
 * The Plan screen: three choices (window, transit, wall) and a live summary, all lookups.
 */
import { CAREER_MSV, WALLS, TRANSITS, TRANSIT_NAMES, pastWindows, phiSeries } from '../data.js';
import { planMission, estimate, wallMassT, windowNow } from '../sim/plan.js';
import { panelsToReach } from '../sim/dose.js';
import { comparison, wallNote } from './flight-notes.js';
import { shareWords } from '../sim/score.js';
import { show } from '../show.js';
import { dateText } from '../game/hud.js';
import { palette, fit, rgba } from '../game/view.js';

const $ = (id) => document.getElementById(id);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (iso) => `${MON[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;

/** Radio-like cards: arrow keys move, Enter or click picks. */
function cards(el, items, current, onPick) {
  el.innerHTML = items
    .map(
      (it) =>
        `<button class="card${it.cls ? ' ' + it.cls : ''}" role="radio" aria-checked="${it.key === current}" data-k="${it.key}" tabindex="${it.key === current ? 0 : -1}">${it.html}</button>`,
    )
    .join('');
  el.onclick = (e) => {
    const b = e.target.closest('button.card');
    if (b) {
      const key = b.dataset.k;
      onPick(key);
      el.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
    }
  };
  el.onkeydown = (e) => {
    const bs = [...el.querySelectorAll('button.card')];
    const i = bs.indexOf(document.activeElement);
    if (i < 0) return;
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const n = bs[(i + d + bs.length) % bs.length];
    onPick(n.dataset.k);
    requestAnimationFrame(() => el.querySelector(`[data-k="${n.dataset.k}"]`)?.focus());
  };
}

export function renderPlan(cfg, ctx) {
  const { now, live, onChange } = ctx;
  const plan = planMission({ ...cfg, now, live: live.summary, liveFresh: live.fresh });
  const nowWin = windowNow(now);
  $('plan-mode').textContent =
    cfg.mode === 'd' ? `Daily · ${dateText(now)}` : cfg.mode === 'n' ? 'Launch now' : 'Past launch';

  // 1. windows
  const items = [];
  if (cfg.mode !== 'd') {
    const inWin = plan.mode === 'n';
    const nPlan = inWin
      ? plan
      : planMission({ mode: 'n', tr: cfg.tr, wall: cfg.wall, now, live: live.summary });
    const open = now >= Date.parse(nowWin.open) && now <= Date.parse(nowWin.close) + 86400000;
    items.push({
      key: 'now',
      cls: 'live',
      html:
        `<span class="badge">${open ? 'Open now' : 'Next'}</span><b>${nowWin.id}</b>` +
        `<span>${open ? 'Depart today' : 'Opens ' + dateText(Date.parse(nowWin.open))}</span>` +
        `<span class="ph">φ ${show(nPlan.phiFixed, 'MV', '[ref:usoskin_2017]')}, newest month</span>`,
    });
  }
  const shownWins = cfg.mode === 'd' ? pastWindows().filter((w) => w.id === plan.winId) : pastWindows();
  for (const w of shownWins) {
    const t = w.transits[plan.tr];
    items.push({
      key: String(w.id),
      html:
        `<b>${w.id === 1999 ? '1998/99' : w.id}</b><span>${monthYear(t.dep)} to ${monthYear(t.arr)}</span>` +
        `<span class="ph">${planMission({ mode: 'w', win: w.id, tr: plan.tr, wall: 10 }).phase}</span>`,
    });
  }
  const winKey = plan.mode === 'n' ? 'now' : String(plan.winId);
  cards($('windows'), items, winKey, (k) =>
    onChange(
      k === 'now' ? { mode: 'n', win: undefined } : { mode: cfg.mode === 'd' ? 'd' : 'w', win: Number(k) },
    ),
  );
  drawCycle($('cycle'), plan, nowWin);

  // 2. transits
  const trWin = plan.mode === 'n' ? null : pastWindows().find((w) => w.id === plan.winId);
  const trItems = TRANSITS.map((k) => {
    const p = plan.mode === 'n' ? planMission({ ...cfg, tr: k, now, live: live.summary }) : null;
    const t = p ? { days: p.days, dv: p.dv, vinf_arr: p.vinfArr } : trWin.transits[k];
    return {
      key: k,
      html:
        `<b>${TRANSIT_NAMES[k]}</b><span>${t.days} days</span>` +
        `<span class="ph">launch boost ${show(t.dv, 'km/s', 'trajectory', { about: false })} · approach ${show(t.vinf_arr, 'km/s', 'trajectory', { about: false })} relative to Mars</span>`,
    };
  });
  if (cfg.mode === 'd') {
    $('transits').innerHTML = '';
    cards(
      $('transits'),
      trItems.filter((x) => x.key === plan.tr),
      plan.tr,
      () => {},
    );
  } else cards($('transits'), trItems, plan.tr, (k) => onChange({ tr: k }));

  // 3. walls
  const walls = WALLS.map((wall) => ({ wall, dose: estimate(plan, { wall, stormsToo: false }).gcr }));
  const peak = Math.max(...walls.map((x) => x.dose));
  const wItems = walls.map(({ wall: w, dose }) => {
    return {
      key: String(w),
      html:
        `<b>${w}<small> g/cm²</small></b><span>${show(wallMassT(w), 't', 'setting:habitatArea')}</span>` +
        `<span class="ph">${show(dose, 'mSv', 'model')}</span><i aria-hidden="true" class="wall-dose"><i style="width:${(100 * dose) / peak}%"></i></i>`,
    };
  });
  cards($('walls'), wItems, String(plan.wall), (k) => onChange({ wall: Number(k) }));

  // summary
  const dose = walls.find((w) => w.wall === plan.wall).dose;
  const delta = comparison(plan, ctx.previous, dose);
  const notes = {
    window: `The Sun is ${plan.phase}. ${plan.mode === 'd' ? 'Today’s challenge fixes the window and route.' : 'Earth and Mars are in position for the trip.'}`,
    transit: `Each day in flight adds cosmic-ray dose. ${plan.tr === 'fast' ? 'Your ship reaches Mars faster, with more speed to shed.' : 'A shorter trip can mean a harder arrival.'}`,
    wall: wallNote(walls, plan.wall),
  };
  for (const [key, note] of Object.entries(notes)) {
    const el = $(key + '-note');
    el.innerHTML = (delta?.row === key ? `<span class="delta">${delta.text}</span> ` : '') + note;
  }
  const need = panelsToReach(plan.wall, plan.shelter, plan.guideline);
  const shelterLine =
    need === 0
      ? `Your wall alone meets NASA’s ${show(plan.guideline, 'g/cm²', '[ref:nasa_std_3001]')} shelter guideline.`
      : plan.canReach
        ? `With ${need} of your ${show(plan.panels, 'water panels', 'setting:panels')}, the shelter can reach NASA’s ${show(plan.guideline, 'g/cm²', '[ref:nasa_std_3001]')} guideline.`
        : `Your ${show(plan.panels, 'water panels', 'setting:panels')} cannot bring every wall to NASA’s ${show(plan.guideline, 'g/cm²', '[ref:nasa_std_3001]')} guideline${Number.isFinite(need) ? ` (it takes ${need})` : ''}.`;
  const storms =
    plan.mode === 'n'
      ? `Future storms are unknown. The game draws storms using the ${plan.analog} launch window as a guide.`
      : cfg.mode === 'd'
        ? 'Everyone gets the same storms today. They stay hidden until they happen.'
        : 'Solar storms stay hidden until they happen.';
  $('summary').innerHTML =
    `<p class="big">Cosmic-ray dose · ${show(dose, 'mSv', 'model')}, ${shareWords(dose)}.</p>` +
    `<ul>` +
    `<li>${dateText(plan.depMs)} to ${dateText(plan.arrMs)}, ${plan.days} days. The Sun is ${plan.phase} (φ ${show(Math.round(plan.phiMean), 'MV', '[ref:usoskin_2017]')}).</li>` +
    `<li>${shelterLine}</li>` +
    `<li>${storms}</li>` +
    `<li>Career limit: ${show(CAREER_MSV, 'mSv', '[ref:nasa_std_3001]')}. Outbound only: the stay and the way home come on top.</li>` +
    `</ul>`;
  return plan;
}

/** The monthly phi strip with the windows marked. */
function drawCycle(canvas, plan, nowWin) {
  const C = palette();
  const ctx = canvas.getContext('2d');
  const box = fit(canvas);
  const dpr = box.dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, box.w, box.h);
  const ser = phiSeries();
  const t0 = ser[0].ms,
    t1 = Math.max(Date.parse(nowWin.close), Date.now()) + 200 * 86400000;
  const pad = 18;
  const u = Math.max(1, Math.min(2.2, box.w / 1150));
  const X = (ms) => pad + ((ms - t0) / (t1 - t0)) * (box.w - 2 * pad);
  const Y = (phi) => box.h - 16 - ((phi - 300) / (1300 - 300)) * (box.h - 30);
  ctx.strokeStyle = rgba(C.ink2, 0.7);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ser.forEach((p, i) => (i ? ctx.lineTo(X(p.ms), Y(p.phi)) : ctx.moveTo(X(p.ms), Y(p.phi))));
  ctx.stroke();
  // held value for the future window
  const last = ser[ser.length - 1];
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = rgba(C.accInk, 0.6);
  ctx.beginPath();
  ctx.moveTo(X(last.ms), Y(last.phi));
  ctx.lineTo(X(Date.parse(nowWin.close) + 120 * 86400000), Y(last.phi));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `${13 * u}px ${C.sans}`;
  ctx.textAlign = 'center';
  const mark = (ms, label, on, col) => {
    ctx.fillStyle = on ? col : rgba(col, 0.45);
    ctx.fillRect(X(ms) - (on ? 1.5 : 0.75), 4, on ? 3 : 1.5, box.h - 20);
    ctx.fillStyle = on ? C.ink : C.ink2;
    // on a narrow strip, only the chosen window and the open one are labeled
    if (on || box.w >= 560 || col === C.warn) ctx.fillText(label, X(ms), box.h - 3);
  };
  for (const w of pastWindows())
    mark(
      Date.parse(w.transits[plan.tr].dep),
      String(w.id),
      plan.mode !== 'n' && plan.winId === w.id,
      C.accInk,
    );
  mark(Date.parse(nowWin.open), String(nowWin.id), plan.mode === 'n', C.warn);
}
