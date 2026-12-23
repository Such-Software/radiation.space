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
  ['distance', 'Distance', 0.6, 2, 0.05, 'm'],
  ['rate', 'Beam rate', 1, 500, 1, '/s', 'detections per second'],
  ['width', 'Slit width', 5, 20, 1, 'µm'],
];
const defaults = { ...standard, nm: 532, rate: 30, path: 'both' };
const targets = [
  {
    name: 'Band spacing',
    settings: { spacing: 80 },
    dials: ['spacing', 'distance', 'rate'],
    title: 'Double the band spacing',
    note: 'Aim for 13.30 mm at 532 nm.',
    hint: (s) =>
      s.distance < 0.75
        ? 'Set distance to 1.00 m first.'
        : 'Try a slit spacing of ' + Math.round(s.distance * 40) + ' µm.',
    why(s) {
      if (s.distance === 1) return 'Half the slit gap, twice the spacing.';
      if (s.spacing === 80) return 'Double distance, double spacing.';
      return 'Band spacing ≈ λL / d';
    },
    details: (s) => [
      'The bright bands are about λL/d apart. Here λ is wavelength, L is screen distance and d is slit spacing.',
      'At 532 nm, your ' +
        s.spacing +
        ' µm slit spacing and ' +
        s.distance.toFixed(2) +
        ' m distance give 13.30 mm between bands, up from 6.65 mm.',
    ],
  },
  {
    settings: {},
    dials: ['rate'],
    name: 'Polarization',
    title: 'Can the bands vanish?',
    note: 'Rotate the filter at one slit.',
    hint: () => 'Switch one slit to horizontal.',
    why: () => 'The paths interfere again.',
    details: () => [
      'With one vertical and one horizontal filter, polarization can tell you which slit the photon passed through. The bands disappear even if nobody reads that information.',
      'Matching the filters removes that clue. The waves interfere again. This model holds the detection rate fixed for comparison.',
    ],
  },
  {
    settings: {},
    name: 'Photon energy',
    dials: ['nm'],
    title: 'Fire a 3.0 eV photon',
    note: 'Round the energy to 0.1 eV.',
    hint: () => 'Try violet light near 413 nm.',
    why: () => 'E = hc / λ ≈ 3.0 eV',
    details: (s) => [
      'Each photon carries E = hc/λ. Planck’s constant h times the speed of light c is about 1,240 eV·nm.',
      'At ' +
        s.nm +
        ' nm, that gives ' +
        lightProperties(s.nm).energyEV.toFixed(2) +
        ' eV per photon. Shorter wavelengths give each photon more energy. Raising the rate sends more photons.',
    ],
  },
];

export function settingsFrom(params) {
  const result = { ...defaults, ...readDials(ranges, params) };
  const path = params?.get('path');
  if (['upper', 'lower', 'closed', 'marked'].includes(path)) result.path = path;
  return result;
}

// The second goal needs both observations. Only a deliberate change of
// polarization can complete it, even if the two slits start out matched.
export function polarize(state, slit, axis) {
  state.axes[slit] = axis;
  state.path = state.axes.upper === state.axes.lower ? 'both' : 'marked';
  if (state.path === 'marked') state.sawContrastLoss = true;
}

const onTarget = (nm) => lightProperties(nm).energyEV.toFixed(1) === '3.0';

export function reached(goal, state, action) {
  if (goal === 0) return state.path === 'both' && state.nm === 532 && Math.abs(pitch(state) - 13.3) < 0.005;
  if (goal === 1) return action === 'polarize' && state.sawContrastLoss === true && state.path === 'both';
  return goal === 2 && action === 'fire' && state.path !== 'closed' && onTarget(state.nm);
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
function startGoal(goal, rate) {
  const task = setup({ ...targets[goal].settings, rate });
  if (goal === 1) task.axes = { upper: 'vertical', lower: 'vertical' };
  return task;
}

function clear(s) {
  s.pulse = null;
  s.count = s.fraction = s.flash = 0;
  s.seed = (s.seed + 1) >>> 0;
}

function caption(s, goal) {
  if (goal !== null) {
    const target = targets[goal];
    if (s.won) return ['✓ ' + (goal + 1) + ' of ' + targets.length + ' solved', target.why(s)];
    if (goal === 0 && !s.hint && ['spacing', 'distance'].includes(s.last))
      return [
        target.title,
        pitch(s) < 13.3 ? 'Too close. Aim for 13.30 mm.' : 'Too far apart. Aim for 13.30 mm.',
      ];
    if (goal === 1 && s.path === 'marked')
      return [
        'The bands vanished',
        s.hint ? 'Set both slits to vertical.' : 'Match both filters to restore them.',
      ];
    if (goal === 2 && s.pulse !== null) return ['Photon in flight', 'Watch for one detector hit.'];
    if (goal === 2 && onTarget(s.nm))
      return ['Ready to fire', lightProperties(s.nm).energyEV.toFixed(2) + ' eV rounds to 3.0 eV.'];
    if (goal === 2 && !s.hint && s.last === 'fire')
      return [target.title, s.nm > 413 ? 'Try a shorter wavelength.' : 'Try a longer wavelength.'];
    return [target.title, s.hint ? target.hint(s) : target.note];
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
    <div class="polarizers" hidden>
      <strong>Polarization</strong>
      <div role="group" aria-label="Upper slit polarization">
        <span>Upper slit</span>
        <button data-slit="upper" data-axis="vertical">Vertical</button>
        <button data-slit="upper" data-axis="horizontal">Horizontal</button>
      </div>
      <div role="group" aria-label="Lower slit polarization">
        <span>Lower slit</span>
        <button data-slit="lower" data-axis="vertical">Vertical</button>
        <button data-slit="lower" data-axis="horizontal">Horizontal</button>
      </div>
      <span data-observation></span>
    </div>
    <div class="dials"></div>
    <div class="settings">
      <span data-progress hidden></span>
      <button data-optics aria-expanded="false">Geometry</button>
      <button data-reset>Reset</button>
      <button data-help>Details</button>
    </div>`;
  actions.innerHTML = `
    <button data-fire aria-label="Fire one photon">Fire 1</button>
    <button data-stream>Start beam</button>
    <button data-clear aria-label="Clear detector">Clear</button>
    <button data-advance hidden></button>`;
  const single = actions.querySelector('[data-fire]'),
    stream = actions.querySelector('[data-stream]'),
    erase = actions.querySelector('[data-clear]');
  const advance = actions.querySelector('[data-advance]');
  const progress = controls.querySelector('[data-progress]');
  const apertures = controls.querySelector('.apertures');
  const polarizers = controls.querySelector('.polarizers');
  const observation = controls.querySelector('[data-observation]');
  const axes = controls.querySelectorAll('[data-axis]');
  const paths = controls.querySelectorAll('[data-path]');
  const help = controls.querySelector('[data-help]');
  const geometry = controls.querySelector('[data-optics]');
  const renderDials = createDials(controls.querySelector('.dials'), ranges, adjust);
  let explore = setup(settingsFrom(restore), !reduce.matches && !document.hidden);
  let goal = 0,
    challenge = startGoal(goal, explore.rate),
    s,
    mode,
    expanded = false;
  const inTask = () => mode === 'challenge';

  function adjust(key, value) {
    if (s[key] === value || (inTask() && s.won)) return;
    if (inTask() && !targets[goal].dials.includes(key)) return;
    if (key === 'rate') {
      explore.rate = challenge.rate = value;
    } else {
      clear(s);
      s[key] = value;
    }
    if (s.path === 'closed') s.running = false;
    update(key);
  }
  function update(action, repaint = true) {
    s.last = action;
    // Leave the new prediction visible until the learner starts a trial.
    if (inTask() && ['spacing', 'distance', 'polarize'].includes(action)) s.running = false;
    const solved = inTask() && !s.won && reached(goal, s, action);
    if (solved) {
      s.won = true;
      s.running = false;
      if (goal === targets.length - 1) complete();
    }
    sync();
    if (solved) advance.focus({ preventScroll: true });
    if (repaint) changed();
  }
  for (const button of axes)
    button.onclick = () => {
      const { slit, axis } = button.dataset;
      if (!s.axes || s.axes[slit] === axis) return;
      clear(s);
      polarize(s, slit, axis);
      s.hint = false;
      update('polarize');
    };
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
    if (inTask()) s = challenge = startGoal(goal, s.rate);
    else s = explore = setup({ ...defaults, rate: s.rate }, s.running && !reduce.matches);
    update('reset');
  };
  help.onclick = () => {
    if (!inTask()) return details(instructions);
    if (s.won) return details(targets[goal].details(s), targets[goal].name);
    s.hint = !s.hint;
    update('hint');
  };
  advance.onclick = () => {
    if (!s.won) return;
    goal = (goal + 1) % targets.length;
    s = challenge = startGoal(goal, s.rate);
    update('next');
    controls
      .querySelector(s.axes ? '[data-axis=horizontal]' : '.dials label:not([hidden]) input')
      .focus({ preventScroll: true });
  };
  function land() {
    s.pulse = null;
    s.count++;
    s.flash = 1;
  }
  single.onclick = () => {
    if (s.won || s.pulse !== null) return;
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
    const task = inTask() ? targets[goal] : null;
    const blocked = s.path === 'closed';
    const energyGoal = inTask() && goal === 2;
    apertures.hidden = geometry.hidden = inTask();
    progress.hidden = !inTask();
    progress.textContent = 'Goal ' + (goal + 1) + '/' + targets.length;
    polarizers.hidden = !s.axes;
    if (s.axes) {
      for (const button of axes) {
        const { slit, axis } = button.dataset;
        button.setAttribute('aria-pressed', String(s.axes[slit] === axis));
        button.disabled = s.won;
      }
      observation.textContent =
        s.path === 'marked' ? 'Polarization reveals the slit.' : 'Both filters pass the same polarization.';
    }
    s.adjustable = !s.won && (!task || task.dials.includes('spacing'));
    s.preview = !!task && !energyGoal;
    handle.hidden = !s.adjustable;
    const both = s.path === 'both' || s.path === 'marked';
    for (const button of paths) {
      const path = button.dataset.path;
      const on = s.path === path || (both && path !== 'marked');
      button.setAttribute('aria-pressed', String(on));
      button.disabled = s.won || (path === 'marked' && !both);
    }
    renderDials(
      s,
      (key) =>
        task
          ? task.dials.includes(key)
          : expanded
            ? !['nm', 'rate'].includes(key)
            : !['distance', 'width'].includes(key),
      () => s.won,
    );
    geometry.textContent = expanded ? 'Light' : 'Geometry';
    geometry.setAttribute('aria-expanded', String(expanded));
    help.textContent = !task ? 'Details' : s.won ? 'Why?' : s.hint ? 'Goal' : 'Hint';
    help.setAttribute('aria-haspopup', !task || s.won ? 'dialog' : 'false');
    advance.hidden = !s.won;
    advance.textContent =
      goal === targets.length - 1 ? 'Play again' : 'Next goal · ' + targets[goal + 1].name;
    advance.classList.toggle('restart', energyGoal);
    single.hidden = s.won;
    single.textContent = energyGoal ? 'Fire one photon' : 'Fire 1';
    stream.hidden = erase.hidden = s.won || energyGoal;
    actions.classList.toggle('solo', stream.hidden);
    stream.textContent = s.running ? 'Pause beam' : s.count === events ? 'New beam' : 'Start beam';
    stream.disabled = blocked || s.won || s.pulse !== null;
    single.disabled = blocked;
    single.setAttribute('aria-disabled', String(blocked || s.pulse !== null));
    erase.disabled = s.won;
    stream.dataset.on = String(s.running);
    s.caption = caption(s, inTask() ? goal : null);
    s.brightness = 0.31 + (0.69 * Math.log(s.rate)) / Math.log(500);
    const result =
      (task ? progress.textContent + '. ' : '') +
      (s.preview && !s.running && !s.count && s.pulse === null
        ? s.path === 'marked'
          ? 'Prediction, one broad peak. '
          : 'Prediction, bright and dark bands. '
        : '') +
      (s.axes ? observation.textContent + ' ' : '') +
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
    if (!s.adjustable || e.button !== 0 || drag) return;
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
        !handle.hidden &&
        (handle.offsetHeight !== Math.round(height) ||
          handle.offsetLeft !== Math.round(barrier - 25) ||
          handle.offsetTop !== Math.round(top))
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
        (s.running ? s.rate + (s.rate === 1 ? ' hit per second. ' : ' hits per second. ') : '') +
        s.caption.join('. ');
      if (canvas.getAttribute('aria-label') !== text) canvas.setAttribute('aria-label', text);
    },
    write(params) {
      if (inTask()) {
        if (s.rate !== defaults.rate) params.set('rate', s.rate);
        return;
      }
      for (const key of Object.keys(defaults)) if (s[key] !== defaults[key]) params.set(key, s[key]);
    },
  };
}
