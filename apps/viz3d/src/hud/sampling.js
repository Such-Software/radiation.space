/**
 * A short reading tethered to the selected place. The probe engine supplies the
 * same spectrum as the drawer. A point, an orbit average and a flare's reference
 * spectrum have different meanings, even in a paused frame.
 */
import { AU_KM, C_AU_S, R_E_KM } from '../astro.js';
import { ORBIT_BY_KEY } from '../orbits.js';

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3, notation: 'compact' });
const formatFlux = (value) => (value > 0 && value < 0.01 ? value.toExponential(2) : compact.format(value));
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export function fluxRatio(current, baseline) {
  if (!Number.isFinite(current) || !Number.isFinite(baseline) || baseline < 0 || current < 0)
    return 'Unavailable';
  if (baseline === 0) return current === 0 ? 'Both zero' : 'From zero';
  return Number((current / baseline).toPrecision(3)) + '×';
}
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
export function spaceSample(au, body, ground = false) {
  const distance = au < 0.01 ? integer.format(au * AU_KM) + ' km' : au.toFixed(3) + ' AU';
  const name = ground ? 'Surface of the ' + body : body ? 'Space near ' + body : distance + ' from Sun';
  const light = 'Light from Sun · ' + lightTime(au);
  if (au < 0.3)
    return { name, detail: light, note: 'Inside 0.3 AU the model can only extrapolate. Try farther out.' };
  if (au > 60) return { name, detail: light, note: 'The point probe reaches 60 AU. Try closer to the Sun.' };
  return {
    name,
    detail: light,
    model: true,
    au,
    note: ground
      ? 'Half the sky, plus particles from the ground'
      : body
        ? 'Free space near body'
        : 'In Earth’s orbital plane',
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
  // Sacrifice clearance around a large spacecraft before covering its center.
  if (x > w + 24) return { left: 10, top: cy };
  if (width - x > w + 24) return { left: width - w - 10, top: cy };
  return { left: cx, top: y > (top + bottom) / 2 ? top : Math.max(top, bottom - h) };
}

export function installSampling(app) {
  const { $, st } = app;
  const card = $('probe-mode'),
    marker = $('sample-marker'),
    leader = $('sample-line');
  const toggles = [$('tb-probe'), $('tab-probe'), $('storm-probe')];
  const rs = app.probe;
  const drawer = $('drawer');
  function dock(right) {
    const active = enabled() && right;
    if (active === (card.parentElement === drawer)) return;
    // Choose a side once when opening. Further clicks keep the drawer still.
    const anchor = active && selected?.anchor?.();
    drawer.classList.toggle(
      'sample-left',
      !!anchor?.ok && anchor.x > innerWidth - 406 && anchor.x > innerWidth / 2,
    );
    if (active) {
      drawer.insertBefore(card, $('dr-where'));
      drawer.scrollTop = 0;
    } else document.body.insertBefore(card, $('labels'));
    drawer.setAttribute('aria-labelledby', active ? 'sample-name' : 'dr-name');
    $('sample-open').hidden = !active && !selected?.model;
    text($('sample-open'), active ? 'Hide details' : 'Dose & spectra');
    card.style.transform = '';
    position();
  }
  let selected = null,
    resume = false,
    last = null;
  const channels = ['p10', 'p100', 'e', 'n'];
  let baseline = null,
    current = null;
  function compare() {
    $('sample-reference').hidden = !current;
    if (!current) return;
    for (const [i, id] of channels.entries()) {
      const row = $('sample-' + id).parentElement;
      let change = row.querySelector('small');
      if (!baseline) {
        change?.remove();
        continue;
      }
      if (!change) {
        change = document.createElement('small');
        row.append(change);
      }
      text(change, fluxRatio(current.values[i], baseline.values[i]));
    }
    if (baseline) text($('sample-delta'), 'Ratios compare current flux with ' + baseline.name + '.');
    else if ($('sample-delta').textContent.startsWith('Ratios')) text($('sample-delta'), '');
    text($('sample-pin'), baseline ? 'Clear comparison' : 'Save reading');
    const host = $('sample-base');
    if (baseline && host.childElementCount) return;
    host.replaceChildren();
    if (!baseline) return;
    const line = (a, b) => {
      const row = document.createElement('div'),
        value = document.createElement('b');
      value.textContent = b;
      row.append(a, value);
      host.append(row);
    };
    const title = document.createElement('strong');
    title.textContent = 'Saved · ' + baseline.name;
    host.append(title);
    const note = document.createElement('p');
    note.textContent = baseline.units;
    host.append(note);
    [
      'Protons above 10 MeV',
      'Protons above 100 MeV',
      'Electrons above 1 MeV',
      'Neutrons above 1 MeV',
    ].forEach((key, i) => {
      line(key, formatFlux(baseline.values[i]));
    });

    if (baseline.dose) {
      const dose = document.createElement('p');
      dose.textContent = baseline.dose + ' · ' + baseline.wall;
      host.append(dose);
    }
  }
  $('sample-pin').onclick = () => {
    if (!current) return;
    baseline = baseline
      ? null
      : {
          ...current,
          dose: $('sample-wall').textContent ? $('sample-reading').textContent : '',
          wall: $('sample-wall').textContent,
        };
    compare();
  };
  const enabled = () => !card.hidden;
  const updateButtons = (on) => {
    for (const b of toggles) b.setAttribute('aria-pressed', String(on));
    app.canvas.classList.toggle('probing', on);
    document.body.classList.toggle('sampling', on);
    card.hidden = !on;
    dock(app.drawer.isOpen());
  };
  function cancel({ keep = false, play = true } = {}) {
    if (!enabled()) return;
    if (app.storm.active || !selected?.model) app.drawer.close();
    updateButtons(false);
    drawer.classList.remove('no-sample');
    if (!keep && !app.drawer.isOpen()) app.clearPin();
    marker.hidden = true;
    leader.hidden = true;
    baseline = current = null;
    $('sample-base').replaceChildren();
    compare();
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
    current = null;
    compare();
    selected = target;
    drawer.classList.add('no-sample');
    if (target?.model) app.dose.invalidate();
    drawer.scrollTop = 0;
    $('sample-flux').hidden = true;
    text($('sample-wall'), '');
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
    $('sample-open').hidden = !target?.model && !app.drawer.isOpen();
    $('sample-iss').hidden = !target?.earth;
    text(
      $('sample-iss'),
      st.focus === 'earth' && (!st.follow || st.follow === app.ISS_KEY) ? 'ISS orbit' : 'Follow ISS',
    );
    if (!target) last = null;
    if (!app.reducedMotion && target) marker.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
    position();
  }
  function dose(total, context) {
    if (!selected?.model) return;
    text($('sample-reading'), total);
    text($('sample-wall'), context);
  }
  function result(ev) {
    if (!selected?.model) return;
    const value = rs.integ('H', 10, 1e5);
    drawer.classList.remove('no-sample');
    const period = ev.on ? 'Storm model' : 'Model estimate';
    const wall = rs.shield ? 'inside ' + rs.shield + ' g/cm² aluminum' : 'no shielding';
    text($('sample-kind'), period);
    const flux = ev.on ? (ev.average ? 'Average particles' : 'Peak particles') : 'Particles';
    text($('sample-units'), flux + ' per cm² per second, ' + wall);
    $('sample-flux').hidden = false;
    const values = [value, rs.integ('H', 100, 1e5), rs.integ('e-', 1, 1e5), rs.integ('n', 1, 1e5)];
    current = { name: selected.name, units: $('sample-units').textContent, values };
    const max = Math.max(...values);
    channels.forEach((id, i) => {
      const node = $('sample-' + id);
      text(node, formatFlux(values[i]));
      node.parentElement.style.setProperty('--share', (max > 0 ? (100 * values[i]) / max : 0) + '%');
    });
    compare();
    const limit = ev.on && selected.au > 1 ? 'Storm protons held at 1 AU level' : selected.note;
    text($('sample-note'), limit);
    if (selected.value == null) {
      if (!baseline && last > 0 && value > 0)
        text(
          $('sample-delta'),
          Number((value / last).toPrecision(3)) + ' times the protons at the last point',
        );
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
    if (on) marker.style.transform = 'translate(' + point.x + 'px,' + point.y + 'px)';
    if (app.drawer.isOpen()) {
      leader.hidden = true;
      return;
    }
    const top = app.storm.active
      ? $('storm-guide').querySelector('header').getBoundingClientRect().bottom + 8
      : Math.max(...['toolbar', 'nav'].map((id) => $(id).getBoundingClientRect().bottom), 0) + 10;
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
    leader.style.transform = marker.style.transform + ' rotate(' + Math.atan2(dy, dx) + 'rad)';
    leader.style.width = Math.hypot(dx, dy) + 'px';
  }
  $('sample-open').onclick = () => {
    app.drawer.toggle();
  };
  $('sample-iss').onclick = () => {
    if (st.focus === 'earth' && (!st.follow || st.follow === app.ISS_KEY))
      return app.sampleOrbit(app.ISS_KEY);
    cancel({ play: false });
    app.interruptFlight();
    app.follow(app.ISS_KEY);
  };
  return {
    enabled,
    dock,
    dose,
    get modeled() {
      return selected?.model;
    },
    get orbit() {
      return selected?.orbit;
    },
    open,
    select,
    cancel,
    position,
    result,
    fail() {
      if (!selected?.model) return;
      drawer.classList.add('no-sample');
      $('sample-flux').hidden = true;
      current = null;
      compare();
      dose('Model unavailable', '');
    },
  };
}
