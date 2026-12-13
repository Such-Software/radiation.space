import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import wall from '../../../site/static/events/wall.json';
import atmosphere from '../../../site/static/events/atmosphere.json';
import { counts, colors, entries, started } from './tracks.js';
import { ribbons, flare } from './light.js';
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
orbit.enableZoom = false;
orbit.screenSpacePanning = true;
orbit.touches.TWO = T.TOUCH.DOLLY_PAN;
const uniforms = {
  focus: { value: -1 },
  shower: { value: false },
  clock: { value: 0 },
  size: { value: new T.Vector2() },
  spread: { value: 1 },
  azimuth: { value: 0 },
};
const earth = new T.Texture();
const scene = new T.Scene();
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
  if (on) schedule();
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
  if (directed) direct(progress);
  uniforms.azimuth.value = orbit.getAzimuthalAngle();
  renderer.render(scene, camera);
}
function seek(value) {
  progress = T.MathUtils.clamp(value, 0, 1);
  uniforms.clock.value = progress;
  const ns = event.durationNs * progress;
  const stage =
    air && ns >= groundNs
      ? 3
      : ns < event.impactNs
        ? 0
        : progress < event.impactNs / event.durationNs + 0.12
          ? 1
          : 2;
  let caption = (
    air
      ? [
          'A proton enters the air at 40 km.',
          'The proton strikes an air nucleus.',
          'New particles spread toward Earth.',
          'Two muons reach the ground.',
        ]
      : [
          'An iron nucleus approaches the wall.',
          'Iron strikes an aluminum nucleus.',
          'Fragments fly into the cabin.',
        ]
  )[stage];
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
  if ($('#story').textContent !== caption) $('#story').textContent = caption;
  slider.value = Math.round(progress * 10000);
  slider.setAttribute('aria-valuetext', formatTime(ns));
  $('#rail').style.setProperty('--u', progress * 100 + '%');
  $('#clock').textContent = formatTime(ns);
  const n = started(births, ns);
  $('#count').textContent = n.toLocaleString('en-US') + (n === 1 ? ' track' : ' tracks');
}
function manual(u) {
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
  if (!playing && (poster || progress === 1)) {
    directed = !still;
    seek(0);
  }
  poster = false;
  playback(!playing);
}
function reset() {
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
  air = data === atmosphere;
  if (!film && location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.set('scene', event.id);
    history.replaceState(null, '', url);
  }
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
  scene.add(backdrop(air, uniforms, earth), ribbons(event, scale, uniforms), flare(event, scale, uniforms));
  if (!air) scene.add(slab(event.wall.thicknessM));
  groundNs = Math.max(
    ...event.tracks
      .filter((t) => t.species.startsWith('mu') && t.points.at(-1)[2] === 0)
      .map((t) => t.points.at(-1)[0]),
  );
  if (!air) crossings = entries(event);
  else {
    pairNs = event.tracks.find((t) => t.id === 5901).points[0][0];
    annihilationNs = event.tracks.find((t) => t.id === 5917).points[0][0];
  }
  births = event.tracks.map((t) => t.points[0][0]).sort((a, b) => a - b);
  $('#wall').setAttribute('aria-pressed', String(!air));
  $('#atmosphere').setAttribute('aria-pressed', String(air));
  $('#beam').textContent = event.primary.energyMeV / 1000 + ' GeV · ' + (air ? 'Proton' : 'Iron-56');
  $('h1').textContent = air ? 'Air shower' : 'Wall impact';
  $('#model').textContent = air ? 'Proton, 40 km of air.' : 'Simplified ISS wall, 2 cm aluminum.';
  $('#details').textContent =
    'Inelastic collision at ' + formatTime(event.impactNs) + ' (gold tick). Selected tracks only.';
  $('#rail').style.setProperty('--impact', (100 * event.impactNs) / event.durationNs + '%');
  const types = counts(data);
  legend($('#colors'), [air ? 'Trace pair production' : 'Trace fragments', ...types]);
  legend($('#key'), air ? ['Trace pair production', 'Muons'] : ['Trace fragments', 'Neutrons']);
  resize();
  seek(air ? 0.82 : 0.74);
}
$('#wall').onclick = () => load(wall);
$('#atmosphere').onclick = () => load(atmosphere);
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
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.ctrlKey || e.shiftKey) zoom(Math.exp(e.deltaY * 0.005));
    else manual(progress + e.deltaY * (e.deltaMode === 1 ? 0.01 : 0.0006));
  },
  { passive: false, capture: true },
);
// OrbitControls' built-in wheel zoom is disabled. Enable its pinch path for touch only.
canvas.addEventListener(
  'pointerdown',
  (e) => {
    orbit.enableZoom = e.pointerType === 'touch';
  },
  true,
);

orbit.addEventListener('start', () => {
  directed = false;
});
orbit.addEventListener('change', schedule);
window.addEventListener('resize', resize);
document.addEventListener('keydown', (e) => {
  if (dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'Space' && !e.target.closest('button')) toggle();
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    manual(progress + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.05 : 0.002));
  else return;
  e.preventDefault();
});
load(query.get('scene') === 'atmosphere' ? atmosphere : wall);
render();
$('main').inert = false;
$('#startup').remove();
const ready = (async () => {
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
      } else seek(u);
      render();
    },
  };
