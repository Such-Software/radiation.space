import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import wall from '../../../site/static/events/wall.json';
import atmosphere from '../../../site/static/events/atmosphere.json';
import wallProton from '../../../site/static/events/wall-proton.json';
import wallAlpha from '../../../site/static/events/wall-alpha.json';
import wallGamma from '../../../site/static/events/wall-gamma.json';
import airIron from '../../../site/static/events/atmosphere-Fe56.json';
import airAlpha from '../../../site/static/events/atmosphere-alpha.json';
import airGamma from '../../../site/static/events/atmosphere-gamma.json';
import airTally from '../../../site/static/tallies/atmosphere.json';
import wallTally from '../../../site/static/tallies/wall.json';
import { indexEvent, lineage, chainClock, lead, samplePath } from './history.js';
import { picker, describe, projectiles, particleName, birthEnergy } from './inspect.js';
import { lessons } from './lessons.js';
import { callout } from './callout.js';
import { cabinModel, roofFrame } from './cabin.js';
import { family, counts, colors, cabinEntries, started } from './tracks.js';
import { ribbons, flare } from './light.js';
import { backdrop, slab } from './environment.js';
import { say } from './units.js';
import { readLink, steps, writeLink } from './link.js';
import { initTerms } from '../../shared/terms/terms.js';
import { fullscreenKind, fullscreenLabel, toggleFullscreen } from '../../shared/fullscreen.js';

const $ = (s) => document.querySelector(s);
const canvas = $('canvas'),
  play = $('#play'),
  slider = $('input[type=range]'),
  dialog = $('dialog');
const query = new URLSearchParams(location.search);
const film = query.has('film');
const closeup = film && query.has('branch');
if (film) document.body.classList.add('film');
const renderer = createRenderer();
function createRenderer() {
  const context = canvas.getContext('webgl2', {
    antialias: true,
    preserveDrawingBuffer: film,
    alpha: false,
    depth: true,
  });
  if (!context) {
    $('#startup p').textContent = 'This 3D replay needs WebGL 2. Try a browser with hardware acceleration.';
    throw new Error('WebGL 2 unavailable for the particle replay');
  }
  return new T.WebGLRenderer({ canvas, context, antialias: true, preserveDrawingBuffer: film });
}
const camera = new T.PerspectiveCamera(38, 1, 0.003, 40);
const orbit = new OrbitControls(camera, canvas);
orbit.minDistance = 0.15;
orbit.maxDistance = 14;
orbit.zoomSpeed = 0.9;
orbit.screenSpacePanning = true;
orbit.touches.TWO = T.TOUCH.DOLLY_PAN;
const uniforms = {
  historyOn: { value: false },
  selected: { value: -1 },
  focus: { value: -1 },
  shower: { value: false },
  clock: { value: 0 },
  size: { value: new T.Vector2() },
  spread: { value: 1 },
  azimuth: { value: 0 },
};
const earth = new T.Texture();
const scene = new T.Scene();
const events = [wall, atmosphere, wallProton, wallAlpha, wallGamma, airIron, airAlpha, airGamma];
const caption = callout();
const lesson = $('#lesson');
let cue, lessonAt;
const beam = $('#beam'),
  story = $('#story');
let cabin,
  pick,
  pinned = false,
  narration = '';
function identify(index) {
  if (index === uniforms.selected.value) return;
  uniforms.selected.value = index;
  const track = event.tracks[index];
  story.toggleAttribute('data-track', !!track);
  if (track) story.style.setProperty('--track-color', colors[family(track.species)]);
  say(
    story,
    track
      ? describe(
          track,
          event.tracks.find((t) => t.id === track.parent),
        )
      : narration,
  );
  canvas.style.cursor = track ? 'pointer' : '';
  schedule();
}
let tree,
  arrivals,
  trails,
  branch,
  run,
  tally,
  free = false;
const panel = $('#history');
function clearTrack() {
  if (pinned) {
    if (run) {
      playback(false);
      directed = false;
    }
    linkTrack(null);
    panel.hidden = true;
    $('main').classList.remove('inspecting');
    uniforms.historyOn.value = false;
    pinned = false;
    if (!free) updateView();
    run = null;
    branch = null;
    seek(progress);
  }
  identify(-1);
  if (cue && !film) caption.show(cue);
}
// Blend from the current shot into a new automatic flight. User input cancels it.
let transition;
function startFlight() {
  directed = !free && !still;
  transition = directed
    ? { position: camera.position.clone(), target: orbit.target.clone(), start: performance.now() }
    : null;
}
function takeCamera() {
  transition = null;
  free = true;
  directed = false;
  $('#reset').dataset.manual = 'true';
}
function linkTrack(id) {
  if (film || location.protocol === 'file:') return;
  const url = new URL(location.href);
  if (id) url.searchParams.set('track', id);
  else url.searchParams.delete('track');
  // A position already in the address stays true when a track moves the clock.
  if (url.searchParams.has('at')) url.searchParams.set('at', slider.value);
  history.replaceState(null, '', url);
}
// Save where the replay stands, what is highlighted and the stretch. Never while playing.
let saving = 0;
function saveView() {
  clearTimeout(saving);
  if (film || playing || location.protocol === 'file:') return;
  const url = new URL(location.href);
  const k = uniforms.focus.value;
  const show = k === -2 ? 'trace' : k >= 0 ? Object.keys(colors)[k] : null;
  // A trace replays its own branch from the collision, so it has no position to keep.
  writeLink(url.searchParams, {
    at: show === 'trace' ? null : slider.value,
    show,
    wide: !air || $('#spread').checked,
  });
  history.replaceState(null, '', url);
}
function selectTrack(index, jump = false) {
  playback(false);
  directed = false;
  poster = false;
  pinned = true;
  if (!free) updateView();
  run = null;
  branch = lineage(tree, index);
  uniforms.historyOn.value = true;
  trails.setLineage(branch.roles);
  identify(index);
  panel.hidden = false;
  $('main').classList.add('inspecting');
  const t = event.tracks[index];
  if (jump) seek(t.points[0][0] / event.durationNs);
  say($('#reading'), birthEnergy(t));
  drawTree();
  seek(progress);
  linkTrack(t.id);
  schedule();
}
function drawTree(offset) {
  const host = $('#tree'),
    { path, offspring } = branch;
  const rows = path.concat(offspring);
  const pager = document.createElement('div');
  pager.className = 'pager';
  // Reserve space for both page controls, the energy readout and the labeled clock.
  const size = Math.min(
    rows.length > 5 ? 3 : 5,
    Math.max(2, Math.floor((innerHeight - (innerHeight < 541 ? 264 : 396)) / 56)),
  );
  const start = T.MathUtils.clamp(
    offset ?? path.length - size + (size > 2 ? 1 : 0),
    0,
    Math.max(0, rows.length - size),
  );
  host.replaceChildren();
  function page(delta, label) {
    const btn = document.createElement('button');
    btn.setAttribute('aria-label', delta > 0 ? 'Show later particles' : 'Show earlier particles');
    btn.className = 'more rs-btn rs-btn--quiet';
    btn.textContent = label;
    btn.onclick = () => drawTree(start + delta);
    pager.append(btn);
  }
  if (start > 0) page(1 - size, 'Earlier');
  for (const i of rows.slice(start, start + size)) {
    const track = event.tracks[i];
    const btn = document.createElement('button');
    const child = tree.parents[i] === path.at(-1);
    const label = particleName(track);
    btn.style.setProperty('--ink', colors[family(track.species)]);
    btn.className = (child ? 'child' : 'ancestor') + ' rs-btn';
    btn.setAttribute('aria-pressed', String(i === path.at(-1)));
    btn.dataset.track = track.id;
    btn.textContent = label + (child ? ' · ' + track.id : '');
    btn.title = (child ? 'Child · ' : '') + label + ' #' + track.id + ' · ' + formatTime(track.points[0][0]);
    btn.setAttribute('aria-label', 'Jump to ' + btn.title);
    btn.onclick = () => {
      selectTrack(i, true);
      $('#tree [aria-pressed=true]').focus({ preventScroll: true });
    };
    host.append(btn);
  }
  if (start + size < rows.length) page(size - 1, rows.length - start - size + ' more');
  if (pager.childElementCount) host.append(pager);
}
function replayChain() {
  const clock = chainClock(event, branch.path);
  run = { clock, seconds: 0 };
  startFlight();
  seek(0);
  playback(true);
}
const head = $('#trackHead');
const position3D = new T.Vector3();
function branchPosition() {
  const position = samplePath(event, branch.path, progress);
  const scale = air ? 1 / 40000 : 1;
  const spread = uniforms.spread.value;
  return position3D.set(position[0] * spread, position[1], position[2] * spread).multiplyScalar(scale);
}
function followBranch() {
  orbit.target.copy(branchPosition());
  const d = air ? 0.72 : 1.12;
  camera.position.set(0.32, 0.17, d).add(orbit.target);
  camera.lookAt(orbit.target);
}
$('#explore').onclick = () => {
  const example = event === atmosphere ? 5901 : event === wall ? 340 : null;
  const index = tree.ids.get(example) ?? event.tracks.findIndex((t) => t.parent && t.species === 'e+');
  const i = index > 0 ? index : 1;
  const t = event.tracks[i];
  seek(Math.max(progress, t.points.at(-1)[0] / event.durationNs));
  selectTrack(i);
};
$('#dismiss').onclick = () => {
  clearTrack();
  canvas.focus();
};
$('#replayChain').onclick = replayChain;

let event,
  air,
  births,
  progress,
  poster,
  playing = false,
  rate = 1,
  last,
  request;
let directed = false;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
function wideDistance() {
  if (air) return camera.aspect < 0.8 ? 3.08 : 2.42;
  // Include the cabin floor and leave headroom for the incoming ion.
  return T.MathUtils.clamp(6.8 / camera.aspect, 6.5, 8.45);
}
function direct(u) {
  // Move in close to the first collision, then widen as the secondary tracks fan out.
  const at = event.impactNs / event.durationNs;
  const hit = air ? event.impact[1] / 40000 : event.impact[1];
  const y = air ? 0.5 : -0.17;
  const approach = T.MathUtils.smoothstep(u, 0, at);
  const release = T.MathUtils.smoothstep(u, at, at + 0.35);
  const start = air ? 0.83 : -0.29;
  const aim = T.MathUtils.lerp(T.MathUtils.lerp(start, hit, approach), y, release);
  const distance = T.MathUtils.lerp(
    T.MathUtils.lerp(wideDistance(), air ? 0.96 : 1.55, approach),
    air ? wideDistance() : 3.15,
    release,
  );
  const angle = air ? -0.32 + u * 0.78 : 0.08 + u * 0.83;
  orbit.target.set(0, aim, 0);
  camera.position.set(
    distance * Math.sin(angle),
    aim + distance * (air ? 0.054 : 0.07 + 0.24 * Math.sin(u * Math.PI)),
    distance * Math.cos(angle),
  );
  camera.lookAt(orbit.target);
}
const playLength = 14;
const formatTime = (ns) => (air ? (ns / 1000).toFixed(2) + ' µs' : ns.toFixed(3) + ' ns');
const icons = {
  play: 'M6 3v18l15-9z',
  pause: 'M5 4h5v16H5zM14 4h5v16h-5z',
};
function playbackLabel() {
  const label = playing ? 'Pause' : (progress >= 1 ? 'Replay ' : 'Play ') + (pinned ? 'chain' : 'event');
  if (play.lastElementChild.textContent !== label) play.lastElementChild.textContent = label;
  play.setAttribute('aria-label', label);
}
function playback(on) {
  playing = on;
  if (on) play.classList.remove('invite');
  play.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    icons[on ? 'pause' : 'play'] +
    '"/></svg><span></span>';
  playbackLabel();
  last = performance.now();
  if (on) {
    if (!pinned) clearTrack();
    schedule();
  }
}
// Stop for something else the visitor opened, and keep the place in the address.
function halt() {
  const was = playing;
  playback(false);
  if (was) saveView();
}
function schedule() {
  if (!request) request = requestAnimationFrame(frame);
}
function frame(now) {
  request = null;
  if (playing) {
    const elapsed = Math.max(0, Math.min(0.1, (now - last) / 1000)) * rate;
    if (run) run.seconds += elapsed;
    // Give short-lived forks a readable beat. The physical clock still
    // comes from the saved event, including when scrubbing in reverse.
    const age = progress - event.impactNs / event.durationNs;
    const slow =
      uniforms.focus.value === -2 && air && age >= 0 && age < 0.035
        ? 0.14
        : age >= 0 && age < 0.13
          ? 0.44
          : 1;
    const next = run ? run.clock.at(run.seconds) : progress + (elapsed * slow) / playLength;
    last = now;
    seek(next);
    if (run ? run.seconds >= run.clock.duration : next >= 1) {
      playback(false);
      saveView();
    } else schedule();
  }
  render();
}
function render() {
  if (directed && run) followBranch();
  else if (directed) direct(Math.max(0, progress));
  if (directed && transition) {
    const weight = T.MathUtils.smoothstep(performance.now() - transition.start, 0, 560);
    camera.position.lerp(transition.position, 1 - weight);
    orbit.target.lerp(transition.target, 1 - weight);
    camera.lookAt(orbit.target);
    if (weight >= 1) transition = null;
    else schedule();
  }
  uniforms.azimuth.value = orbit.getAzimuthalAngle();
  renderer.render(scene, camera);
  if (pinned) {
    const pt = branchPosition().project(camera);
    head.hidden = !(Math.abs(pt.z) <= 1 && Math.abs(pt.x) < 1 && Math.abs(pt.y) < 1);
    head.style.left = (pt.x + 1) * 50 + '%';
    head.style.top = (1 - pt.y) * 50 + '%';
  } else head.hidden = true;
  if (!film && !pinned)
    caption.place(event, camera, progress, uniforms.spread.value, uniforms.selected.value >= 0);
}
function seek(value) {
  progress = T.MathUtils.clamp(value, -lead, 1);
  playbackLabel();
  uniforms.clock.value = progress;
  const ns = event.durationNs * progress;
  cue = lessonAt(ns, uniforms.focus.value === -2);
  narration = cue.text;
  if (!film && !pinned && uniforms.selected.value < 0) caption.show(cue);
  const time = progress < 0 ? 'Approach' : formatTime(ns);
  slider.value = Math.round(progress * 10000);
  slider.setAttribute('aria-valuetext', time);
  $('#rail').style.setProperty('--u', Math.max(0, progress) * 100 + '%');
  say($('#clock'), time);
  $('#clockLabel').hidden = progress < 0;
  if (pinned) {
    let active = branch.path[0];
    for (const i of branch.path) if (event.tracks[i].points[0][0] <= ns) active = i;
    head.style.color = colors[family(event.tracks[active].species)];
    for (const row of $('#tree').querySelectorAll('[data-track]'))
      row.toggleAttribute('data-current', Number(row.dataset.track) === event.tracks[active].id);
  }
  const n = started(births, ns);
  // The tally counts every particle the run created. The replay draws the tracks saved with it.
  $('#count').textContent =
    (tally && !pinned
      ? started(tally.timesNs, ns).toLocaleString('en-US') +
        (innerWidth < 380 ? ' so far · ' : ' particles so far · ')
      : '') +
    n.toLocaleString('en-US') +
    ' drawn';
}
function manual(u) {
  if (pinned) {
    run = null;
    directed = false;
    drawTree();
  } else clearTrack();
  play.classList.remove('invite');
  u = Math.max(0, u);
  playback(false);
  poster = false;
  seek(u);
  schedule();
}
function toggle() {
  pressPlay();
  if (!playing) saveView();
}
function pressPlay() {
  if (pinned) {
    if (!playing && (progress === 1 || (run && run.seconds >= run.clock.duration))) replayChain();
    else playback(!playing);
    return;
  }
  if (!playing && progress === 1 && uniforms.focus.value === -2) {
    trace();
    playback(true);
    return;
  }
  if (!playing && (poster || progress === 1 || progress === 0)) {
    startFlight();
    seek(still ? 0 : -lead);
  }
  poster = false;
  playback(!playing);
}
function reset() {
  transition = null;
  free = false;
  delete $('#reset').dataset.manual;
  updateView();
  if (pinned) {
    directed = !still && !!run;
    if (directed) {
      schedule();
      return;
    }
  } else clearTrack();
  directed = false;
  const d = wideDistance(),
    y = air ? 0.5 : -0.29;
  orbit.target.set(0, y, 0);
  const az = air ? -0.32 : 0.08;
  camera.position.set(d * Math.sin(az), y + (air ? 0.12 : d * 0.07), d * Math.cos(az));
  orbit.update();
  schedule();
}
// The rest of a shared view, applied once its event and track are open. The slider's own path sets
// the position, so with a track it lands on the clock of that track's chain.
function openLink() {
  const k = link.show === 'trace' ? -2 : Object.keys(colors).indexOf(link.show);
  const known = link.show && document.querySelector(`#colors [data-family="${k}"]`);
  if (!link.wide && air) $('#spread').checked = false;
  if (known) highlight(k);
  else setSpread();
  if (link.at !== null) manual(link.at / steps);
  else if (known && k === -2 && !pinned) seek(event.impactNs / event.durationNs - 0.015);
  else seek(progress);
  if (link.at !== null || known || !link.wide) saveView();
}
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2, 2400 / innerWidth));
  renderer.setSize(innerWidth, innerHeight, false);
  updateView();
  uniforms.size.value.set(innerWidth, innerHeight);
  if (pinned) drawTree();
  schedule();
}
function updateView() {
  const portrait = innerWidth / innerHeight < 0.8;
  camera.aspect = innerWidth / innerHeight;
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    film ? 0 : portrait ? (pinned && !free ? -innerWidth * 0.18 : 0) : -innerWidth * 0.047,
    portrait ? -innerHeight * 0.035 : 0,
    innerWidth,
    innerHeight,
  );

  camera.updateProjectionMatrix();
}
function setSpread() {
  const width = uniforms.focus.value === -2 ? 12 : 3;
  $('#stretch span').textContent = 'Stretch sideways ' + width + 'x';
  uniforms.spread.value = air && $('#spread').checked ? width : 1;
  schedule();
}
function trace() {
  playback(false);
  if (!free) reset();
  poster = false;
  if (air && !free) {
    orbit.target.set(-0.07, 0.48, -0.08);
    camera.position.set(-0.68, 0.54, 0.55);
    orbit.update();
  }
  seek(event.impactNs / event.durationNs - 0.015);
  if (!still && !film) playback(true);
}
// Highlight one family by its place in `colors`, the traced branch (-2) or nothing (-1).
function highlight(k) {
  uniforms.focus.value = k;
  for (const row of document.querySelectorAll('[data-family]'))
    row.setAttribute('aria-pressed', String(+row.dataset.family === k));
  setSpread();
}
function legend(el, names) {
  el.replaceChildren(
    ...names.map((name) => {
      const row = document.createElement('button'),
        line = document.createElement('i');
      line.style.color = colors[name];
      row.className = 'rs-btn';
      row.append(line, name);
      const k = name in colors ? Object.keys(colors).indexOf(name) : -2;
      if (k === -2) {
        line.remove();
        row.classList.add('trace');
      } else row.classList.add('rs-btn--quiet');
      row.dataset.family = k;
      row.setAttribute('aria-pressed', 'false');
      row.title = k === -2 ? name : 'Highlight ' + name.toLowerCase();
      row.onclick = () => {
        playback(false);
        highlight(uniforms.focus.value === k ? -1 : k);
        if (dialog.open) dialog.close();
        if (uniforms.focus.value === -2) {
          saveView();
          trace();
        } else {
          if (!free) reset();
          seek(progress);
          saveView();
        }
        schedule();
      };
      return row;
    }),
  );
}
function load(data) {
  playback(false);

  poster = true;
  const preserve = free && data.id === event?.id;
  clearTrack();
  event = data;
  tree = indexEvent(data);
  tally = data === wall ? wallTally : data === atmosphere ? airTally : null;
  air = data.id === 'atmosphere';
  const guided = data === wall || data === atmosphere;
  const species = event.primary.species;
  beam.replaceChildren(
    ...Object.entries(projectiles).map(
      ([k, label]) =>
        new Option(label + ' · ' + event.primary.energyMeV / 1000 + ' GeV', k, false, k === species),
    ),
  );
  if (!film && location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.set('scene', event.id);
    url.searchParams.set('particle', species);
    url.searchParams.delete('track');
    writeLink(url.searchParams, {});
    history.replaceState(null, '', url);
  }
  if (cabin) scene.remove(cabin);
  for (const obj of scene.children)
    obj.traverse((o) => {
      o.material?.dispose();
      o.geometry?.dispose();
    });
  scene.clear();
  const scale = air ? 1 / 40000 : 1;
  uniforms.focus.value = -1;
  uniforms.shower.value = air;

  $('#stretch').hidden = !air;
  $('#spread').checked = air;
  setSpread();
  trails = ribbons(event, scale, uniforms, guided);
  pick = picker(trails, camera, uniforms);
  scene.add(backdrop(air, uniforms, earth), trails, flare(event, scale, uniforms));
  if (!air) {
    scene.add(slab(event.wall.thicknessM), roofFrame());
    if (cabin) scene.add(cabin);
  }
  arrivals = air ? [] : cabinEntries(event);
  lessonAt = lessons(
    event,
    tally,
    arrivals.map((entry) => entry.time),
  );
  births = event.tracks.map((t) => t.points[0][0]).sort((a, b) => a - b);
  $('#wall').setAttribute('aria-pressed', String(!air));
  $('#atmosphere').setAttribute('aria-pressed', String(air));

  say(
    $('#model'),
    projectiles[species] +
      ', ' +
      event.primary.energyMeV / 1000 +
      ' GeV in all, ' +
      (air
        ? 'into the atmosphere from 40 km to sea level.'
        : 'into 2 cm of aluminum, a model of the ISS wall.'),
  );
  say(
    $('#details'),
    lessonAt(event.impactNs).title +
      ' at ' +
      formatTime(event.impactNs) +
      '. The replay draws selected tracks.',
  );
  $('#rail').style.setProperty('--impact', (100 * event.impactNs) / event.durationNs + '%');
  const types = counts(data);
  const traceName = air ? 'Trace pair production' : 'Trace fragments';
  legend($('#colors'), guided ? [traceName, ...types] : types);
  if (!preserve) {
    resize();
    reset();
  }
  seek(species === 'gamma' ? event.impactNs / event.durationNs + 0.095 : air ? 0.82 : 0.74);
}
$('#wall').onclick = () => load(wall);
$('#atmosphere').onclick = () => load(atmosphere);
beam.onchange = () => {
  load(events.find((e) => e.id === event.id && e.primary.species === beam.value));
  if (!still) toggle();
};
$('#spread').onchange = () => {
  setSpread();
  saveView();
};
$('#reset').onclick = () => {
  reset();
  if (playing && !still) directed = true;
};
$('#info').onclick = () => {
  halt();
  dialog.showModal();
};
function followTrack(t) {
  lesson.close();
  selectTrack(tree.ids.get(t.id));
  $('#replayChain').focus();
}
function showArrivals() {
  const host = $('#arrivals');
  host.hidden = !cue.arrivals;
  host.replaceChildren();
  if (host.hidden) return;
  const time = progress * event.durationNs;
  const groups = new Map();
  for (const entry of arrivals) {
    if (entry.time > time) break;
    const group = family(entry.track.species);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(entry.track);
  }
  const rows = [...groups].sort((a, b) => b[1].length - a[1].length);
  for (const [name, tracks] of rows) {
    const first = tracks[0];
    const button = document.createElement('button');
    button.className = 'rs-btn rs-btn--quiet';
    const bar = document.createElement('span');
    const value = document.createElement('b');
    bar.style.setProperty('--share', (100 * tracks.length) / rows[0][1].length + '%');
    button.style.setProperty('--ink', colors[name]);
    value.textContent = tracks.length;
    button.append(name, bar, value);
    button.setAttribute(
      'aria-label',
      name + ' ' + tracks.length + '. Follow ' + particleName(first) + ' #' + first.id,
    );
    button.onclick = () => followTrack(first);
    host.append(button);
  }
}
$('#explain').onclick = () => {
  halt();
  clearTrack();
  $('#lessonTitle').textContent = cue.title;
  $('#pairSketch').hidden = !cue.energies;
  if (cue.energies)
    document.querySelectorAll('#pairSketch b').forEach((label, i) => {
      say(label, cue.energies[i]);
    });
  $('#reaction').hidden = !cue.symbol;
  say($('#reaction'), cue.symbol ?? '');
  say($('#lessonDetail'), cue.detail);
  showArrivals();
  $('#follow').replaceChildren(
    ...[cue.track, cue.other].filter(Boolean).map((t) => {
      const button = document.createElement('button');
      button.className = 'rs-btn';
      button.style.setProperty('--ink', colors[family(t.species)]);
      button.textContent =
        'Follow ' +
        particleName(t).toLowerCase() +
        (cue.other?.species === cue.track.species ? ' ' + t.id : '');
      button.onclick = () => followTrack(t);
      return button;
    }),
  );
  const lab = $('#toLab');
  if (lab) {
    lab.hidden = event !== wall;
  }
  lesson.showModal();
};
$('#speed').onclick = () => {
  rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : rate === 0.25 ? 2 : 1;
  $('#speed b').textContent = rate + 'x';
  $('#speed').setAttribute('aria-label', 'Change playback speed, currently ' + rate + 'x');
};
function zoom(f) {
  takeCamera();
  const v = camera.position.sub(orbit.target);
  v.multiplyScalar(f).add(orbit.target);
  orbit.update();
}
$('#near').onclick = () => zoom(0.72);
$('#far').onclick = () => zoom(1 / 0.72);
document.addEventListener('site-menu-open', halt);
if (fullscreenKind() === 'button') {
  const button = $('#fullscreen');
  const label = () => (button.textContent = fullscreenLabel());
  button.hidden = false;
  button.onclick = () => {
    dialog.close();
    toggleFullscreen();
  };
  document.addEventListener('fullscreenchange', label);
  label();
}
play.onclick = toggle;
slider.oninput = () => manual(+slider.value / steps);
slider.onchange = saveView;
let down;
canvas.addEventListener(
  'pointerdown',
  (e) => {
    down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    if (!down) takeCamera();
  },
  true,
);
canvas.addEventListener('pointermove', (e) => {
  if (down && Math.hypot(down.x - e.clientX, down.y - e.clientY) > 5) {
    down = null;
    takeCamera();
  }
  if (!pinned && !e.buttons && e.pointerType === 'mouse' && !playing) identify(pick(e.clientX, e.clientY, 8));
});
canvas.addEventListener('pointerleave', () => {
  if (!pinned) clearTrack();
});
canvas.addEventListener('pointercancel', () => {
  down = null;
});
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  down = null;
  const index = pick(e.clientX, e.clientY, e.pointerType === 'touch' ? 18 : 9);
  if (index < 0 || (pinned && index === uniforms.selected.value)) {
    clearTrack();
    return;
  }
  playback(false);
  poster = false;
  selectTrack(index);
});
orbit.addEventListener('start', () => {
  if (!down) takeCamera();
  if (!pinned) clearTrack();
});
orbit.addEventListener('change', schedule);
window.addEventListener('resize', resize);
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') {
    clearTrack();
    return;
  }
  if (e.target === beam || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'Space' && !e.target.closest('button')) toggle();
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    manual(progress + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.05 : 0.002));
    clearTimeout(saving);
    saving = setTimeout(saveView, 300);
  } else return;
  e.preventDefault();
});
const link = readLink(query);
const initial = query.get('scene') === 'atmosphere' ? atmosphere : wall;
load(events.find((e) => e.id === initial.id && e.primary.species === query.get('particle')) ?? initial);
if (!film && query.get('moment') === 'impact') seek(event.impactNs / event.durationNs + 0.045);
const linked = tree.ids.get(Number(query.get('track')));
if (!film && linked !== undefined) {
  seek(1);
  selectTrack(linked);
}
if (!film) openLink();
render();
initTerms();
$('main').inert = false;
$('#startup').remove();
if (!film && !pinned && !still) play.classList.add('invite');
const ready = (async () => {
  cabin = await cabinModel();
  cabin.position.y = -0.18;
  if (!air) scene.add(cabin);
  render();
  if (location.protocol !== 'file:') {
    const img = new Image();
    img.src = '../textures/earth-day-2k.webp';
    try {
      await img.decode();
      earth.image = img;
      earth.needsUpdate = true;
    } catch {
      /* The procedural horizon remains. */
    }
  }
  render();
})();
if (closeup) $('#colors button').click();
if (film)
  window.replay = {
    ready,
    draw(u) {
      directed = !closeup;
      if (closeup) {
        const start = event.impactNs / event.durationNs - 0.042;
        // Close shots follow a single event branch from just before the collision.
        seek(start + u * ((air ? 0.68 : 1) - start));
        const angle = air ? -0.83 + 0.65 * u : -0.64 + 1.3 * u;
        const range = air ? 0.64 : 0.96 + u * 0.68;
        orbit.target.set(air ? -0.07 : -0.005, air ? 0.49 : -0.26 * u, air ? -0.08 : 0);
        camera.position
          .copy(orbit.target)
          .add(new T.Vector3(Math.sin(angle) * range, air ? 0.05 : 0.19, Math.cos(angle) * range));
        camera.lookAt(orbit.target);
      } else seek(u * (1 + lead) - lead);
      render();
    },
  };
