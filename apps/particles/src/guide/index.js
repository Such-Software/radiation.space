import { focusResult } from './feedback.js';
import { activitySession } from './activity.js';
import { decayEnergy, energyCaption, energy } from './decay-energy.js';
import {
  configuration,
  familyColors,
  orbitals,
  orbitalSelection,
  drawOrbitals,
  orbitalIcon,
} from './orbitals.js';
import { drawDecay, decayCaption, decayDuration, decayPhase, decayExplanation, flight } from './decay.js';
import { elements, isotopes, transitions, openPicker } from './nuclides.js';
import { atomStage, tourStep } from './timeline.js';
import { recordSymbols } from './readout.js';
import { forward, quizBox, quizState, stepName } from './quiz.js';
import { rich, unitsHere, write } from './words.js';
import { highlightElectrons, ionCharge } from './helium.js';
import { nucleusModel } from './nucleus.js';
import { nuclearProfile } from './woods-saxon.js';
import { anatomy, tasks, retryHint, chargeFor, species, composition } from './investigate.js';
import { energyBudget, scattering } from './energy.js';
import { photoemission } from './sodium.js';
import { wafer, probePosition } from './wafer.js';
import { response } from '../sweep.js';
import { inspect } from './view.js';
import { water, waterReading } from './water.js';
import { emblem } from './tiles.js';
import { radiation, spectrum, spectrumReading } from './radiation.js';
import { matter, plasma } from './matter.js';
import { light } from './light.js';
import { ions } from './ions.js';
import { course, promises, progress, resumeAt, stageOf } from './course.js';
const $ = (id) => document.getElementById(id);
const icon = (path) => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>';
const paths = [
  'M12 8a4 4 0 1 0 .01 0M4 5Q12 -1 20 5M4 19Q12 25 20 19M4 5a2 2 0 1 0 .01 0',
  'M1 12Q4 -6 8 12T15 12T23 12',
  'M1 12h21M15 5l7 7-7 7M3 6h6M3 18h6',
  'M12 6a6 6 0 1 0 .01 0M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2',
];
export const chapters = [
  ['Matter', [matter[0], matter[1], radiation]],
  // Light climbs in photon energy, so the ionization threshold sits between
  // ultraviolet and X-rays, after photons have been introduced.
  ['Light', [light[0], spectrum, ...light.slice(1, 4), matter[2], ...light.slice(4), wafer]],
  ['Ion beams', [...ions.slice(0, 4), water, ions[4]]],
  ['Space plasma', plasma],
];
export const lessons = chapters.flatMap(([name, items], group) =>
  items.map((item, i) => ({ ...item, refs: [...item.refs, ...course[item.id].refs], group, name, i })),
);
const experiments = [
  ['Compton scattering', '?id=gamma&mode=compton', 1],
  ['Photoelectric effect', '?id=xray&mode=photo', 1],
  ['Pair production', '?id=gamma&mode=pair', 1],
  ['Magnetic deflection', '?id=proton&mode=field', 2],
  ['Silicon crystal', '?id=alpha&mode=lattice', 0],
  ['Silicon lab', '../silicon/', 0],
  ['Collision lab', '../lab/', 2],
  ['Space Station wall', '../collisions/?scene=wall&particle=Fe56', 2],
  ['Air shower', '../collisions/?scene=atmosphere', 3],
  ['Spectrum explorer', '../explorer/', 3],
  ['Silicon sweep', '?lesson=silicon', 1],
  ['Compare beams in water', '?lesson=water', 2],
  ['Trace solar particles', '?lesson=sun&v=2', 3],
];
const offline = globalThis.location?.protocol === 'file:';
const el = (tag, text = '', cls = '') => {
  const a = document.createElement(tag);
  a.textContent = text;
  a.className = cls;
  return a;
};
/** A paragraph whose units explain themselves. */
const para = (text) => {
  const p = document.createElement('p');
  p.append(...rich(text));
  return p;
};
function panel(title) {
  $('atlasTitle').textContent = title;
  const host = $('pages');
  host.replaceChildren();
  if (!$('atlas').open) $('atlas').showModal();
  $('atlasTitle').focus({ preventScroll: true });
  $('atlas').scrollTop = 0;
  return host;
}
function moreLink(host, title, fn) {
  const a = el('button', title, 'rs-btn rs-btn--quiet');
  a.onclick = fn;
  host.append(a);
}
function addLab(host, [name, href, group]) {
  if (offline && !href.startsWith('?')) return;
  const a = el('a', '', 'route');
  a.href = href;
  a.append(emblem(href.startsWith('?lesson=') ? chapters[group][0] : name));
  a.append(el('span', name));
  host.append(a);
}
function labs() {
  const host = panel('Experiments');
  const grid = el('div', '', 'routes');
  host.append(grid);
  for (const entry of experiments) addLab(grid, entry);
}
function lessonLinks(list, items, current, go, solved) {
  for (const item of items) {
    const j = lessons.findIndex((x) => x.id === item.id);
    const link = el('a', '', 'route');
    link.href = '?lesson=' + item.id;
    if (j === current) link.setAttribute('aria-current', 'page');
    link.append(el('span', String(j + 1), 'ordinal'), el('span', item.title));
    if (solved.has(item.id)) {
      const tick = el('span', '✓', 'completed');
      tick.setAttribute('aria-label', 'Quiz completed');
      link.append(tick);
    }
    if (go)
      link.onclick = (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        $('atlas').close();
        if (current !== j) go(j);
      };
    list.append(link);
  }
}

function contents(current, go, solved) {
  const host = panel('All lessons');
  const list = el('nav', '', 'contents');
  list.setAttribute('aria-label', 'Table of contents');
  for (const [i, [name, items]] of chapters.entries()) {
    const group = el('section');
    const heading = el('h3');
    heading.innerHTML = icon(paths[i]);
    heading.append(name);
    group.append(heading);
    lessonLinks(group, items, current, go, solved);
    list.append(group);
  }
  host.append(list);
  const active = list.querySelector('[aria-current]');
  const offset = active.getBoundingClientRect().top - list.getBoundingClientRect().top;
  if (offset + active.offsetHeight > list.clientHeight) list.scrollTop = offset - list.clientHeight / 2;
}

export function openIndex(current, go, solved = new Set()) {
  const host = panel('Chapters');
  const grid = el('div', '', 'routes groups');
  host.append(grid);
  chapters.forEach(([name, items], i) => {
    const a = el('button', '', 'route');
    a.append(emblem(name));
    const summary = el('span', name);
    const done = items.filter((x) => solved.has(x.id)).length;
    summary.append(el('small', done + '/' + items.length + ' · ' + promises[i]));
    a.append(summary);
    if (lessons[current]?.group === i) a.setAttribute('aria-current', 'true');
    a.onclick = () => {
      const list = panel(name);
      moreLink(list, 'Back to all chapters', () => openIndex(current, go, solved));
      lessonLinks(list, items, current, go, solved);
    };
    grid.append(a);
  });
  moreLink(host, 'Explore the labs', labs);
}
function densityCaption(atom) {
  if (atom.a === 1) return 'The cloud represents one proton.';
  const profile = nuclearProfile(atom);
  if (!profile) return 'Redder areas have proportionally more protons.';
  const { beta2, beta4 } = profile;
  const form =
    Math.abs(beta2) < 0.04
      ? Math.abs(beta4) < 0.04
        ? 'Nearly spherical'
        : 'Deformed'
      : beta2 > 0
        ? 'Elongated'
        : 'Flattened';
  return form + ' · Woods–Saxon model';
}

function unitTitle(text) {
  const h = document.createElement('h3');
  h.append(...rich(text));
  return h;
}
function detail(item, v, atom, density) {
  const host = panel(item.title);
  const { units } = course[item.id];
  if (units && !atom) host.append(unitsHere(units));
  const profile = atom && v === 1 && nuclearProfile(atom);
  if (profile && density) {
    $('atlasTitle').textContent = atom.id + ' density';
    const section = el('section', '', 'reading');
    const readout = el('div', '', 'modelEnergy');
    for (const [name, value] of [
      ['Elongation β₂', profile.beta2],
      ['Contour β₄', profile.beta4],
    ]) {
      const column = el('div');
      column.append(el('small', name), el('strong', value.toFixed(3).replace('-', '−')));
      if (readout.childElementCount) readout.append(el('span', '·'));
      readout.append(column);
    }
    section.append(
      el('h3', 'Woods–Saxon model'),
      readout,
      para('Positive β₂ stretches the poles. Negative β₂ flattens them. β₄ adjusts the outline.'),
    );
    host.append(
      section,
      para('The surface marks half density. Curves mark latitude. The glow shows the diffuse edge.'),
      para('This prediction combines FRDM shapes with separate BSkG3 proton and neutron fits.'),
    );
  } else if (atom && v === 1) {
    $('atlasTitle').textContent = atom.id + ' nucleus';
    const model = nucleusModel(atom);
    const potential = (v) => v.toFixed(1).replace('-', '−');
    const pairs = atom.a > 1;
    const section = el('section', '', 'reading');
    if (pairs) {
      const readout = el('div', '', 'modelEnergy');
      const value = (label, number) => {
        const column = el('div');
        column.append(el('small', label), el('strong', potential(number)));
        return column;
      };
      readout.append(value('Initial', model.start), el('span', '→'), value('Relaxed', model.energy));
      section.append(
        unitTitle('Model potential energy (MeV)'),
        readout,
        para('Nucleons attract but resist crowding. Protons also repel electrically.'),
      );
      host.append(
        section,
        para(
          'We move and swap nucleons to lower this semiclassical potential. It cannot predict binding energy or the quantum ground state.',
        ),
      );
    } else {
      section.append(
        el('h3', 'One proton'),
        para('Hydrogen-1 has no neutrons. A single proton has no pair interaction to minimize.'),
      );
      host.append(section);
    }
    host.append(
      para(
        profile
          ? 'Nuclear density shows a separate Woods–Saxon prediction for this isotope.'
          : pairs
            ? 'Gaussian smoothing of those positions reveals a surface of equal nuclear matter density.'
            : 'The surface traces the smoothed density of one proton.',
      ),
    );
  } else if (atom && atom.id !== 'He-4') {
    $('atlasTitle').textContent = atom.id;
    const example = elements.get(atom.z).example;
    host.append(
      para(
        'A = Z + N. Neutral atoms have Z electrons. Rings group electrons by shell. Cloud shows probability.',
      ),
    );
    host.append(
      para(
        example.percent
          ? example.id + ' has the highest listed abundance (' + example.percent + '%).'
          : example.id + ' is an example. No abundance listed.',
      ),
    );
    host.append(
      para(
        atom.status +
          (atom.life ? ' · Half-life ' + atom.life : '') +
          (atom.modes.length ? ' · Reported modes ' + atom.modes.join(', ') : ''),
      ),
    );
    if (transitions(atom).length)
      host.append(
        para('Playback shows one example in slow motion. Energy estimates assume ground-state products.'),
      );
  } else if (['atom', 'ion'].includes(item.id)) {
    const title =
      item.id === 'atom'
        ? ['Helium-4', 'The helium-4 nucleus', 'Electron probability'][v]
        : ['Neutral helium', 'Singly ionized helium', 'An alpha particle'][chargeFor(item.id, v)];
    $('atlasTitle').textContent = title;
    for (const [label, copy] of anatomy(item.id, v)) {
      const section = el('section', '', 'reading');
      section.append(el('h3', label), para(copy));
      host.append(section);
    }
  } else {
    const paragraphs = Array.isArray(item.detail) ? item.detail : [item.detail];
    for (const paragraph of paragraphs) host.append(para(paragraph));
  }
  moreLink(host, 'Sources', () => {
    const list = panel('Sources');
    moreLink(list, 'Back to ' + item.short, () => detail(item, v, atom, density));
    const sources =
      atom && atom.id !== 'He-4'
        ? [['IAEA · LiveChart data', 'https://www-nds.iaea.org/relnsd/vcharthtml/api_v0_guide.html']]
        : [...item.refs];
    if (profile && density)
      sources.push(
        ['IAEA · FRDM deformation coefficients', 'https://www-nds.iaea.org/RIPL-3/masses/mass-frdm95.readme'],
        [
          'TALYS · BSkG3 radial densities',
          'https://github.com/arjankoning1/talys/tree/e1d91f41d2e11248866343ff957b92244c9f2062/structure/optical/jlm/bskg3',
        ],
        ['BSkG3 nuclear model', 'https://arxiv.org/abs/2307.14276'],
        ['Deformed Woods–Saxon profiles', 'https://arxiv.org/abs/1409.8375'],
      );
    else if (atom && v === 1)
      sources.push([
        'Horowitz et al. · Pair potential, Eqs. 1–3 and Table I',
        'https://arxiv.org/pdf/astro-ph/0401079#page=2',
      ]);
    for (const [name, url] of sources) {
      const a = el('a', name);
      a.href = url;
      a.rel = 'noopener noreferrer';
      a.target = '_blank';
      list.append(a);
    }
  });
  if (item.id === 'silicon' && !offline)
    addLab(host, ['Change wafer thickness', '../silicon/?mode=sweep&t=' + $('time').value / 1000, 1]);
  const related = {
    atom: ['Change helium’s charge', '?lesson=ion', 0],
    ion: ['Ionize helium with light', '?lesson=ionization', 0],
    radiation: experiments[12],
    ionization: ['Compare ultraviolet photons', '?lesson=ultraviolet', 1],
    photon: ['Explore the spectrum', '?lesson=spectrum', 1],
    spectrum: experiments[10],
    infrared: ['Compare photon energies', '?lesson=spectrum', 1],
    visible: ['Compare photon energies', '?lesson=photon', 1],
    ultraviolet: ['Try helium', '?lesson=ionization', 0],
    'xray-gamma': ['Compare photon interactions', '?lesson=interactions', 1],
    interactions: [
      experiments[1],
      [
        experiments[0][0],
        experiments[0][1] + '&energy=' + scattering.energyKeV + '&angle=' + scattering.angleDeg,
        1,
      ],
      experiments[2],
    ][v],
    protons: experiments[3],
    beams: experiments[3],
    'alpha-sources': ['Follow an alpha in water', '?lesson=water&v=1', 2],
    stopping: experiments[11],
    water: ['Explore energy loss', '?lesson=stopping', 2],
    fragments: experiments[6],
    plasma: ['Accelerate particles', '?lesson=acceleration', 3],
    acceleration: experiments[12],
    sun: experiments[9],
  }[item.id];
  if (related) addLab(host, related);
}
export function startGuide(query) {
  const canvas = $('illustration'),
    ctx = canvas.getContext('2d'),
    film = query.has('film');
  recordSymbols(film);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  $('guide').hidden = false;

  let j,
    item,
    v,
    t,
    frame = 0,
    previous,
    poster;
  const model = () => !film && ['atom', 'ion'].includes(item.id);
  let atom,
    activity,
    touring = false;
  // The atom tour runs on the Cloud step's clock and names the step it is showing. `tour` is the
  // step it was started from and, once paused, how far it got.
  let tour = null;
  const custom = () => atom && atom.id !== 'He-4';
  const caption = () =>
    atom && v === 1
      ? viewer.state.density
        ? densityCaption(atom)
        : atom.a === 1
          ? 'One proton forms this nucleus.'
          : item.caption[v]
      : custom()
        ? v === 0
          ? 'Select an electron to inspect.'
          : 'Select an orbital.'
        : item.caption[v];
  const moving = () => item.id === 'ion' || (item.id === 'atom' && v === 2);
  const scrub = document.querySelector('.scrub');
  const wavelengthSweep = () => item.id === 'visible' && v === 0;
  const sweepsEnergy = () => item.id === spectrum.id || item.id === 'silicon';
  const sweep = () => item && (sweepsEnergy() || item.id === 'water' || wavelengthSweep());
  function parameter() {
    viewer.state.control = $('tune').valueAsNumber;
    const text = item.control.format(viewer.state.control);
    write($('tuned'), text);
    $('tune').setAttribute('aria-valuetext', text);
  }
  $('tune').oninput = () => {
    if (t === 1 && !poster) {
      poster = true;
      transport(false);
    }
    parameter();
    describe();
    draw();
    save();
  };
  let lastCharge;
  let testing = false,
    answered = false;
  function introduction() {
    if (item.id === 'ion' && v === 2) return 'Slowing ions can capture electrons.';
    if (atom && v === 1) return 'Protons and neutrons are nucleons.';
    if (atom && v === 2 && !tour) return item.caption[v];
    return film ? item.body : course[item.id].ask;
  }
  const store = progress(film ? null : undefined);
  const solved = store.solved;
  // The one thing to do next: look at a step, take the quiz, or move on.
  function stage() {
    if (!item) return;
    const name = custom() ? 'done' : stageOf(item, store.seen(item.id), solved.has(item.id)).stage;
    $('guide').dataset.stage = name;
    for (const [i, b] of [...$('variants').children].entries())
      b.classList.toggle('seen', store.seen(item.id).has(i));
    const done = solved.has(item.id);
    $('next').textContent = forward(lessons[j + 1], done);
    $('next').classList.toggle('rs-btn--primary', done);
  }
  function pressStep(step) {
    for (const [i, b] of [...$('variants').children].entries()) {
      const on = String(i === step);
      if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on);
    }
  }
  function placeCaption() {
    if (atom && v !== 1 && !testing) $('scene').append($('explain'));
    else $('parameter').after($('explain'));
  }
  // The mode of an activity lesson to go back to when the quiz closes.
  let quizFrom = null;
  const quiz = quizBox($('quiz'), {
    toggle: () => (testing ? closeQuiz() : openQuiz()),
    choose(k) {
      touring = false;
      compare(k, true);
      if (answered) focusResult($('verdict'));
    },
    retry() {
      answered = false;
      draw();
      focusResult($('question'));
      showQuiz();
    },
  });
  function renderQuiz() {
    const [prompt, answer, why] = tasks[item.id];
    const correct = v === answer;
    quiz.render(quizState({ testing, answered, correct, solved: solved.has(item.id) }), {
      prompt,
      space: course[item.id].space,
      choice: v,
      name: item.variants[v],
      reason: correct ? why : retryHint(item.id, v),
    });
  }
  // Bring the whole box on screen, below as much of the scene as still fits.
  function showQuiz() {
    $('quiz').scrollIntoView({ block: 'nearest' });
  }
  function openQuiz() {
    const from = activity?.active() ? activity.mode() : null;
    // The answers are the steps of the guided lesson, so an activity gives way to it.
    if (from) activity.select('watch');
    touring = false;
    clearInspection();
    if (decay) {
      const { origin } = decay;
      stop();
      compare(origin, false);
    }
    stop();
    viewer.state.focus = null;
    if (model()) {
      if (tour) compare(tour.from, false);
      t = 1;
      poster = true;
      stop();
    }
    save();
    question(true);
    quizFrom = from;
    if (model()) showModel();
    draw();
    $('question').focus({ preventScroll: true });
    showQuiz();
  }
  function closeQuiz() {
    const back = quizFrom;
    stop();
    question(false);
    if (model()) compare(v, false);
    draw();
    if (back) activity.select(back);
    save();
    $('challenge').focus({ preventScroll: true });
  }
  function question(on) {
    testing = on;
    answered = false;
    quizFrom = null;
    $('guide').classList.toggle('quiz', on);
    $('atomPicker').hidden = !atom || on;
    $('definition').hidden = !!custom() && !on;
    write($('definition'), introduction());
    $('parameter').hidden = !item.control;
    placeCaption();
    if (!on) write($('explain'), caption());
    pressStep(v);
    stage();
    renderQuiz();
  }
  function updatePicker() {
    const mass = $('mass');
    mass.textContent = atom.id;
    const status = $('stability');
    status.dataset.state = atom.status;
    status.textContent = atom.status;
    if (atom.life && atom.status !== 'Unknown') status.append(el('small', 'Half-life ' + atom.life));
    const choices = transitions(atom);
    $('decay').hidden = !choices.length;
    if (choices.length > 1) $('decay').setAttribute('aria-haspopup', 'dialog');
    else $('decay').removeAttribute('aria-haspopup');
    $('decay').textContent = 'Play decay';
    $('decay').setAttribute('aria-label', choices.length > 1 ? 'Choose decay mode' : 'Play decay');
    if (atom.status === 'Radioactive' && !choices.length) status.append(el('small', 'No animation'));
  }
  function selectAtom(row, variant = v) {
    stop();
    atom = viewer.state.atom = row;
    poster = true;
    t = 1;
    updatePicker();
    question(false);
    compare(variant, false);
    save(true);
  }
  for (const id of ['element', 'mass']) {
    $(id).onclick = () => {
      stop();
      save();
      openPicker(
        panel(id === 'mass' ? atom.symbol + ' isotopes' : 'Choose an atom'),
        atom,
        (row) => {
          $('atlas').close();
          if (row !== atom) selectAtom(row);
          $(id).focus({ preventScroll: true });
        },
        id === 'mass',
      );
    };
  }
  let decay, replay;
  function transport(playing) {
    const action = playing ? 'Pause' : 'Play';
    const name = decay ? 'decay' : atom ? 'tour' : '';
    const finished = decay ? decay.progress >= 1 : t >= 1;
    const verb = !playing && finished && (decay || !poster) ? 'Replay' : action;
    const label = name ? verb + ' ' + name : !playing && sweep() && (poster || finished) ? 'Sweep' : verb;
    scrub.dataset.track = name;
    scrub.classList.toggle('ready', name === 'tour' && finished && !playing);
    const symbol = icon(playing ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M6 3v18l15-9z');
    // The atom has one tour button, under the model. Other lessons repeat Play beside the text.
    const side = $('sideRun');
    side.hidden = !item || !!atom;
    side.setAttribute('aria-label', label + ' lesson');
    side.innerHTML = symbol;
    side.append(el('span', label));
    runLabel(label, symbol);
  }
  function runLabel(label, symbol = icon('M6 3v18l15-9z')) {
    const run = $('run');
    run.setAttribute('aria-label', label);
    run.innerHTML = symbol;
    run.append(el('span', label));
  }
  $('decay').onclick = () => {
    if (decay) {
      const { origin } = decay;
      stop();
      compare(origin, true);
      return;
    }
    stop();
    const options = transitions(atom);
    if (options.length === 1) return playDecay(options[0]);
    const host = panel(atom.id + ' decay');
    for (const option of options) {
      const button = el('button', option.mode.label, 'rs-btn branch');
      button.append(el('span', option.daughter ? '→ ' + option.daughter.id : '→ Fragments'));
      button.onclick = () => {
        $('atlas').close();
        playDecay(option);
      };
      host.append(button);
    }
  };
  function playDecay({ daughter, mode }, repeat = false) {
    const origin = v;
    const parent = atom;
    compare(1, false);
    save();
    const message = !daughter
      ? 'Fission products vary.'
      : parent.id +
        (mode.absorb ? ' + ' + mode.absorb : '') +
        ' → ' +
        daughter.id +
        ' + ' +
        mode.emit.join(' + ');
    decay = {
      origin,
      mode,
      daughter,
      budget: decayEnergy(parent, daughter, mode),
      progress: 0,
      message,
      duration: decayDuration(mode),
    };
    $('nuclearViews').hidden = true;
    for (const b of $('parts').querySelectorAll('[data-kind]')) b.disabled = true;
    $('scene').append($('explain'));
    $('decay').removeAttribute('aria-label');
    $('decay').textContent = 'Exit decay';
    $('decay').removeAttribute('aria-haspopup');
    scrub.hidden = false;
    $('modelHead').insertBefore(scrub, $('resample'));
    $('time').setAttribute('aria-label', mode.label);
    if (reduce.matches && !repeat) {
      decay.progress = 1;
      finishDecay();
    } else {
      draw();
      runDecay();
    }
  }
  function finishDecay() {
    const { daughter, message, mode } = decay;
    if (daughter) {
      const parent = atom;
      selectAtom(daughter, 1);
      replay = { parent, mode, daughter };
      scrub.hidden = false;
      scrub.dataset.track = 'decay';
      scrub.classList.add('ready');
      runLabel('Replay decay');
    } else {
      pauseDecay();
      draw();
    }
    write($('explain'), message);
  }
  function pauseDecay() {
    cancelAnimationFrame(frame);
    frame = 0;
    transport(false);
  }
  function runDecay() {
    if (decay.progress >= 1) decay.progress = 0;
    transport(true);
    let last = performance.now();
    function animate(now) {
      decay.progress = Math.min(1, decay.progress + Math.max(0, Math.min(100, now - last)) / decay.duration);
      last = now;
      draw();
      if (decay.progress >= 1) finishDecay();
      else frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  }
  for (const style of ['schematic', 'density']) {
    $(style).onclick = () => {
      if (!atom || v !== 1 || decay || testing) return;
      viewer.state.density = style === 'density';
      viewer.state.focus = null;
      showModel();
      write($('explain'), caption());
      draw();
      save();
    };
  }
  function showModel(nucleus = atom) {
    const q = item.id === 'ion' ? ionCharge(t, v) : 0;
    lastCharge = q;
    const counts = atom
      ? { proton: nucleus.z, neutron: nucleus.a - nucleus.z, electron: atom.z }
      : { ...composition(item.id, v), electron: 2 - q };
    counts.nucleon = counts.proton + counts.neutron;
    const core = item.id === 'atom' && v === 1;
    $('nuclearViews').hidden = !core || testing || !!decay;
    $('schematic').setAttribute('aria-pressed', String(!viewer.state.density));
    $('density').setAttribute('aria-pressed', String(!!viewer.state.density));
    $('isotope').textContent = custom() ? atom.id : core ? '⁴He nucleus' : species[q];
    $('resample').hidden = core || !counts.electron;
    const action = atom && v === 0 ? 'Rotate shell diagram' : 'Resample electron positions';
    $('resample').title = action;
    $('resample').setAttribute('aria-label', action);
    if (item.id === 'ion') $('resample').hidden = v === 1;

    for (const button of $('parts').querySelectorAll('[data-kind]')) {
      const kind = button.dataset.kind;
      button.hidden = core && kind === 'electron';
      const notation = { proton: 'Z', neutron: 'N', nucleon: 'A' };
      const n = counts[kind];
      button.querySelector('.count').textContent = n;
      button.querySelector('.kind').textContent = kind + (n === 1 ? '' : 's');
      if (kind === 'electron') {
        if (atom) button.title = 'Inspect occupied orbitals';
        else button.removeAttribute('title');
        button.setAttribute(
          'aria-label',
          (atom ? 'Inspect orbitals, ' : 'Highlight electrons, ') + n + ' bound',
        );
      } else button.setAttribute('aria-label', 'Highlight ' + kind + 's, ' + notation[kind] + '=' + n);
      button.setAttribute('aria-pressed', String(viewer.state.focus === kind));
    }
  }
  let bodies;
  let pinned = null,
    hover = null,
    anchor,
    pending = null,
    dwell;
  const canInspect = () => atom && v !== 1 && !testing && !decay;
  const inspected = () => (canInspect() ? orbitalSelection(atom.z, hover ?? pinned) : null);
  function clearInspection() {
    clearTimeout(dwell);
    pending = null;
    hover = pinned = null;
    anchor = null;
    delete $('explain').dataset.inspect;
  }
  function orbitalLabel(orb) {
    const [name, axis] = orb.label.split('_');
    const label = el('strong', name);
    if (axis) label.append(el('sub', axis));
    return label;
  }
  function familyBadge(l, name, count, exponent = false) {
    const badge = el('span', name, 'familyBadge');
    badge.style.color = familyColors[l];
    badge.append(el(exponent ? 'sup' : 'strong', String(count)));
    return badge;
  }
  function ledger(z) {
    const { shells, totals } = configuration(z);
    const key = el('span', '', 'shellKey');
    key.append(el('span', (z >= 103 ? 'Predicted ' : 'Shells ') + shells.map((row) => row.count).join('·')));
    const types = el('span', '', 'families');
    totals.forEach((count, l) => types.append(familyBadge(l, 'spdf'[l], count)));
    key.append(types);
    return key;
  }
  function orbitalMenu() {
    stop();
    save();
    const host = panel(atom.id + ' orbitals');
    const grid = el('div', '', 'orbitalGrid');
    const orbitList = orbitals(atom.z);
    host.append(
      ledger(atom.z),
      el(
        'p',
        'Select a label for a subshell or a picture for one orbital. Outlines trace the outer lobes. The glow shows combined density, spherical for a full subshell.',
      ),
    );
    for (const shell of configuration(atom.z).shells) {
      const heading = el('h3', 'Shell ' + shell.n + ' · ' + shell.count + 'e⁻', 'shellTitle');
      shell.groups.forEach((g) => {
        const button = el('button', '', 'rs-btn');
        button.append(familyBadge(g.l, g.name, g.count, true));
        button.setAttribute(
          'aria-label',
          'Show ' + g.name + ' subshell, ' + g.count + (g.count === 1 ? ' electron' : ' electrons'),
        );
        button.setAttribute('aria-pressed', String(pinned === g.name));
        button.onclick = () => {
          $('atlas').close();
          chooseOrbital(g.name);
        };
        heading.append(button);
      });
      grid.append(heading);
      for (const i of shell.groups.flatMap((g) => g.indices)) {
        const orb = orbitList[i];
        const b = el('button');
        b.append(orbitalIcon(orb, i), orbitalLabel(orb), el('span', orb.electrons + ' e⁻'));
        b.dataset.orbital = i;
        b.setAttribute('aria-pressed', String(pinned === orb.label));
        b.onclick = () => {
          $('atlas').close();
          chooseOrbital(orb.label);
        };
        b.style.setProperty('--family', familyColors[orb.l]);
        grid.append(b);
      }
    }
    host.append(grid);
    moreLink(host, 'Show all electrons', () => {
      $('atlas').close();
      chooseOrbital(null);
    });
  }
  function chooseOrbital(label) {
    stop();
    viewer.state.focus = null;
    clearInspection();
    pinned = label;
    $('explain').textContent = caption();
    if (v === 2) t = 1;
    showModel();
    draw();
    save();
  }

  const draw = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    const W = Math.round(w * d),
      H = Math.round(h * d);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    ctx.save();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    if (activity?.active()) {
      activity.paint(ctx, w, h);
      ctx.restore();
      return;
    }
    const selected = inspected();
    if (decay) {
      drawDecay(ctx, w, h, viewer.state, { ...decay, progress: decayPhase(decay.progress) });
      bodies = null;
    } else {
      ctx.save();
      if (selected) ctx.globalAlpha = v === 0 ? 0.56 : 0.36;
      bodies = item.draw(ctx, w, h, t, v, viewer.state);
      ctx.restore();
      if (selected) {
        ctx.globalAlpha = 0.91;
        drawOrbitals(ctx, w, h, viewer.state, selected);
        ctx.globalAlpha = 1;
        highlightElectrons(ctx, bodies, selected, v === 2);
      }
    }
    ctx.restore();
    if (decay) {
      const { mode, progress } = decay;
      const phase = decayPhase(progress);
      const nucleus = phase >= 0.48 && decay.daughter ? decay.daughter : atom;
      if (decay.displayed !== nucleus) {
        decay.displayed = nucleus;
        showModel(nucleus);
      }
      const description =
        progress === 1
          ? decay.message
          : progress >= 0.82 && decay.budget
            ? energyCaption(decay.budget, mode)
            : progress >= 0.82 && mode.actor === 'fission' && atom.id === 'Cf-252'
              ? 'Mean fragment kinetic energy ≈ 181 MeV total'
              : phase >= 0.76 && phase < 1 && mode.actor !== 'fission'
                ? 'Recoil balances the outgoing momentum'
                : decayCaption(mode, phase, atom);
      write($('explain'), description);
      $('time').value = Math.round(progress * 1000);
      $('time').style.setProperty('--position', progress * 100 + '%');
      $('time').setAttribute('aria-valuetext', description);
      return;
    }
    $('time').value = Math.round(t * 1000);
    $('time').style.setProperty('--position', t * 100 + '%');
    if (model() && moving()) {
      if (item.id === 'ion' && lastCharge !== ionCharge(t, v)) showModel();
      if (item.id === 'atom') {
        const { count, caption: description } = atomStage(t, atom);
        $('isotope').textContent =
          count && !selected && (!custom() || t < 1)
            ? count.toLocaleString('en-US') + (count === 1 ? ' sample' : ' samples')
            : atom.id;
        if (v === 2 && !testing) followTour();
        if (!testing && t < 1 && !viewer.state.focus) {
          write($('explain'), description);
          $('time').setAttribute('aria-valuetext', description);
          return;
        }
      }
    }
    const note = $('explain');
    if (selected) {
      const { l, electrons, indices } = selected;
      const label = orbitalLabel(selected);
      label.style.color = familyColors[l];
      note.dataset.inspect = 'true';
      note.replaceChildren(
        label,
        el('span', electrons + 'e⁻'),
        el('span', indices.length > 1 ? indices.length + ' orbitals' : '1 orbital'),
        el('span', pinned ? 'Pinned' : 'Preview'),
      );
      return;
    }
    if (note.dataset.inspect) {
      delete note.dataset.inspect;
      if (canInspect() && !viewer.state.focus) write(note, caption());
    }
    if (canInspect() && !viewer.state.focus && t === 1) {
      if (!note.querySelector('.shellKey')) note.replaceChildren(ledger(atom.z));
      $('time').setAttribute('aria-valuetext', 'Full atom');
      return;
    }
    if (item.before && (!model() || (moving() && !viewer.state.focus))) {
      const message = custom() ? caption() : item.before(t, v) || item.caption[v];
      if (!testing) write($('explain'), message);
      $('time').setAttribute(
        'aria-valuetext',
        (item.reading?.(t, v, viewer.state.control) ?? Math.round(t * 100) + '%') + '. ' + message,
      );
    } else if (item.id === spectrum.id) {
      const { value, wavelength, frequency, example, index } = spectrumReading(t);
      const selected = Math.abs(t - item.position(v)) < 1e-6;
      $('time').setAttribute(
        'aria-valuetext',
        [value, wavelength, frequency, example].filter(Boolean).join(', '),
      );
      if (!testing) pressStep(index);
      const message = selected ? item.caption[v] : example;
      if (!testing) write($('explain'), message);
    } else if (item.message) {
      const description = item.reading(t, v);
      $('time').setAttribute('aria-valuetext', description);
      canvas.setAttribute('aria-label', item.title + '. ' + description);
      const msg = item.message(t, v);
      if (!testing) write($('explain'), msg);
      if (sweepsEnergy())
        for (const [i, b] of [...$('variants').children].entries())
          b.setAttribute('aria-pressed', String(Math.abs(t - item.position(i)) < 1e-6));
    } else if (item.reading) {
      const reading = item.reading(t, v, viewer.state.control);
      $('time').setAttribute('aria-valuetext', reading);
      if (item.control)
        canvas.setAttribute('aria-label', item.title + '. ' + item.variants[v] + '. ' + reading);
    } else $('time').setAttribute('aria-valuetext', Math.round(t * 100) + '%');
    if (testing) {
      // An energy sweep changes the example itself on these two plots.
      if ((sweepsEnergy() || wavelengthSweep()) && Math.abs(t - item.position(v)) >= 1e-6) answered = false;
      if (answered && v === tasks[item.id][1] && store.solve(item.id)) stage();
      renderQuiz();
    }
  };
  // The tour marks the step it is showing, and a step it has played counts as seen.
  function followTour() {
    const step = t < 1 ? tourStep(t) : v;
    pressStep(step);
    if (frame && !film && store.see(item.id, step)) stage();
  }
  const pick = (x, y) => {
    let hit,
      front = -Infinity;
    for (const p of bodies ?? []) {
      if (p.label) {
        if (Math.abs(p.x - x) <= p.r && Math.abs(p.y - y) <= p.halfHeight) return p;
        continue;
      }
      const d = p.r * p.r - (p.x - x) ** 2 - (p.y - y) ** 2;
      if (d < 0) continue;
      const focus = viewer.state.focus;
      const selected = p.kind === focus || (focus === 'nucleon' && p.kind !== 'electron');
      const z = (p.z ?? 0) + Math.sqrt(d) + (selected ? canvas.width + canvas.height : 0);
      if (z >= front) {
        front = z;
        hit = p;
      }
    }
    return hit;
  };
  function orbitalHit(x, y) {
    if (!canInspect() || t < 1 || frame || viewer.state.focus) return null;
    const target = (p) => p.label ?? orbitals(atom.z)[p.orbital]?.label ?? null;
    const hit = pick(x, y);
    if (hit) return hit.kind === 'electron' ? target(hit) : null;
    // Tiny markers on a dense shell share a touch neighborhood. Choose the
    // nearest center, and keep the full-size orbital gallery as an alternative.
    let best = 12,
      label = null;
    for (const point of bodies ?? []) {
      if (point.kind !== 'electron') continue;
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance < best) {
        best = distance;
        label = target(point);
      }
    }
    return label;
  }
  function leave() {
    clearTimeout(dwell);
    pending = null;
    anchor = null;
    if (!hover) return;
    hover = null;
    draw();
  }
  for (const event of ['pointerleave', 'pointercancel', 'wheel', 'keydown'])
    canvas.addEventListener(event, leave);
  window.addEventListener('blur', leave);
  const near = (x, y) => anchor && Math.hypot(x - anchor.x, y - anchor.y) < 5;
  canvas.addEventListener('pointermove', (e) => {
    if (!model() || testing || e.pointerType !== 'mouse') return;
    const x = e.offsetX,
      y = e.offsetY;
    if (e.buttons) {
      leave();
      canvas.style.cursor = 'grabbing';
      return;
    }
    const label = orbitalHit(x, y);
    canvas.style.cursor = pinned || label || pick(x, y) ? 'pointer' : 'grab';
    if (pinned || !canInspect()) return;
    if (label === pending && (label || !hover)) return;
    clearTimeout(dwell);
    pending = label;
    if (label === hover) {
      if (label) anchor = { x, y };
      return;
    }
    // Dwell on a target, not on a pixel. Tiny motion within a marker
    // shouldn't restart the timer. Briefly bridge the gap between markers.
    dwell = setTimeout(
      () => {
        if ($('atlas').open || pinned || !canInspect() || frame || t < 1 || viewer.state.focus) return;
        if (!label) return leave();
        anchor = { x, y };
        hover = label;
        draw();
      },
      label ? 70 : 100,
    );
  });
  canvas.addEventListener('keydown', (e) => {
    if (canInspect() && e.key === 'Escape') chooseOrbital(null);
  });
  const viewer = inspect(canvas, draw, (x, y) => {
    // Pick the frontmost projected body. A drag must never change the selection.
    if (testing) return;
    if (decay) return play();
    const candidate = hover && near(x, y) ? hover : orbitalHit(x, y);
    if (candidate || pinned) {
      chooseOrbital(candidate === pinned ? null : candidate);
      return;
    }
    const hit = pick(x, y);
    if (!hit && moving() && !testing && (!atom || t < 1)) {
      play();
      return;
    }
    if (hit)
      $('parts')
        .querySelector('[data-kind="' + hit.kind + '"]')
        .click();
  });
  $('resetModel').onclick = () => {
    clearInspection();
    stop();
    poster = true;
    t = 1;
    save();
    viewer.reset();
    Object.assign(viewer.state, { sample: 0, shellTurn: 0, focus: null });
    compare(v, false);
  };
  $('resample').onclick = () => {
    clearInspection();
    stop();
    poster = true;
    t = 1;
    save();
    if (atom && v === 0) viewer.state.shellTurn++;
    else viewer.state.sample++;
    viewer.state.focus = null;
    compare(v, false);
    if (!testing && !atom) $('explain').textContent = 'New positions, same electron count.';
  };
  for (const b of $('parts').querySelectorAll('[data-kind]'))
    b.onclick = () => {
      if (canInspect() && b.dataset.kind === 'electron') return orbitalMenu();
      clearInspection();
      stop();
      save();
      const kind = b.dataset.kind;
      const focus = viewer.state.focus === kind ? null : kind;
      viewer.state.focus = focus;
      showModel();
      if (!testing)
        write(
          $('explain'),
          focus
            ? {
                proton: 'Atomic number Z counts protons.',
                neutron: 'Neutron number N counts neutrons.',
                nucleon: 'A counts protons and neutrons.',
                electron: [
                  'Electrons carry negative charge.',
                  'One electron is bound to He⁺.',
                  'He²⁺ has no bound electrons.',
                ][item.id === 'ion' ? ionCharge(t, v) : 0],
              }[kind]
            : caption(),
        );
      if (atom && v === 1 && viewer.state.density && focus)
        $('explain').textContent =
          focus === 'proton'
            ? 'Proton density'
            : focus === 'neutron'
              ? atom.a === atom.z
                ? 'This nucleus has no neutrons.'
                : 'Neutron density'
              : 'Total nucleon density';
      draw();
    };
  function save(push = false) {
    if (offline || film) return;
    const params = new URLSearchParams({ lesson: item.id });
    activity?.write(params);
    if (!activity?.active()) {
      params.set('v', v);
      if (canInspect() && pinned) params.set('orbital', pinned);
      if (custom()) params.set('isotope', atom.id);
      if (item.control && viewer.state.control !== item.control.default)
        params.set('nm', viewer.state.control);
      if (atom && viewer.state.density) params.set('nucleus', 'density');
      if (!poster && !push) params.set('t', t.toFixed(8));
    }
    history[push ? 'pushState' : 'replaceState'](null, '', '?' + params);
  }
  function stop() {
    cancelAnimationFrame(frame);
    if (replay) {
      replay = null;
    }
    if (decay) {
      decay = null;
      for (const b of $('parts').querySelectorAll('[data-kind]')) b.disabled = false;
      showModel();
      updatePicker();
      placeCaption();
      write($('explain'), caption());
      draw();
    }
    frame = 0;
    transport(false);
  }
  function tick(now) {
    t = Math.min(1, t + Math.min(100, Math.max(now - previous, 0)) / (item.duration ?? 9000));
    previous = now;
    draw();
    if (t >= 1) {
      stop();
      // One pass of an energy sweep crosses every band.
      if (
        sweepsEnergy() &&
        !testing &&
        store.see(
          item.id,
          item.variants.map((_, i) => i),
        )
      )
        stage();
      if (tour) {
        // The tour ends on the cloud, which is a step of its own.
        tour = null;
        store.see(item.id, v);
        stage();
        write($('definition'), introduction());
      }
      if (touring && v + 1 < item.variants.length) return compare(v + 1, true);
      touring = false;
      save();
    } else frame = requestAnimationFrame(tick);
  }
  function play() {
    if (decay) return frame ? pauseDecay() : runDecay();
    if (replay) {
      const event = replay;
      selectAtom(event.parent, 1);
      playDecay(event, true);
      return;
    }
    clearInspection();
    if (testing && atom) return;
    if (atom) return playTour();
    if (model()) {
      viewer.state.focus = null;
      showModel();
    }
    if (frame) {
      stop();
      save();
      return;
    }
    if (t >= 1 || poster) t = 0;
    if (model()) draw();
    poster = false;
    previous = performance.now();
    transport(true);
    frame = requestAnimationFrame(tick);
  }
  // The tour goes from the nucleus out to the cloud whichever step it starts on. Paused before its
  // end it gives that step back, and Play goes on from where it stopped.
  function playTour() {
    if (frame) {
      const paused = { from: tour.from, at: t };
      stop();
      compare(paused.from, false);
      tour = paused;
      save();
      return;
    }
    const at = tour?.at ?? (t >= 1 || poster ? 0 : t);
    const next = { from: tour?.from ?? v };
    tour = next;
    if (v !== 2) compare(2, false, true);
    tour = next;
    viewer.state.focus = null;
    showModel();
    write($('definition'), introduction());
    t = at;
    poster = false;
    previous = performance.now();
    frame = requestAnimationFrame(tick);
    draw();
    transport(true);
  }
  function describe() {
    canvas.setAttribute(
      'aria-label',
      item.title +
        '. ' +
        (custom() ? atom.id + ' ' + caption() : item.variants[v]) +
        '. ' +
        (item.describe?.(v, viewer.state.control) ?? '') +
        (model() ? ' Arrow keys rotate, Shift and arrows pan, plus and minus zoom, Home resets.' : ''),
    );
  }
  function compare(k, animate, touringAtom = false) {
    clearInspection();
    if (!touringAtom) tour = null;
    const restart = item.id === 'photon' && k !== v && !testing;
    v = k;

    if (testing && animate) answered = true;
    if (!testing && !film && !touringAtom) store.see(item.id, k);
    if (!testing && model()) {
      $('definition').hidden = !!custom();
      write($('definition'), introduction());
    }
    if (model()) {
      if (animate || !moving()) {
        poster = true;
        t = 1;
      }
      stop();
      viewer.state.focus = null;
      scrub.hidden = !moving() && !atom;
      if (!scrub.hidden) {
        $('modelHead').insertBefore(scrub, $('resample'));
        $('time').setAttribute(
          'aria-label',
          item.id === 'atom' ? 'From nucleons to electron density' : 'Electron transfer',
        );
      }
      showModel();
      if (animate) save();
    }

    placeCaption();
    pressStep(v);
    if (!testing) write($('explain'), caption());
    describe();
    $('time').classList.toggle('wavelength', wavelengthSweep());
    if (item.id === 'visible')
      $('time').setAttribute('aria-label', wavelengthSweep() ? 'Wavelength' : 'Animation position');
    if (animate && model() && !atom && moving() && !testing && !reduce.matches) play();
    stage();
    if (animate && !model()) {
      const hold = !restart && !testing && !frame && !poster && t < 1 && !item.position;
      stop();
      // Wave, Detect and Interfere tell separate stories. Other examples
      // share a timeline so a paused frame is useful for comparison.
      if (restart) {
        poster = false;
        t = 0;
      } else if (item.id !== 'water' && !hold) {
        poster = true;
        t = item.position?.(v) ?? 0.86;
      }
      save();
      transport(false);
      if (!testing && !hold && !reduce.matches && !sweep()) play();
    }
    draw();
  }
  function go(index, restore, visit = true) {
    if (index === lessons.length) return finish();
    activity?.dispose();
    activity = undefined;
    touring = false;
    stop();
    j = index;
    item = lessons[j];
    const first = !store.seen(item.id).size && !solved.has(item.id);
    atom =
      !film && item.id === 'atom' ? (isotopes.get(restore?.get('isotope')) ?? isotopes.get('He-4')) : null;
    viewer.state.atom = atom;
    viewer.state.density = restore?.get('nucleus') === 'density';
    if (atom) updatePicker();
    viewer.enable(model(), model());
    if (item.control) {
      const { label, min, max, step, default: initial } = item.control;
      $('parameterName').textContent = label;
      const nm = Number(restore?.get('nm'));
      Object.assign($('tune'), { min, max, step, value: nm >= min && nm <= max ? nm : initial });
      parameter();
    } else viewer.state.control = undefined;
    Object.assign(viewer.state, { sample: 0, shellTurn: 0, focus: null });
    $('parts').hidden = $('modelHead').hidden = !model();
    $('guide').insertBefore(scrub, $('steps'));
    scrub.hidden = model();
    v = Math.min(item.variants.length - 1, Math.max(0, Math.floor(Number(restore?.get('v')) || 0)));
    poster = !restore?.has('t');
    t = poster ? (item.position?.(v) ?? 0.86) : Math.max(0, Math.min(1, Number(restore.get('t')) || 0));
    if (model() && (poster || !moving())) {
      t = 1;
      poster = true;
    }
    stop();
    document.title = item.title + ' · Particle primer · radiation.space';
    if (!film && visit) store.visit(item.id);
    $('guide').dataset.lesson = item.id;
    $('time').setAttribute(
      'aria-label',
      item.id === spectrum.id || item.id === 'silicon'
        ? 'Photon energy'
        : item.id === 'water'
          ? 'Kinetic energy per nucleon'
          : 'Animation position',
    );
    $('lessonTitle').textContent = item.title;
    $('prev').disabled = j === 0;
    $('prev').title = lessons[j - 1]?.title ?? '';
    $('next').title = lessons[j + 1]?.title ?? 'Finish the primer';
    $('position').replaceChildren(el('span', 'Lesson ', 'wide'), j + 1 + ' of ' + lessons.length);
    $('position').setAttribute('aria-label', 'All lessons, lesson ' + (j + 1) + ' of ' + lessons.length);
    for (const [i, bar] of [...$('progress').children].entries()) {
      const before = chapters.slice(0, i).reduce((sum, [, items]) => sum + items.length, 0);
      const share = (j + 1 - before) / chapters[i][1].length;
      bar.style.setProperty('--done', Math.max(0, Math.min(1, share)));
    }
    $('variants').replaceChildren(
      ...item.variants.map((name, i) => {
        const b = el('button');
        const text = el('span');
        write(text, name);
        const label = el('span');
        label.append(el('span', stepName(i), 'stepNumber'), ' ', text);
        b.append(label);
        b.onclick = () => {
          touring = false;
          compare(i, true);
        };
        return b;
      }),
    );
    quiz.load(item.variants, item.id === 'fragments' ? 2 : -1);
    question(false);
    compare(v, false);
    if (item.activity && !film) {
      activity = activitySession(item.activity, {
        guide: $('guide'),
        canvas,
        reduce,
        restore,
        draw,
        save,
        stop() {
          stop();
          touring = false;
          if (testing) question(false);
        },
        complete() {
          store.solve(item.id);
          stage();
          renderQuiz();
        },
        first,
        details(copy, title = item.title) {
          pauseLesson();
          detail({ ...item, title, detail: copy }, v);
        },
        snapshot: () => ({ variant: v, time: t, control: viewer.state.control }),
        watch(settings) {
          $('tune').value = settings.control;
          parameter();
          t = 0;
          poster = false;
          compare(0, false);
          transport(false);
          if (!reduce.matches) {
            touring = true;
            play();
          }
        },
      });
      activity.start();
    }
    if (canInspect() && restore?.has('orbital')) {
      pinned = orbitalSelection(atom.z, restore.get('orbital'))?.label ?? null;
      draw();
    }
    if (!restore) {
      save(true);
      $('lessonTitle').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  canvas.onclick = (e) => {
    if (item.id === 'silicon' && e.offsetY >= 0.71 * canvas.clientHeight) {
      t = probePosition(canvas, e.offsetX);
      poster = false;
      stop();
      draw();
      save();
      return;
    }
    if (
      item.id !== spectrum.id ||
      e.offsetY < 0.2 * canvas.clientHeight ||
      e.offsetY > 0.56 * canvas.clientHeight
    )
      return;
    t = Math.min(1, Math.max(0, (e.offsetX / canvas.clientWidth - 0.07) / 0.86));
    poster = false;
    stop();
    draw();
    save();
  };
  $('run').onclick = play;
  $('sideRun').onclick = play;
  $('time').oninput = () => {
    clearInspection();
    if (decay) {
      decay.progress = $('time').valueAsNumber / 1000;
      pauseDecay();
      draw();
      return;
    }
    if (model()) {
      viewer.state.focus = null;
      showModel();
    }
    const position = $('time').valueAsNumber / 1000;
    if (atom && v !== 2) compare(2, false);
    t = position;
    poster = false;
    stop();
    draw();
    save();
  };
  $('prev').onclick = () => go(j - 1);
  $('next').onclick = () => go(j + 1);
  $('position').onclick = () => {
    pauseLesson();
    contents(j, go, solved);
  };
  $('topics').onclick = () => {
    pauseLesson();
    openIndex(j, go, solved);
  };
  $('labs').onclick = () => {
    activity?.pause();
    stop();
    save();
    labs();
  };
  $('deeper').onclick = () => {
    if (decay) {
      pauseDecay();
      const host = panel(atom.id + ' · ' + decay.mode.label);
      host.append(para(decayExplanation(decay.mode, atom)));
      const budget = decay.budget;
      if (budget?.endpoint) {
        const { share } = flight(decay.mode, budget);
        const [charged, neutral] = decay.mode.emit;
        const table = el('table', '', 'energyRanges');
        const header = table.insertRow();
        for (const label of ['Product', 'Example', 'Range']) header.append(el('th', label));
        for (const [name, value, maximum] of [
          [charged, share.kinetic, budget.endpoint],
          [neutral, share.neutral, budget.maxNeutral],
          ['Recoil', share.recoil, budget.maxRecoil],
        ]) {
          const row = table.insertRow();
          const label = el('th', name);
          label.scope = 'row';
          const cells = [energy(value, budget.digits), '0–' + energy(maximum, budget.digits)];
          row.append(
            label,
            ...cells.map((text) => {
              const cell = document.createElement('td');
              cell.append(...rich(text));
              return cell;
            }),
          );
        }
        host.append(el('h3', 'Ground-state kinetic energies', 'splitTitle'), table);
      } else if (budget?.line) {
        const { line } = budget;
        host.append(para('Strongest line · ' + energyCaption(budget, decay.mode)));
        if (line.excitation) host.append(para('Daughter excitation ≈ ' + energy(line.excitation, 3)));
        const source = el('a', 'DDEP · ' + atom.id);
        source.href = line.source;
        source.target = '_blank';
        source.rel = 'noopener noreferrer';
        host.append(source);
      } else if (budget) {
        host.append(para(energyCaption(budget, decay.mode)));
      } else if (atom.id === 'Cf-252' && decay.mode.actor === 'fission') {
        // Representative measured means, not a mass/energy assignment
        // to this individual split. Post-neutron fragment kinetic energy:
        // https://doi.org/10.1016/0029-554X(81)90213-5
        // https://nds.iaea.org/publications/tecdocs/iaea-tecdoc-0351.pdf#page=21
        // https://publications.jrc.ec.europa.eu/repository/handle/JRC75036
        host.append(
          para(
            'Averages after neutron emission · fragments together ≈ 181 MeV. Each neutron averages 2.1 MeV, each prompt γ about 0.8 MeV.',
          ),
        );
      }
      host.append(el('p', 'Sizes, distances and timing are schematic.'));
      return;
    }
    stop();
    save();
    detail(item, v, atom, viewer.state.density);
  };
  function load(q) {
    go(
      Math.max(
        0,
        lessons.findIndex((x) => x.id === q.get('lesson')),
      ),
      q,
      // The cover draws the first lesson behind it. That is not a visit, so the place is kept.
      !landing(q),
    );
  }
  addEventListener('popstate', () => {
    $('atlas').close();
    const q = new URLSearchParams(location.search);
    load(q);
    cover(landing(q));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseLesson();
  });
  document.addEventListener('site-menu-open', pauseLesson);
  function pauseLesson() {
    if (activity?.active()) return activity.pause();
    if (decay) return pauseDecay();
    if (frame) {
      stop();
      save();
    }
  }
  function finish() {
    pauseLesson();
    const host = panel('You can read the sky now');
    const done = lessons.filter((l) => solved.has(l.id)).length;
    host.append(
      el(
        'p',
        'You know what the particles are, how they gain energy and what stops them. ' +
          done +
          ' of ' +
          lessons.length +
          ' quizzes solved.',
      ),
    );
    const grid = el('div', '', 'routes');
    host.append(grid);
    if (!offline) {
      addLab(grid, ['See today’s radiation', '../', 3]);
      addLab(grid, ['Spectrum explorer', '../explorer/', 3]);
      addLab(grid, ['Collision lab', '../lab/', 2]);
      addLab(grid, ['Get updates by email', '../wiki/contact.html', 1]);
    }
    moreLink(host, 'Explore the labs', labs);
  }
  function cover(show) {
    $('cover').hidden = !show;
    $('guide').hidden = show;
    if (!show) return draw();
    pauseLesson();
    document.title = 'Particle primer · radiation.space';
    $('coverCount').textContent = lessons.length + ' hands-on lessons. About half an hour.';
    hero();
    const ids = lessons.map((l) => l.id);
    const resume = resumeAt(ids, store.last(), solved);
    const begin = $('begin');
    begin.textContent = resume > 0 || solved.size ? 'Continue' : 'Start';
    const open = (index) => {
      cover(false);
      go(index);
    };
    begin.onclick = () => open(resume);
    $('path').replaceChildren(
      ...chapters.map(([name, items], i) => {
        const done = items.filter((x) => solved.has(x.id)).length;
        const b = el('button', '', 'route');
        const text = el('span', name);
        text.append(el('small', promises[i]));
        const count = el('span', done + '/' + items.length, 'tally');
        count.setAttribute('aria-label', done + ' of ' + items.length + ' lessons solved');
        b.style.setProperty('--done', done / items.length);
        b.append(emblem(name), text, count);
        // Open the first lesson of the chapter that still has an unsolved quiz.
        const first = items.find((x) => !solved.has(x.id)) ?? items[0];
        b.onclick = () => open(lessons.findIndex((x) => x.id === first.id));
        return b;
      }),
    );
  }
  // The cover plays the scene where sunlight crosses to Earth, as a taste of
  // the lessons. It stops when the cover closes or the page is hidden.
  let heroFrame = 0;
  function hero() {
    const art = $('hero'),
      c = art.getContext('2d'),
      scene = lessons.find((l) => l.id === 'radiation');
    const started = performance.now();
    cancelAnimationFrame(heroFrame);
    function paint(now) {
      heroFrame = 0;
      if ($('cover').hidden) return;
      const w = art.clientWidth,
        h = art.clientHeight,
        d = Math.min(devicePixelRatio, 2);
      if (w && h) {
        if (art.width !== Math.round(w * d) || art.height !== Math.round(h * d)) {
          art.width = Math.round(w * d);
          art.height = Math.round(h * d);
        }
        c.save();
        c.setTransform(d, 0, 0, d, 0, 0);
        c.clearRect(0, 0, w, h);
        c.beginPath();
        scene.draw(c, w, h, reduce.matches ? 0.6 : ((now - started) / scene.duration) % 1, 0, {});
        c.restore();
      }
      if (!reduce.matches && !document.hidden) heroFrame = requestAnimationFrame(paint);
    }
    paint(started);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !$('cover').hidden) hero();
  });
  new ResizeObserver(() => !$('cover').hidden && !heroFrame && hero()).observe($('hero'));
  // The progress line has one part for each chapter.
  $('progress').append(
    ...chapters.map(([, items]) => {
      const bar = el('i');
      bar.style.flexGrow = items.length;
      return bar;
    }),
  );
  const landing = (q) => !film && !q.has('lesson');
  load(query);
  if (landing(query)) cover(true);
  const ready = document.fonts.ready.then(draw);
  new ResizeObserver(draw).observe(canvas);
  if (film)
    window.replay = {
      ready,
      draw(u) {
        t = Math.min(1, Math.max(0, u));
        draw();
      },
      snapshot() {
        return {
          schema: 1,
          revision: __REVISION__,
          lesson: item.id,
          variant: item.id === 'silicon' ? 'Energy sweep' : item.variants[v],
          ...(item.control ? { wavelengthNm: viewer.state.control } : {}),
          fraction: t,
          description: item.body,
          caption: $('explain').textContent,
          result:
            item.id === 'visible'
              ? photoemission(v, t)
              : item.id === 'silicon'
                ? response(t)
                : item.id === spectrum.id
                  ? spectrumReading(t)
                  : item.id === 'water'
                    ? waterReading(t)
                    : ['ionization', 'ultraviolet', 'interactions'].includes(item.id)
                      ? energyBudget(item.id, v)
                      : null,
          limits: item.detail,
          sources: item.refs.map(([label, url]) => ({ label, url })),
        };
      },
    };
}
