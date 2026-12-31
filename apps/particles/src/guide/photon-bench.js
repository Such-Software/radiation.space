import { focusResult, showFeedback } from './feedback.js';
import { analyzer, dialAngle, dialLayout, photonRates } from './photon-eraser.js';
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
  ['rate', 'Beam rate', 1, 500, 1, 'per second', 'detections per second'],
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
    link: 'polarization',
    title: 'Can the bands vanish?',
    note: 'Rotate the filter at one slit.',
    hint: () => 'Switch one slit to horizontal.',
    why: (s) => 'Both filters are ' + s.axes.upper + '.',
    details: (s) => [
      'Distinguishable means you can tell which slit a photon came through. With crossed filters, only the ' +
        s.horizontal +
        ' slit passes horizontal light. The other passes vertical light.',
      'The detector adds these intensities without interference. Match the filters and the polarization clue disappears. The bands return.',
    ],
  },
  {
    settings: { path: 'marked', angle: 0, displayAngle: 0 },
    name: 'Quantum eraser',
    link: 'eraser',
    dials: [],
    details(s) {
      const rates = photonRates(s.rate);
      return [
        'Each slit sends ' +
          rates.perSlit +
          '. The whole detector averages ' +
          rates.without +
          '. A third polarizer halves this to ' +
          rates.withAnalyzer +
          ' at every angle.',
        'At 0° the analyzer passes one slit’s light. At 45° it passes half from each with the same polarization. Interference redistributes the hits.',
      ];
    },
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

// A second tap on a filter must never skip the observation. The question
// follows the actual filter the learner turned, whichever slit it belongs to.
export function polarize(state, slit, axis) {
  if (!state.axes || state.won || state.identifying || state.axes[slit] === axis) return false;
  state.before = { ...state.axes };
  state.axes[slit] = axis;
  state.path = state.axes.upper === state.axes.lower ? 'both' : 'marked';
  if (state.path === 'marked') {
    state.identifying = true;
    state.horizontal = slit;
  }
  return true;
}

export function identifyPath(state, slit) {
  if (!state.identifying) return;
  state.answer = slit;
  state.identifying = slit !== state.horizontal;
}

const onTarget = (nm) => lightProperties(nm).energyEV.toFixed(1) === '3.0';

export function reached(goal, state, action) {
  if (goal === 0) return state.path === 'both' && state.nm === 532 && Math.abs(pitch(state) - 13.3) < 0.005;
  if (goal === 1)
    return (
      action === 'polarize' && !!state.answer && state.answer === state.horizontal && state.path === 'both'
    );
  if (goal === 2)
    return action === 'check' && state.path === 'marked' && analyzer(state.angle).visibility === 1;
  return goal === 3 && action === 'fire' && state.path !== 'closed' && onTarget(state.nm);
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
function startGoal(goal, rate, horizontalSlit = 'upper') {
  const task = setup({ ...targets[goal].settings, rate });
  if (goal === 1) task.axes = { upper: 'vertical', lower: 'vertical' };
  if (goal === 2) task.horizontalSlit = horizontalSlit;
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
    if (s.angle !== undefined) {
      const { visibility, cross } = analyzer(s.displayAngle);
      const contrast = 'Band contrast · ' + Math.round(visibility * 100) + '%';
      if (s.turn < 1) return [contrast, 'Watch the center change.'];
      if (s.won) return [contrast, cross > 0 ? 'Bright center · Waves add' : 'Dark center · Waves cancel'];
      if (visibility === 1) return [contrast, 'Check your angle.'];
      if (s.hint) return [contrast, 'Try halfway between 0° and 90°.'];
      return [contrast, 'Turn for 100% contrast.'];
    }
    if (s.won)
      return [
        goal === 0 ? 'Band spacing doubled' : goal === 1 ? 'The bands returned' : 'Photon detected',
        target.why(s),
      ];
    if (goal === 0 && !s.hint && ['spacing', 'distance'].includes(s.last))
      return [
        target.title,
        pitch(s) < 13.3 ? 'Too close. Aim for 13.30 mm.' : 'Too far apart. Aim for 13.30 mm.',
      ];
    if (s.identifying) return ['The bands vanished', 'You turned the ' + s.horizontal + ' filter.'];
    if (s.horizontal)
      return [
        'Bring the bands back',
        s.hint ? 'Set both filters to vertical.' : 'Match the filter directions.',
      ];
    if (goal === 3 && s.pulse !== null) return ['Photon in flight', 'Watch for one detector hit.'];
    if (goal === 3 && onTarget(s.nm))
      return ['Ready to fire', lightProperties(s.nm).energyEV.toFixed(2) + ' eV rounds to 3.0 eV.'];
    if (goal === 3 && !s.hint && s.last === 'fire')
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
  if (s.path === 'marked') return ['Which-path tags', 'Each slit has its own polarization.'];
  if (s.path !== 'both') return ['Single-slit diffraction', 'Reopen the other slit to compare.'];
  if (s.last === 'distance') return ['Band spacing ≈ λL / d', 'A farther screen spreads bands out.'];
  if (s.last === 'spacing') return ['Band spacing ≈ λL / d', 'Closer slits spread bands apart.'];
  return ['Two-slit interference', 'Drag the slits to move the bands.'];
}
const instructions = [
  'Each dot marks one photon. The curve predicts where hits cluster. Beam rate sets detections per second.',
  'Band spacing ≈ wavelength × distance / slit spacing. Mark paths gives one slit horizontal polarization and the other vertical. The bands disappear.',
  'Changing optics clears hits. Brightness is illustrative.',
];

function feedbackFor(s, goal) {
  if (s.identifying) {
    if (s.answer)
      return [
        'retry',
        'That filter is vertical',
        'It blocks horizontal light. Find the blue horizontal bar.',
      ];
    return [
      'observe',
      'Distinguishable paths',
      'Measuring a photon’s polarization could tell you which slit it came through.',
    ];
  }
  const heading = s.standalone ? '✓ Bands restored' : '✓ ' + (goal + 1) + ' of ' + targets.length + ' solved';
  if (s.angle !== undefined) {
    const { horizontal, visibility } = analyzer(s.angle);
    const rates = photonRates(s.rate);
    if (s.won)
      return [
        'correct',
        heading,
        s.flipped
          ? 'Turning 90° swaps bright and dark bands. The total rate stays the same.'
          : 'Both paths now share one polarization. The slit clue disappears and bands return.',
      ];
    if (s.last === 'check')
      return [
        'retry',
        visibility === 0 ? 'Only one slit contributes' : 'Unequal contributions',
        'Find an angle that passes half the light from each slit.',
      ];
    if (visibility === 1)
      return [
        'observe',
        'Half from each slit',
        'Sharp bands appear. The total stays at ' + rates.withAnalyzer + '.',
      ];
    if (visibility === 0) {
      const slit = horizontal === 1 ? s.horizontalSlit : s.horizontalSlit === 'upper' ? 'lower' : 'upper';
      return [
        'observe',
        'Each slit · ' + rates.perSlit,
        'The analyzer passes only the ' +
          slit +
          ' slit’s ' +
          (horizontal === 1 ? 'horizontal' : 'vertical') +
          ' light.',
      ];
    }
    const upper = Math.round(100 * (s.horizontalSlit === 'upper' ? horizontal : 1 - horizontal));
    return [
      'observe',
      'Upper ' + upper + '% · Lower ' + (100 - upper) + '%',
      'The pattern changes. The total stays at ' + rates.withAnalyzer + '.',
    ];
  }
  if (s.won) {
    if (goal === 0)
      return [
        'correct',
        heading,
        s.distance === 1
          ? 'Halving the slit spacing to 40 µm doubled the distance between bright bands.'
          : s.spacing === 80
            ? 'Moving the screen twice as far away doubled the spacing between bands.'
            : 'You doubled the ratio of screen distance to slit spacing. The bands spread apart.',
      ];
    if (goal === 1)
      return ['correct', heading, 'Both slits pass the same polarization. The waves interfere again.'];
    return [
      'correct',
      heading,
      'Shorter wavelengths carry more energy. Your ' +
        s.nm +
        ' nm photon delivered ' +
        lightProperties(s.nm).energyEV.toFixed(2) +
        ' eV.',
    ];
  }
  if (s.horizontal)
    return [
      'correct',
      'Correct · ' + s.horizontal + ' slit',
      'Only the ' + s.horizontal + ' slit passes horizontal light.',
    ];
  if (goal === 3 && s.last === 'fire')
    return [
      'retry',
      'You fired at ' + s.nm + ' nm',
      lightProperties(s.nm).energyEV.toFixed(2) +
        ' eV is too ' +
        (s.nm > 413
          ? 'low. A shorter wavelength raises the energy.'
          : 'high. A longer wavelength lowers the energy.'),
    ];
  return null;
}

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
    <div class="apertures rs-seg" role="group" aria-label="Slits and path markers">
      <button data-path="upper" aria-label="Upper slit open">Upper</button>
      <button data-path="lower" aria-label="Lower slit open">Lower</button>
      <button data-path="marked" title="Give the slits perpendicular polarizations">Mark paths</button>
    </div>
    <div id="benchFeedback" tabindex="-1" hidden></div>
    <div class="pathQuestion" role="group" aria-labelledby="pathQuestion" hidden>
      <strong id="pathQuestion">Which slit passes horizontal light?</strong>
      <button class="rs-btn" data-identify="upper">Upper slit</button>
      <button class="rs-btn" data-identify="lower">Lower slit</button>
    </div>
    <div class="polarizers" hidden>
      <strong>Polarization</strong>
      <div role="group" aria-label="Upper slit polarization">
        <span>Upper slit</span>
        <div class="rs-seg">
          <button data-slit="upper" data-axis="vertical">Vertical</button>
          <button data-slit="upper" data-axis="horizontal">Horizontal</button>
        </div>
      </div>
      <div role="group" aria-label="Lower slit polarization">
        <span>Lower slit</span>
        <div class="rs-seg">
          <button data-slit="lower" data-axis="vertical">Vertical</button>
          <button data-slit="lower" data-axis="horizontal">Horizontal</button>
        </div>
      </div>
      <span data-observation></span>
    </div>
    <div class="dials"></div>
    <div class="dials analyzer" hidden></div>
    <button class="rs-btn" data-flip hidden>Rotate 90°</button>
    <div class="settings">
      <span data-progress hidden></span>
      <button class="rs-btn rs-btn--quiet" data-optics aria-expanded="false">Geometry</button>
      <button class="rs-btn rs-btn--quiet" data-reset>Reset</button>
      <button class="rs-btn rs-btn--quiet" data-help>Details</button>
    </div>`;
  actions.innerHTML = `
    <button class="rs-btn" data-fire aria-label="Fire one photon">Fire one</button>
    <button class="rs-btn" data-stream>Start beam</button>
    <button class="rs-btn" data-clear aria-label="Clear detector">Clear</button>
    <button class="rs-btn" data-check hidden>Check angle</button>
    <button class="rs-btn" data-advance hidden></button>`;
  const single = actions.querySelector('[data-fire]'),
    stream = actions.querySelector('[data-stream]'),
    erase = actions.querySelector('[data-clear]');
  const advance = actions.querySelector('[data-advance]');
  const progress = controls.querySelector('[data-progress]');
  const apertures = controls.querySelector('.apertures');
  const polarizers = controls.querySelector('.polarizers');
  const observation = controls.querySelector('[data-observation]');
  const axes = controls.querySelectorAll('[data-axis]');
  const pathQuestion = controls.querySelector('.pathQuestion');
  const feedback = controls.querySelector('#benchFeedback');
  const dials = controls.querySelector('.dials');
  const paths = controls.querySelectorAll('[data-path]');
  const help = controls.querySelector('[data-help]');
  const geometry = controls.querySelector('[data-optics]');
  const renderDials = createDials(dials, ranges, adjust);
  const angleControl = controls.querySelector('.analyzer');
  const flip = controls.querySelector('[data-flip]');
  const check = actions.querySelector('[data-check]');
  const renderAngle = createDials(
    angleControl,
    [['angle', 'Analyzer', 0, 180, 5, '°', 'degrees']],
    (_, value) => turnDial(value),
  );
  let explore = setup(settingsFrom(restore), !reduce.matches && !document.hidden);
  // A shared filter experiment skips spacing without awarding the full set.
  const shortcut = restore?.get('mode') === 'challenge' ? restore.get('goal') : null;
  let goal = shortcut
      ? Math.max(
          0,
          targets.findIndex((t) => t.link === shortcut),
        )
      : 0,
    standalone = goal !== 0,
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
    if (repaint) changed();
    if (
      solved ||
      action === 'check' ||
      action === 'polarize' ||
      action === 'identify' ||
      (inTask() && goal === 3 && action === 'fire')
    )
      focusResult(feedback);
  }
  for (const button of axes)
    button.onclick = () => {
      const { slit, axis } = button.dataset;
      if (!polarize(s, slit, axis)) return;
      clear(s);
      s.turn = reduce.matches ? 1 : 0;
      s.hint = false;
      update('polarize');
    };
  for (const button of controls.querySelectorAll('[data-identify]'))
    button.onclick = () => {
      identifyPath(s, button.dataset.identify);
      update('identify');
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
    if (inTask()) s = challenge = startGoal(goal, s.rate, s.horizontalSlit);
    else s = explore = setup({ ...defaults, rate: s.rate }, s.running && !reduce.matches);
    update('reset');
  };
  help.onclick = () => {
    if (!inTask()) return details(instructions);
    if (s.won || s.identifying) return details(targets[goal].details(s), targets[goal].name);
    s.hint = !s.hint;
    update('hint');
  };
  function turnDial(angle) {
    if (s.angle === undefined || s.won || s.angle === angle) return;
    s.angle = s.displayAngle = angle;
    s.hint = false;
    update('angle');
  }
  check.onclick = () => update('check');
  flip.onclick = () => {
    if (s.turn < 1) return;
    s.angle = (s.angle + 90) % 180;
    s.flipped = true;
    s.turn = reduce.matches ? 1 : 0;
    if (s.turn === 1) s.displayAngle = s.angle;
    update('flip');
  };
  advance.onclick = () => {
    if (!s.won) return;
    if (standalone && goal === 2) {
      goal = 0;
      standalone = false;
    } else goal = (goal + 1) % targets.length;
    s = challenge = startGoal(goal, s.rate, s.horizontal);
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
    const eraser = s.angle !== undefined;
    s.standalone = standalone;
    const energyGoal = inTask() && goal === 3;
    apertures.hidden = geometry.hidden = inTask();
    progress.hidden = !inTask() || s.won;
    progress.textContent = standalone
      ? eraser
        ? 'Eraser'
        : 'Filters'
      : 'Goal ' + (goal + 1) + '/' + targets.length;
    const finding = task && feedbackFor(s, goal);
    feedback.hidden = !finding;
    if (finding) showFeedback(feedback, ...finding);
    pathQuestion.hidden = !s.identifying;
    polarizers.hidden = !s.axes || s.identifying || s.won;
    dials.hidden = s.won || !!s.horizontal || eraser;
    angleControl.hidden = !eraser || s.won;
    if (eraser)
      renderAngle(
        s,
        () => true,
        () => s.won,
      );
    check.hidden = !eraser || s.won;
    flip.hidden = !eraser || !s.won;
    if (s.axes) {
      for (const button of axes) {
        const { slit, axis } = button.dataset;
        button.setAttribute('aria-pressed', String(s.axes[slit] === axis));
        button.disabled = s.won || !!s.identifying;
      }
      observation.hidden = !!s.horizontal;
      observation.textContent =
        s.path === 'marked' ? 'Polarization reveals the slit.' : 'Both filters pass the same polarization.';
    }
    s.adjustable = !s.won && (!task || task.dials.includes('spacing'));
    s.preview = !!task && !energyGoal;
    s.compare = !!s.horizontal || (inTask() && goal === 0 && s.won);
    miniHandle.hidden = !eraser || s.won;
    handle.hidden = !s.adjustable && miniHandle.hidden;
    handle.classList.toggle('dialHandle', eraser);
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
    const why = s.won || s.identifying;
    help.textContent = !task ? 'Details' : why ? 'Why?' : s.hint ? 'Goal' : 'Hint';
    help.setAttribute('aria-haspopup', !task || why ? 'dialog' : 'false');
    advance.hidden = !s.won;
    advance.textContent =
      standalone && eraser
        ? 'Start challenges'
        : goal === targets.length - 1
          ? 'Play again'
          : 'Next goal · ' + targets[goal + 1].name;
    advance.classList.toggle('restart', energyGoal);
    actions.hidden = !!s.horizontal && !s.won;
    single.hidden = s.won || eraser;
    single.textContent = energyGoal ? 'Fire one photon' : 'Fire one';
    stream.hidden = erase.hidden = s.won || energyGoal || eraser;
    actions.classList.toggle('solo', stream.hidden);
    stream.textContent = s.running ? 'Pause beam' : s.count === events ? 'New beam' : 'Start beam';
    stream.disabled = blocked || s.won || s.pulse !== null;
    single.disabled = blocked;
    single.setAttribute('aria-disabled', String(blocked || s.pulse !== null));
    erase.disabled = s.won;
    stream.dataset.on = String(s.running);
    s.caption = caption(s, inTask() ? goal : null);
    s.brightness = 0.31 + (0.69 * Math.log(s.rate)) / Math.log(500);
    if (eraser) {
      const finalCaption = s.turn < 1 ? caption({ ...s, turn: 1, displayAngle: s.angle }, goal) : s.caption;
      s.description =
        progress.textContent +
        '. ' +
        finding.slice(1).join('. ') +
        ' A laser illuminates two slits. The ' +
        s.horizontalSlit +
        ' filter is horizontal and the other vertical. The analyzer rotates between the slits and the detector. Average hits per second across the whole detector without the analyzer, ' +
        s.rate +
        '. With the analyzer at ' +
        s.angle +
        ' degrees, ' +
        s.rate / 2 +
        '. ' +
        finalCaption.join('. ');
      announce(s.description);
      return;
    }
    const result =
      (task ? progress.textContent + '. ' : '') +
      (s.preview && !s.running && !s.count && s.pulse === null
        ? s.path === 'marked'
          ? 'Prediction, one broad peak. '
          : 'Prediction, bright and dark bands. '
        : '') +
      (s.axes && !s.horizontal ? observation.textContent + ' ' : '') +
      (finding ? finding.slice(1).join('. ') + ' ' : '') +
      (s.identifying ? 'Which slit passes horizontal light? ' : '') +
      s.count +
      (s.count === 1 ? ' detection. ' : ' detections. ') +
      s.caption.join('. ') +
      (s.path === 'both' ? ' Band spacing ' + pitch(s).toFixed(2) + ' mm.' : '');
    announce(result);
  }

  // Both views of the analyzer and the mask have slider equivalents.
  // Keep the rest of the drawing available for page scrolling.
  let drag;
  const handle = document.createElement('div');
  handle.className = 'slitHandle';
  handle.setAttribute('aria-hidden', 'true');
  const miniHandle = handle.cloneNode();
  miniHandle.className = 'miniAnalyzer';
  canvas.after(handle, miniHandle);
  signal.addEventListener(
    'abort',
    () => {
      handle.remove();
      miniHandle.remove();
    },
    { once: true },
  );
  function placeDial(node, { x, y, radius }) {
    const r = Math.max(radius, 24);
    Object.assign(node.style, {
      left: x - r + 'px',
      top: y - r + 'px',
      width: 2 * r + 'px',
      height: 2 * r + 'px',
    });
  }
  function rotate(e) {
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - box.left - box.width / 2,
      dy = e.clientY - box.top - box.height / 2;
    if (Math.hypot(dx, dy) > box.width * 0.08) turnDial(dialAngle(dx, dy));
  }
  handle.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return;
    if (s.angle !== undefined) {
      drag = { id: e.pointerId, dial: true };
      e.currentTarget.setPointerCapture(e.pointerId);
      rotate(e);
      return;
    }
    if (!s.adjustable) return;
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
    if (drag.dial) return rotate(e);
    const gap = Math.round(drag.value + (drag.sign * (e.clientY - drag.y)) / drag.scale);
    adjust('spacing', Math.max(30, Math.min(120, gap)));
  };
  handle.onlostpointercapture = () => {
    drag = null;
  };
  miniHandle.onpointerdown = handle.onpointerdown;
  miniHandle.onpointermove = handle.onpointermove;
  miniHandle.onlostpointercapture = handle.onlostpointercapture;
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
      if (reduce.matches && s.turn < 1) {
        s.turn = 1;
        if (s.flipped) s.displayAngle = s.angle;
      }
      sync();
    },
    pause() {
      s.running = false;
      if (s.pulse !== null) {
        land();
        update('fire', false);
      }
      s.flash = 0;
      if (s.before || s.flipped) s.turn = 1;
      if (s.flipped) s.displayAngle = s.angle;
      drag = null;
      sync();
    },
    watchSettings() {
      canvas.style.cursor = '';
      return { control: s.nm };
    },
    moving() {
      return s.running || s.pulse !== null || (!reduce.matches && (s.flash > 0 || s.turn < 1));
    },
    advance(dt) {
      if (s.turn < 1) {
        s.turn = reduce.matches ? 1 : Math.min(1, s.turn + dt / 1.8);
        if (s.flipped) {
          const u = s.turn * s.turn * (3 - 2 * s.turn);
          s.displayAngle = s.angle + (s.angle === 45 ? 90 : -90) * (1 - u);
          s.caption = caption(s, goal);
        }
      }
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
      if (s.angle !== undefined) {
        if (!handle.hidden) {
          const layout = dialLayout(w, h);
          placeDial(handle, layout);
          placeDial(miniHandle, layout.mini);
        }
        photonField(ctx, w, h, 0, 2, { control: s.nm, bench: s });
        if (canvas.getAttribute('aria-label') !== s.description)
          canvas.setAttribute('aria-label', s.description);
        return;
      }
      const { top, height, barrier } = maskLayout(w, h, s.spacing);
      if (
        !handle.hidden &&
        (handle.style.width ||
          handle.offsetHeight !== Math.round(height) ||
          handle.offsetLeft !== Math.round(barrier - 25) ||
          handle.offsetTop !== Math.round(top))
      ) {
        Object.assign(handle.style, {
          width: '',
          left: barrier - 25 + 'px',
          top: top + 'px',
          height: height + 'px',
        });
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
        (s.won && !standalone ? goal + 1 + ' of ' + targets.length + ' solved. ' : '') +
        s.caption.join('. ');
      if (canvas.getAttribute('aria-label') !== text) canvas.setAttribute('aria-label', text);
    },
    write(params) {
      if (inTask()) {
        if (standalone) params.set('goal', targets[goal].link);
        if (s.rate !== defaults.rate) params.set('rate', s.rate);
        return;
      }
      for (const key of Object.keys(defaults)) if (s[key] !== defaults[key]) params.set(key, s[key]);
    },
  };
}
