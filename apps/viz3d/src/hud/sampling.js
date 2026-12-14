/**
 * A short reading tethered to the selected place. The probe engine supplies the
 * same spectrum as the drawer. A point, an orbit average and a flare's reference
 * spectrum have different meanings, even in a paused frame.
 */
import { AU_KM, C_AU_S, R_E_KM } from '../astro.js';
import { ORBIT_BY_KEY } from '../orbits.js';

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3, notation: 'compact' });
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const text = (el, value) => {
  if (el.textContent !== value) el.textContent = value;
};

export function lightTime(au) {
  const t = Math.round(au / C_AU_S);
  return t < 60
    ? t + ' s'
    : t < 3600
      ? Math.floor(t / 60) + ' min ' + (t % 60) + ' s'
      : (t / 3600).toFixed(1) + ' h';
}

/** No flux extrapolation on the close-up Sun or outside the pin model. */
export function spaceSample(au, body) {
  const distance = au < 0.01 ? integer.format(au * AU_KM) + ' km' : au.toFixed(3) + ' AU';
  const name = body ? 'Space near ' + body : distance + ' from Sun';
  const light = 'Light from Sun · ' + lightTime(au);
  if (au < 0.3)
    return { name, detail: light, note: 'Inside 0.3 AU the model can only extrapolate. Try farther out.' };
  if (au > 60) return { name, detail: light, note: 'The point probe reaches 60 AU. Try closer to the Sun.' };
  return {
    name,
    detail: light,
    model: true,
    au,
    note: body ? 'Free space near body' : 'In Earth’s orbital plane',
  };
}
export function orbitSample(key) {
  const o = ORBIT_BY_KEY[key];
  return {
    name: o.name + ' orbit',
    detail: o.label.split('·').at(-1).trim(),
    model: true,
    note: 'Average over the whole orbit',
    orbit: key,
  };
}
export function earthSample(g) {
  const r = Math.hypot(...g);
  return {
    name: integer.format((r - 1) * R_E_KM) + ' km above Earth',
    detail: 'Local point · rotates with Earth',
    model: true,
    note: 'Near-Earth model',
  };
}

// Choose the nearest unobstructed side. Clamp on small screens so neither the
// buttons nor the measured point disappear under the toolbar or timeline.
export function cardPosition(x, y, box, area, gap) {
  const { w, h } = box,
    { width, top, bottom } = area;
  const cx = clamp(x - w / 2, 10, width - w - 10);
  const cy = clamp(y - h / 2, top, bottom - h);
  if (width < 620) {
    if (y + h + gap + 16 < bottom) return { left: cx, top: bottom - h };
    if (y > top + h + gap) return { left: cx, top };
  }
  if (x + gap + w <= width - 10) return { left: x + gap, top: cy };
  if (x - gap - w >= 10) return { left: x - gap - w, top: cy };
  if (y + gap + h <= bottom) return { left: cx, top: y + gap };
  if (y - gap - h >= top) return { left: cx, top: y - gap - h };
  return { left: cx, top: y > (top + bottom) / 2 ? top : Math.max(top, bottom - h) };
}

export function installSampling(app) {
  const { $, st } = app;
  const card = $('probe-mode'),
    marker = $('sample-marker'),
    leader = $('sample-line');
  const toggles = [$('tb-probe'), $('tab-probe'), $('storm-probe')];
  const rs = app.probe;
  let selected = null,
    resume = false,
    last = null;
  const enabled = () => !card.hidden;
  const updateButtons = (on) => {
    for (const b of toggles) b.setAttribute('aria-pressed', String(on));
    app.canvas.classList.toggle('probing', on);
    document.body.classList.toggle('sampling', on);
    card.hidden = !on;
  };
  function cancel({ keep = false, play = true } = {}) {
    if (!enabled()) return;
    updateButtons(false);
    if (!keep) app.clearPin();
    marker.hidden = true;
    leader.hidden = true;
    selected = null;
    last = null;
    if (resume && play && app.storm.active) app.setPlaying(true);
    resume = false;
  }
  function open() {
    resume = app.storm.active && st.playing;
    if (resume) app.setPlaying(false);
    updateButtons(true);
    select(null);
  }
  function select(target) {
    selected = target;
    text($('sample-delta'), '');
    text($('sample-kind'), target ? 'Probe' : 'Probe on');
    text(
      $('sample-name'),
      target?.name || (st.focus === 'earth' ? 'Pick a point or orbit' : 'Pick a place in space'),
    );
    text(
      $('sample-detail'),
      target?.detail ||
        (app.storm.active
          ? 'Storm paused. Tap the Sun or the space around it.'
          : 'Tap anywhere to sample. Tap again to compare.'),
    );
    text($('sample-reading'), target?.model ? 'Calculating…' : '');
    text($('sample-note'), target?.note || '');
    $('sample-open').hidden = !target?.model;
    $('sample-open').textContent = target?.model ? 'Dose & spectra' : '';
    $('sample-iss').hidden = !target?.earth;
    if (!target) last = null;
    if (!app.reducedMotion && target) marker.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
    position();
  }
  function result(ev) {
    if (!selected?.model) return;
    const value = rs.integ('H', 10, 1e5);
    const period = ev.on ? (ev.average ? 'Model average' : 'Model peak') : 'Model';
    const wall = rs.shield ? ' · ' + rs.shield + ' g/cm² Al' : ' · unshielded';
    text($('sample-kind'), period + wall);
    text($('sample-reading'), compact.format(value) + ' protons/cm²/s');
    const limit = ev.on && selected.au > 1 ? 'Storm protons held at 1 AU level' : selected.note;
    text($('sample-note'), '>10 MeV · ' + limit);
    if (selected.value == null) {
      if (last > 0 && value > 0)
        text($('sample-delta'), Number((value / last).toPrecision(3)) + '× previous reading');
      selected.value = value;
      last = value;
    }
  }
  function position() {
    if (!enabled()) return;
    const point = selected?.anchor?.();
    const w = innerWidth,
      h = innerHeight;
    const on = point?.ok && point.x >= 0 && point.x < w && point.y >= 0 && point.y < h;
    marker.hidden = leader.hidden = !on;
    const top = app.storm.active
      ? $('storm-guide').querySelector('header').getBoundingClientRect().bottom + 8
      : Math.max(...['toolbar', 'nav', 'now-bar'].map((id) => $(id).getBoundingClientRect().bottom), 0) + 10;
    const dock = $('dock').getBoundingClientRect();
    const bottom = app.storm.active || !dock.height ? h - 12 : dock.top - 8;
    const box = { w: card.offsetWidth, h: card.offsetHeight };
    const pos = on
      ? cardPosition(point.x, point.y, box, { width: w, top, bottom }, selected.gap || 38)
      : { left: (w - box.w) / 2, top: Math.max(top, bottom - box.h) };
    card.style.transform = 'translate(' + Math.round(pos.left) + 'px,' + Math.round(pos.top) + 'px)';
    if (!on) return;
    const dx = clamp(point.x, pos.left, pos.left + box.w) - point.x;
    const dy = clamp(point.y, pos.top, pos.top + box.h) - point.y;
    marker.style.transform = 'translate(' + point.x + 'px,' + point.y + 'px)';
    leader.style.transform = marker.style.transform + ' rotate(' + Math.atan2(dy, dx) + 'rad)';
    leader.style.width = Math.hypot(dx, dy) + 'px';
  }
  $('sample-open').onclick = () => {
    cancel({ keep: true, play: false });
    app.interruptFlight();
    app.drawer.open('dose');
  };
  $('sample-iss').onclick = () => {
    cancel({ play: false });
    app.interruptFlight();
    app.follow(app.ISS_KEY);
  };
  return {
    enabled,
    open,
    select,
    cancel,
    position,
    result,
    fail: () => text($('sample-reading'), 'Model unavailable'),
  };
}
