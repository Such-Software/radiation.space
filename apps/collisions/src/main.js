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
import { picker, describe, projectiles } from './inspect.js';
import { cabinModel } from './cabin.js';
import { family, counts, colors, entries, started } from './tracks.js';
import { lead, ribbons, flare } from './light.js';
import { backdrop, slab } from './environment.js';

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
orbit.maxDistance = 7;
orbit.zoomSpeed = 0.9;
orbit.screenSpacePanning = true;
orbit.touches.TWO = T.TOUCH.DOLLY_PAN;
const uniforms = {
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
const beam = $('#beam'),
  story = $('#story');
let cabin,
  pick,
  pinned = false,
  narration = '',
  groundCount;
function identify(index) {
  if (index === uniforms.selected.value) return;
  uniforms.selected.value = index;
  const track = event.tracks[index];
  story.toggleAttribute('data-track', !!track);
  if (track) story.style.setProperty('--track-color', colors[family(track.species)]);
  story.textContent = track
    ? describe(
        track,
        event.tracks.find((t) => t.id === track.parent),
      )
    : narration;
  canvas.style.cursor = track ? 'pointer' : '';
  schedule();
}
function clearTrack() {
  pinned = false;
  identify(-1);
}

let event,
  air,
  births,
  progress,
  poster,
  playing = false,
  rate = 1,
  last,
  request;
let directed = false,
  groundNs,
  crossings,
  pairNs,
  annihilationNs;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
function direct(u) {
  // Move in close to the first collision, then widen as the secondary tracks fan out.
  const at = event.impactNs / event.durationNs;
  const hit = air ? event.impact[1] / 40000 : event.impact[1];
  const y = air ? 0.5 : -0.17;
  const approach = T.MathUtils.smoothstep(u, 0, at);
  const release = T.MathUtils.smoothstep(u, at, at + 0.35);
  const start = air ? 0.83 : 0.18;
  const aim = T.MathUtils.lerp(T.MathUtils.lerp(start, hit, approach), y, release);
  const distance = T.MathUtils.lerp(T.MathUtils.lerp(1.6, air ? 0.96 : 0.7, approach), 2.22, release);
  const angle = (air ? -0.32 : 0.46) + (u - 0.54) * (air ? 0.78 : 1.36);
  orbit.target.set(0, aim, 0);
  camera.position.set(
    distance * Math.sin(angle),
    aim + distance * (air ? 0.054 : 0.21 + 0.16 * Math.cos(u * 5)),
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
function playback(on) {
  playing = on;
  play.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + icons[on ? 'pause' : 'play'] + '"/></svg>';
  play.setAttribute('aria-label', on ? 'Pause replay' : 'Play replay');
  last = performance.now();
  if (on) {
    clearTrack();
    schedule();
  }
}
function schedule() {
  if (!request) request = requestAnimationFrame(frame);
}
function frame(now) {
  request = null;
  if (playing) {
    const next = progress + (Math.max(0, Math.min(0.1, (now - last) / 1000)) * rate) / playLength;
    last = now;
    seek(next);
    if (next >= 1) playback(false);
    else schedule();
  }
  render();
}
function render() {
  if (directed) direct(Math.max(0, progress));
  uniforms.azimuth.value = orbit.getAzimuthalAngle();
  renderer.render(scene, camera);
}
function seek(value) {
  progress = T.MathUtils.clamp(value, -lead, 1);
  uniforms.clock.value = progress;
  const ns = event.durationNs * progress;
  const photon = event.primary.species === 'gamma';
  const stage =
    air && ns >= groundNs
      ? 3
      : ns < event.impactNs
        ? 0
        : progress < event.impactNs / event.durationNs + 0.12
          ? 1
          : 2;
  let caption = [
    air ? 'The particle descends toward Earth.' : 'The particle approaches the wall.',
    photon
      ? 'Light becomes an electron and a positron.'
      : air
        ? 'The particle hits an air nucleus.'
        : 'The particle hits an aluminum nucleus.',
    'New particles spread toward Earth.',
    (groundCount === 2 ? 'Two' : groundCount) + ' muons reach the ground.',
  ][stage];
  if (uniforms.focus.value === -2) {
    if (air)
      caption =
        ns < event.impactNs
          ? 'Follow the incoming proton.'
          : ns < pairNs
            ? 'A pion decays into two photons.'
            : ns < annihilationNs
              ? 'One photon creates an electron and positron.'
              : 'The positron annihilates. Two photons emerge.';
    else if (ns >= event.impactNs) caption = 'A proton, neutron, alpha and magnesium fragment separate.';
  }
  if (!air && stage === 2 && uniforms.focus.value === -1)
    caption = started(crossings, ns) + ' tracks enter the cabin.';
  if (!air && stage === 2 && uniforms.focus.value >= 0) caption = 'Follow the highlighted tracks.';
  narration = caption;
  if (uniforms.selected.value < 0 && story.textContent !== caption) story.textContent = caption;
  const time = progress < 0 ? 'Approach' : formatTime(ns);
  slider.value = Math.round(progress * 10000);
  slider.setAttribute('aria-valuetext', time);
  $('#rail').style.setProperty('--u', Math.max(0, progress) * 100 + '%');
  $('#clock').textContent = time;
  const n = started(births, ns);
  $('#count').textContent = n.toLocaleString('en-US') + (n === 1 ? ' track' : ' tracks');
}
function manual(u) {
  clearTrack();
  u = Math.max(0, u);
  playback(false);
  poster = false;
  seek(u);
  schedule();
}
function toggle() {
  if (!playing && progress === 1 && uniforms.focus.value === -2) {
    trace();
    playback(true);
    return;
  }
  if (!playing && (poster || progress === 1 || progress === 0)) {
    directed = !still;
    seek(still ? 0 : -lead);
  }
  poster = false;
  playback(!playing);
}
function reset() {
  clearTrack();
  directed = false;
  const portrait = innerWidth / innerHeight < 0.8;
  const d = portrait ? 2.59 : air ? 2.16 : 2.18,
    y = air ? 0.5 : -0.17;
  orbit.target.set(0, y, 0);
  const az = air ? -0.32 : 0.46;
  camera.position.set(d * Math.sin(az), y + (air ? 0.12 : 0.56), d * Math.cos(az));
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    film || portrait ? 0 : -innerWidth * 0.047,
    portrait ? -innerHeight * 0.035 : 0,
    innerWidth,
    innerHeight,
  );
  orbit.update();
  schedule();
}
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2, 2400 / innerWidth));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  uniforms.size.value.set(innerWidth, innerHeight);
  reset();
}
function setSpread() {
  const width = uniforms.focus.value === -2 ? 12 : 3;
  $('#stretch span').textContent = width + '× width';
  uniforms.spread.value = air && $('#spread').checked ? width : 1;
  schedule();
}
function trace() {
  playback(false);
  reset();
  poster = false;
  if (air) {
    orbit.target.set(-0.07, 0.48, -0.08);
    camera.position.set(-0.68, 0.54, 0.55);
    orbit.update();
  }
  seek(event.impactNs / event.durationNs - 0.015);
  if (!still && !film) playback(true);
}
function legend(el, names) {
  el.replaceChildren(
    ...names.map((name) => {
      const row = document.createElement('button'),
        line = document.createElement('i');
      line.style.color = colors[name];
      row.append(line, name);
      const k = name in colors ? Object.keys(colors).indexOf(name) : -2;
      if (k === -2) {
        line.remove();
        row.className = 'trace';
      }
      row.dataset.family = k;
      row.setAttribute('aria-pressed', 'false');
      row.title = k === -2 ? name : 'Highlight ' + name.toLowerCase();
      row.onclick = () => {
        const focus = uniforms.focus;
        focus.value = focus.value === k ? -1 : k;
        document
          .querySelectorAll('[data-family]')
          .forEach((btn) => btn.setAttribute('aria-pressed', String(+btn.dataset.family === focus.value)));
        if (dialog.open) dialog.close();

        setSpread();
        if (focus.value === -2) trace();
        else {
          reset();
          seek(progress);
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
  event = data;
  clearTrack();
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

  $('#spread').parentNode.hidden = !air;
  $('#spread').checked = air;
  setSpread();
  const trails = ribbons(event, scale, uniforms, guided);
  pick = picker(trails, camera, uniforms);
  scene.add(backdrop(air, uniforms, earth), trails, flare(event, scale, uniforms));
  if (!air) {
    scene.add(slab(event.wall.thicknessM));
    if (cabin) scene.add(cabin);
  }
  const ground = event.tracks.filter((t) => t.species.startsWith('mu') && t.points.at(-1)[2] === 0);
  groundCount = ground.length;
  groundNs = groundCount ? Math.max(...ground.map((t) => t.points.at(-1)[0])) : Infinity;
  if (!air) crossings = entries(event);
  else if (guided) {
    pairNs = event.tracks.find((t) => t.id === 5901).points[0][0];
    annihilationNs = event.tracks.find((t) => t.id === 5917).points[0][0];
  }
  births = event.tracks.map((t) => t.points[0][0]).sort((a, b) => a - b);
  $('#wall').setAttribute('aria-pressed', String(!air));
  $('#atmosphere').setAttribute('aria-pressed', String(air));
  $('h1').textContent = air ? 'Air shower' : 'Wall impact';
  $('#model').textContent = air ? '40 km of air.' : 'Simplified ISS wall, 2 cm aluminum.';
  $('#details').textContent =
    (species === 'gamma' ? 'Pair production at ' : 'Nuclear collision at ') +
    formatTime(event.impactNs) +
    ' · selected tracks.';
  $('#rail').style.setProperty('--impact', (100 * event.impactNs) / event.durationNs + '%');
  const types = counts(data);
  const traceName = air ? 'Trace pair production' : 'Trace fragments';
  legend($('#colors'), guided ? [traceName, ...types] : types);
  legend($('#key'), guided ? [traceName, air ? 'Muons' : 'Neutrons'] : types.slice(0, 2));
  resize();
  seek(air ? 0.82 : 0.74);
}
$('#wall').onclick = () => load(wall);
$('#atmosphere').onclick = () => load(atmosphere);
beam.onchange = () => {
  load(events.find((e) => e.id === event.id && e.primary.species === beam.value));
  if (!still) toggle();
};
$('#spread').onchange = setSpread;
$('#reset').onclick = reset;
$('#info').onclick = () => {
  playback(false);
  dialog.showModal();
};
$('#speed').onclick = () => {
  rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : rate === 0.25 ? 2 : 1;
  $('#speed').textContent = rate + '×';
};
function zoom(f) {
  directed = false;
  const v = camera.position.sub(orbit.target);
  v.multiplyScalar(f).add(orbit.target);
  orbit.update();
}
$('#near').onclick = () => zoom(0.72);
$('#far').onclick = () => zoom(1 / 0.72);
play.onclick = toggle;
slider.oninput = () => manual(+slider.value / 10000);
let down;
canvas.addEventListener('pointerdown', (e) => {
  down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
});
canvas.addEventListener('pointermove', (e) => {
  if (down && Math.hypot(down.x - e.clientX, down.y - e.clientY) > 5) down = null;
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
  pinned = true;
  identify(index);
});
orbit.addEventListener('start', () => {
  directed = false;
  if (!pinned) clearTrack();
});
orbit.addEventListener('change', schedule);
window.addEventListener('resize', resize);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') clearTrack();
  if (e.target === beam || dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'Space' && !e.target.closest('button')) toggle();
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    manual(progress + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.05 : 0.002));
  else return;
  e.preventDefault();
});
const initial = query.get('scene') === 'atmosphere' ? atmosphere : wall;
load(events.find((e) => e.id === initial.id && e.primary.species === query.get('particle')) ?? initial);
render();
$('main').inert = false;
$('#startup').remove();
const ready = (async () => {
  cabin = await cabinModel();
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
