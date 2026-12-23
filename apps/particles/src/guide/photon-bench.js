import { createDials, readDials } from './activity.js';
import {
  arrivals,
  events,
  exposure,
  lightProperties,
  maskLayout,
  photonField,
  pitch,
  screenRadius,
  standard,
} from './photon-field.js';

const ranges = [
  ['nm', 'Wavelength', 400, 700, 1, 'nm'],
  ['spacing', 'Slit spacing', 30, 120, 1, 'µm'],
  ['rate', 'Beam rate', 1, 500, 1, '/s', 'detections per second'],
  ['distance', 'Distance', 0.6, 2, 0.05, 'm'],
  ['width', 'Slit width', 5, 20, 1, 'µm'],
];
const defaults = { ...standard, nm: 532, rate: 120, path: 'both' };
const targets = [
  {
    settings: { spacing: 80 },
    title: 'Double the band spacing',
    note: 'Aim for 13.30 mm at 532 nm.',
    hint: 'Try moving the slits closer.',
    why: 'Band spacing ≈ λL / d',
  },
  {
    settings: {},
    title: 'Erase the stripes',
    note: 'Keep both slits open.',
    hint: 'Give each path a distinct tag.',
    why: 'Tagged paths add intensities.',
  },
  {
    settings: {},
    title: 'Fire a 3.0 eV photon',
    note: 'Tune the light, then fire once.',
    hint: 'Bluer photons carry more energy.',
    why: 'E = hc / λ ≈ 3.0 eV',
  },
];

export function settingsFrom(params) {
  const result = { ...defaults, ...readDials(ranges, params) };
  const path = params?.get('path');
  if (['upper', 'lower', 'closed', 'marked'].includes(path)) result.path = path;
  return result;
}

export function reached(goal, state, action) {
  if (goal === 0) return state.path === 'both' && state.nm === 532 && Math.abs(pitch(state) - 13.3) < 0.005;
  if (goal === 1) return state.path === 'marked';
  return (
    goal === 2 &&
    action === 'fire' &&
    state.path !== 'closed' &&
    lightProperties(state.nm).energyEV.toFixed(1) === '3.0'
  );
}
function setup(settings, running = false) {
  return {
    ...defaults,
    ...settings,
    running: running && settings.path !== 'closed',
    count: 0,
    seed: 93,
    phase: 0,
    fraction: 0,
    flash: 0,
    pulse: null,
    last: '',
    won: false,
    hint: false,
  };
}
function clear(s) {
  s.pulse = null;
  s.count = s.fraction = s.flash = 0;
  s.seed = (s.seed + 1) >>> 0;
}

function caption(s, goal) {
  if (goal !== null) {
    const target = targets[goal];
    if (s.path === 'closed') return [target.title, 'Open a slit to admit light.'];
    if (s.won) return ['✓ ' + (goal + 1) + ' of ' + targets.length + ' solved', target.why];
    if (goal === 2 && s.last === 'fire')
      return [target.title, s.nm > 413 ? 'Try a shorter wavelength.' : 'Try a longer wavelength.'];
    return [target.title, s.hint ? target.hint : target.note];
  }
  if (s.path === 'closed') return ['Beam blocked', 'Open a slit to admit light.'];
  if (s.pulse !== null)
    return [
      'Photon in flight',
      s.path === 'both' ? 'Both slits shape the probability.' : 'Watch for one detector hit.',
    ];
  if (s.last === 'fire') {
    const [, u] = arrivals(s.nm, s.path === 'both', s, s.seed)[s.count - 1];
    return ['One photon, one hit', 'Detected at y = ' + ((1 - 2 * u) * screenRadius).toFixed(1) + ' mm'];
  }
  if (s.count === events) return ['Exposure complete', 'Start a new run or change a slit.'];
  if (s.last === 'rate') return ['Beam intensity', 'More hits, same energy per hit.'];
  if (s.last === 'nm') return ['E = hc / λ', 'Bluer photons carry more energy.'];
  if (s.last === 'width') return ['Diffraction', 'A narrow slit spreads light out.'];
  if (s.path === 'marked') return ['Which-path tags', 'Distinct polarizations erase bands.'];
  if (s.path !== 'both') return ['Single-slit diffraction', 'Reopen the other slit to compare.'];
  if (s.last === 'distance') return ['Band spacing ≈ λL / d', 'A farther screen spreads bands out.'];
  if (s.last === 'spacing') return ['Band spacing ≈ λL / d', 'Closer slits spread bands apart.'];
  return ['Two-slit interference', 'Drag the slits to move the bands.'];
}
const instructions = [
  'Each dot marks one photon. The curve predicts where hits cluster. Beam rate sets detections per second.',
  'Band spacing ≈ wavelength × distance / slit spacing. Mark paths assigns orthogonal polarizations to the slits, removing interference.',
  'Changing optics clears hits. Motion and brightness are illustrative.',
];

export function photonBench({
  controls,
  actions,
  canvas,
  restore,
  reduce,
  changed,
  complete,
  details,
  announce,
  signal,
}) {
  // Templates are static. Restored numbers and status messages enter as text.
  controls.innerHTML = `
    <div class="apertures" role="group" aria-label="Slits and path markers">
      <button data-path="upper" aria-label="Upper slit open">Upper</button>
      <button data-path="lower" aria-label="Lower slit open">Lower</button>
      <button data-path="marked" title="Give the slits perpendicular polarizations">Mark paths</button>
    </div>
    <div class="dials"></div>
    <div class="settings">
      <button data-optics aria-expanded="false">Geometry</button>
      <button data-reset>Reset</button>
      <button data-help>Details</button>
    </div>`;
  actions.innerHTML = `
    <button data-fire aria-label="Fire one photon">Fire 1</button>
    <button data-stream>Start beam</button>
    <button data-clear aria-label="Clear detector">Clear</button>`;
  const single = actions.querySelector('[data-fire]'),
    stream = actions.querySelector('[data-stream]'),
    erase = actions.querySelector('[data-clear]');
  const paths = controls.querySelectorAll('[data-path]');
  const help = controls.querySelector('[data-help]');
  const geometry = controls.querySelector('[data-optics]');
  const renderDials = createDials(controls.querySelector('.dials'), ranges, adjust);
  let explore = setup(settingsFrom(restore), !reduce.matches && !document.hidden);
  let goal = 0,
    challenge = setup(targets[goal].settings),
    s,
    mode,
    expanded = false;
  const inTask = () => mode === 'challenge';

  function adjust(key, value) {
    if (s[key] === value || (inTask() && s.won)) return;
    if (key !== 'rate') clear(s);
    s[key] = value;
    if (s.path === 'closed') s.running = false;
    update(key);
  }
  function update(action, repaint = true) {
    s.last = action;
    const solved = inTask() && !s.won && reached(goal, s, action);
    if (solved) {
      s.won = true;
      s.running = false;
      if (goal === targets.length - 1) complete();
    }
    sync();
    if (solved) single.focus({ preventScroll: true });
    if (repaint) changed();
  }
  for (const button of paths)
    button.onclick = () => {
      const key = button.dataset.path;
      const both = s.path === 'both' || s.path === 'marked';
      const opposite = key === 'upper' ? 'lower' : 'upper';
      if (key === 'marked') adjust('path', s.path === 'marked' ? 'both' : 'marked');
      else adjust('path', both ? opposite : s.path === key ? 'closed' : s.path === 'closed' ? key : 'both');
    };
  geometry.onclick = () => {
    expanded = !expanded;
    sync();
  };
  controls.querySelector('[data-reset]').onclick = () => {
    expanded = false;
    if (inTask()) s = challenge = setup(targets[goal].settings);
    else s = explore = setup(defaults, !reduce.matches);
    update('reset');
  };
  help.onclick = () => {
    if (!inTask()) return details(instructions);
    s.hint = !s.hint;
    update('hint');
  };
  function nextTask() {
    goal = (goal + 1) % targets.length;
    s = challenge = setup(targets[goal].settings);
    expanded = false;
    update('next');
  }
  function land() {
    s.pulse = null;
    s.count++;
    s.flash = 1;
  }
  single.onclick = () => {
    if (s.won) return nextTask();
    if (s.pulse !== null) return;
    s.running = false;
    if (s.count === events) clear(s);
    if (reduce.matches) {
      land();
      update('fire');
    } else {
      s.flash = 0;
      s.pulse = 0;
      update('pulse');
    }
  };
  stream.onclick = () => {
    if (s.count === events) clear(s);
    s.running = !s.running;
    s.flash = 0;
    update('stream');
  };
  erase.onclick = () => {
    s.running = false;
    clear(s);
    update('clear');
  };
  function sync() {
    const blocked = s.path === 'closed';
    const both = s.path === 'both' || s.path === 'marked';
    for (const button of paths) {
      const path = button.dataset.path;
      const on = s.path === path || (both && path !== 'marked');
      button.setAttribute('aria-pressed', String(on));
      button.disabled = s.won || (path === 'marked' && !both);
    }
    renderDials(
      s,
      (key) => (expanded ? !['nm', 'rate'].includes(key) : !['distance', 'width'].includes(key)),
      (key) => s.won || (key === 'nm' && inTask() && goal === 0),
    );
    geometry.textContent = expanded ? 'Light' : 'Geometry';
    geometry.setAttribute('aria-expanded', String(expanded));
    help.textContent = !inTask() ? 'Details' : s.hint ? 'Goal' : 'Hint';
    help.disabled = s.won;
    const next = goal === targets.length - 1 ? 'Again' : 'Next goal';
    single.textContent = s.won ? next : 'Fire 1';
    single.setAttribute('aria-label', s.won ? next : 'Fire one photon');
    single.classList.toggle('advance', s.won);
    stream.textContent = s.running ? 'Pause beam' : s.count === events ? 'New beam' : 'Start beam';
    stream.disabled = blocked || s.won || s.pulse !== null;
    single.disabled = blocked;
    single.setAttribute('aria-disabled', String(blocked || s.pulse !== null));
    erase.disabled = s.won;
    stream.dataset.on = String(s.running);
    s.caption = caption(s, inTask() ? goal : null);
    s.brightness = 0.31 + (0.69 * Math.log(s.rate)) / Math.log(500);
    const result =
      s.count +
      (s.count === 1 ? ' detection. ' : ' detections. ') +
      s.caption.join('. ') +
      (s.path === 'both' ? ' Band spacing ' + pitch(s).toFixed(2) + ' mm.' : '');
    announce(result);
  }

  // The mask can be dragged on the canvas or operated with the spacing
  // slider. Keep the rest of the drawing available for page scrolling.
  let drag;
  const handle = document.createElement('div');
  handle.className = 'slitHandle';
  handle.setAttribute('aria-hidden', 'true');
  canvas.after(handle);
  signal.addEventListener('abort', () => handle.remove(), { once: true });
  handle.onpointerdown = (e) => {
    if (s.won || e.button !== 0 || drag) return;
    const { mid, scale } = maskLayout(canvas.clientWidth, canvas.clientHeight, s.spacing);
    drag = {
      id: e.pointerId,
      y: e.clientY,
      value: s.spacing,
      scale: Math.max(0.65, scale),
      sign: e.clientY - canvas.getBoundingClientRect().top < mid ? -1 : 1,
    };
    handle.setPointerCapture(e.pointerId);
  };
  handle.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const gap = Math.round(drag.value + (drag.sign * (e.clientY - drag.y)) / drag.scale);
    adjust('spacing', Math.max(30, Math.min(120, gap)));
  };
  handle.onlostpointercapture = () => {
    drag = null;
  };
  return {
    enter(next, watch) {
      drag = null;
      mode = next;
      expanded = false;
      if (watch && !inTask()) {
        // Guided exposures use the calibrated mask and the same hit sequence.
        if (watch.variant) {
          explore = setup({ ...standard, nm: watch.control, path: watch.variant === 2 ? 'both' : 'upper' });
          const { count, rate } = exposure(watch.time);
          explore.count = count;
          explore.rate = Math.max(1, Math.round(rate));
        } else if (watch.control !== explore.nm) {
          clear(explore);
          explore.nm = watch.control;
          explore.last = 'nm';
        }
        explore.running = false;
      }
      s = inTask() ? challenge : explore;
      sync();
    },
    pause() {
      s.running = false;
      if (s.pulse !== null) {
        land();
        update('fire', false);
      }
      s.flash = 0;
      drag = null;
      sync();
    },
    watchSettings() {
      canvas.style.cursor = '';
      return { control: s.nm };
    },
    moving() {
      return s.running || s.pulse !== null || (!reduce.matches && s.flash > 0);
    },
    advance(dt) {
      if (!reduce.matches) s.flash = Math.max(0, s.flash - 2 * dt);
      if (s.pulse !== null) {
        s.pulse += dt / 0.82;
        s.phase += (dt * 2 * Math.PI * 532) / s.nm;
        if (s.pulse >= 1) {
          land();
          // The session clock redraws after this step.
          update('fire', false);
        }
      }
      if (s.running) {
        if (!reduce.matches) s.phase += (dt * 2 * Math.PI * 532) / s.nm;
        s.fraction += dt * s.rate;
        const count = Math.floor(s.fraction);
        s.fraction -= count;
        if (count) {
          s.count = Math.min(events, s.count + count);
          s.flash = reduce.matches ? 0 : 1;
        }
        if (s.count === events) {
          s.running = false;
          sync();
        }
      }
      return this.moving();
    },
    paint(ctx, w, h) {
      const { top, height, barrier } = maskLayout(w, h, s.spacing);
      if (
        handle.offsetHeight !== Math.round(height) ||
        handle.offsetLeft !== Math.round(barrier - 25) ||
        handle.offsetTop !== Math.round(top)
      ) {
        Object.assign(handle.style, { left: barrier - 25 + 'px', top: top + 'px', height: height + 'px' });
      }
      photonField(ctx, w, h, 0, 2, { control: s.nm, bench: s });
      const { energyEV, hz } = lightProperties(s.nm);
      const text =
        s.nm +
        ' nm, ' +
        (hz / 1e12).toFixed(1) +
        ' THz, ' +
        energyEV.toFixed(2) +
        ' eV per photon. ' +
        s.count +
        (s.count === 1 ? ' hit. ' : ' hits. ') +
        (s.running ? s.rate + ' hits per second. ' : '') +
        s.caption.join('. ');
      if (canvas.getAttribute('aria-label') !== text) canvas.setAttribute('aria-label', text);
    },
    write(params) {
      if (inTask()) return;
      for (const key of Object.keys(defaults)) if (s[key] !== defaults[key]) params.set(key, s[key]);
    },
  };
}
