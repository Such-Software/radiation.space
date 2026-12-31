/**
 * The renderer, the scene, the camera and its controls, the lights, and the glow pass: what draws
 * the 3D view (frame steps 3, resizing, and 22, drawing).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { damping } from './motion.js';
import { PHONE } from '../now/media.js';

// Glow: the particle populations and the Sun (render layer GLOW) are drawn a second time into a
// half-resolution target, blurred by a bloom pass, and added over the normal frame. The normal
// frame is untouched, so planets, colors and depth look exactly as without it.
export const GLOW = 1;

/**
 * Install the renderer on the app: publishes draw and resize; returns the canvas, renderer, scene,
 * camera, controls and the Sun's light.
 */
export function installRenderer(app) {
  const { st, $ } = app;
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    logarithmicDepthBuffer: true,
    // no preserveDrawingBuffer (a frame-rate cost on phones): Save image draws a frame and reads
    // it in the same task (now/share.js)
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x05070b);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 1e-9, 2e5);
  camera.up.set(0, 0, 1);
  camera.position.set(1.2, -2.2, 1.1);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  // OrbitControls applies wheel deltas in one step. Integrate them in log distance
  // instead, while leaving touch pinch directly coupled to finger separation.
  let zoom = 0,
    weatherHome = null;
  // Use the wheel's damping for a temporary wider shot. Any camera input or
  // flight relinquishes the saved distance, so closing a chart never fights it.
  app.frameWeather = (distance) => {
    const here = camera.position.length();
    if (distance && distance > here && !zoom) {
      weatherHome = here;
      zoom = Math.log(distance / here);
    } else if (!distance && weatherHome) {
      zoom = Math.log(weatherHome / here);
      weatherHome = null;
    }
  };
  app.cancelZoom = () => {
    zoom = 0;
    weatherHome = null;
  };
  canvas.addEventListener(
    'wheel',
    (event) => {
      app.interruptFlight();
      if (weatherHome) app.cancelZoom();
      if (!controls.enabled || !controls.enableZoom) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
      zoom = THREE.MathUtils.clamp(zoom + event.deltaY * unit * (event.ctrlKey ? 0.009 : 0.0014), -2, 2);
      app.store.touch('cam');
    },
    { capture: true, passive: false },
  );
  canvas.addEventListener(
    'pointerdown',
    () => {
      app.tookOver = false;
      if (app.sampling.enabled() && app.storm.active) return;
      app.tookOver = !!app.flight || app.storm.active;
      app.interruptFlight();
      app.cancelZoom();
    },
    true,
  );
  controls.zoomSpeed = 1.6;
  controls.rotateSpeed = 0.6;
  controls.minDistance = 1e-6;
  controls.maxDistance = 400;
  // The scene is drawn around the focused body, which sits at the origin; panning would move the
  // controls' target off it and every later flight, zoom limit and chase view would be measured
  // from the wrong point. Panning is on only in the free view (focus 'free'), where each frame
  // moves the view center by the pan and puts the target back at the origin. Stopping just short of the poles keeps
  // the view from flipping as the camera passes over them.
  controls.enablePan = false;
  controls.minPolarAngle = 0.03;
  controls.maxPolarAngle = Math.PI - 0.03;
  // The camera settling after a drag or a zoom (the address bar keeps the view: state/history.js).
  controls.addEventListener('end', () => app.store.touch('cam'));
  scene.add(new THREE.AmbientLight(0xffffff, 0.16));
  const sunLight = new THREE.PointLight(0xffffff, 3.2, 0, 0);
  scene.add(sunLight);

  // Bloom strength, threshold and source opacity (URL gS, gT, gK override them for tuning). A small
  // screen packs the same particles into fewer pixels, so it gets a gentler glow.
  const SMALL = matchMedia(PHONE).matches;
  const GLOW_TUNE = {
    s: +(app.link.dev.gS || (SMALL ? 1.1 : 1.4)),
    t: +(app.link.dev.gT || 0.05),
    k: +(app.link.dev.gK || (SMALL ? 0.36 : 0.74)),
  };
  let composer = null,
    bloom = null,
    glowQuad = null;
  function makeComposer(w, h) {
    // 8-bit, so dense additive particles clamp at white as they do on screen before the blur.
    const rt = new THREE.WebGLRenderTarget(w / 2, h / 2);
    composer = new EffectComposer(renderer, rt);
    composer.renderToScreen = false;
    composer.setPixelRatio(1);
    composer.setSize(w / 2, h / 2);
    const pass = new RenderPass(scene, camera);
    pass.clearColor = new THREE.Color(0, 0, 0);
    pass.clearAlpha = 1;
    composer.addPass(pass);
    bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), GLOW_TUNE.s, 0.5, GLOW_TUNE.t);
    composer.addPass(bloom);
    glowQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { tGlow: { value: null }, uK: { value: 0.6 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader:
          'uniform sampler2D tGlow; uniform float uK; varying vec2 vUv; void main(){ vec3 c = texture2D(tGlow, vUv).rgb; gl_FragColor = vec4(c * uK, 1.0); }',
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    glowQuad.frustumCulled = false;
  }
  const glowScene = new THREE.Scene(),
    glowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // A device that cannot keep up with the glow loses it: frames are timed for a few seconds after
  // it first runs, and a slow average turns it off (the Display checkbox shows the state).
  let glowProbe = { n: 0, t: 0 };
  function draw() {
    renderer.render(scene, camera);
    app.station.drawForeground(renderer, camera);
    if (!st.glow) return;
    if (glowProbe) {
      const now = performance.now();
      if (glowProbe.last) {
        glowProbe.t += now - glowProbe.last;
        glowProbe.n++;
      }
      glowProbe.last = now;
      if (glowProbe.n === 180) {
        if (glowProbe.t / glowProbe.n > 30 && !document.hidden) {
          st.glow = false;
          $('glow').checked = false;
        }
        glowProbe = null;
      }
    }
    if (!composer) {
      makeComposer(canvas.clientWidth, canvas.clientHeight);
      glowScene.add(glowQuad);
    }
    // The glow's target is half the window in CSS pixels whatever the screen's density, while the
    // particles are sized in device pixels: without the density here a dense screen glows white.
    // The phone's glow was tuned at density 2.
    const glowSize = (SMALL ? 1 : 0.5) / Math.min(window.devicePixelRatio || 1, 2);
    // The glow source is faint (a third of each population's opacity, points halved for the
    // half-size target), except a population in emphasis, which glows at full strength.
    const saved = [];
    for (const L of Object.values(app.layers)) {
      const u = L.obj.material.uniforms;
      if (!u.uSizeK) continue;
      saved.push([u, u.uOpacity.value, u.uSizeK.value]);
      u.uOpacity.value *= GLOW_TUNE.k * (1 + 0.2 * (L.glow || 0));
      u.uSizeK.value *= glowSize;
    }
    const mask = camera.layers.mask;
    camera.layers.set(GLOW);
    composer.render();
    camera.layers.mask = mask;
    for (const [u, o, k] of saved) {
      u.uOpacity.value = o;
      u.uSizeK.value = k;
    }
    // the blur alone (the pass's composite of its mips), not the particles it was made from
    glowQuad.material.uniforms.tGlow.value = bloom.renderTargetsHorizontal[0].texture;
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(glowScene, glowCam);
    renderer.autoClear = ac;
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (
      canvas.width !== Math.floor(w * renderer.getPixelRatio()) ||
      canvas.height !== Math.floor(h * renderer.getPixelRatio())
    ) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (composer) {
        composer.setSize(w / 2, h / 2);
        bloom.resolution.set(w / 2, h / 2);
      }
    }
  }
  /**
   * On a phone a sheet, the Now sheet or the tour card covers half the screen, and the thing in
   * focus, at the canvas center, ends up under it. The projection is shifted (setViewOffset) so
   * the focus sits at the center of the part of the canvas left uncovered, and eases back when
   * the sheet closes. Labels and picking use the same camera, so they follow.
   */
  const COVERS = ['#left', '#places', '#drawer', '#nowcard', '#popover-root > .pop.open', '#card.open'];
  const phoneMq = matchMedia(PHONE);
  const shift = { x: 0, y: 0, tx: 0, ty: 0, tick: 0 };
  function uncovered(W, H) {
    let top = 0,
      bottom = H,
      right = W;
    for (const sel of COVERS)
      for (const el of document.querySelectorAll(sel)) {
        if (el.hidden || !el.getClientRects().length) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 40 || r.height < 40) continue;
        if (r.width > W * 0.6 && r.top > H * 0.2 && r.bottom > H * 0.75) bottom = Math.min(bottom, r.top);
        else if (r.width > W * 0.6 && r.top < H * 0.1 && r.bottom > H * 0.3 && r.bottom < H * 0.9)
          top = Math.max(top, r.bottom);
        else if (r.height > H * 0.6 && r.left > W * 0.3 && r.right > W * 0.85)
          right = Math.min(right, r.left);
      }
    // a sliver left over is no place to look at: keep the plain center then
    if (bottom - top < H * 0.2 || right < W * 0.3) return { cx: W / 2, cy: H / 2 };
    return { cx: right / 2, cy: (top + bottom) / 2 };
  }
  /**
   * The center of what an upright tablet's panels leave free: between the left column's open panel
   * and the drawer, and between the top bar and the dock.
   */
  function clearOfPanels(W, H) {
    const box = (id) => {
      const el = $(id);
      return el && !el.hidden && el.getClientRects().length ? el.getBoundingClientRect() : null;
    };
    const { left, right } = document.body.dataset;
    const wide = left || document.body.classList.contains('now-open');
    const x0 = wide ? (box('leftcol')?.right ?? 0) : 0;
    const x1 = right ? (box('drawer')?.left ?? W) : W;
    const top = Math.max(box('toolbar')?.bottom ?? 0, wide ? 0 : (box('nowcard')?.bottom ?? 0));
    const bottom = box('dock')?.top ?? H;
    if (x1 - x0 < W * 0.3 || bottom - top < H * 0.2) return { cx: W / 2, cy: H / 2 };
    return { cx: (x0 + x1) / 2, cy: (top + bottom) / 2 };
  }
  function viewShift(dt) {
    const W = canvas.clientWidth,
      H = canvas.clientHeight;
    if (!W || !H) return;
    if (shift.tick++ % 6 === 0) {
      let { cx, cy } =
        phoneMq.matches && (!app.storm.active || app.drawer.isOpen())
          ? uncovered(W, H)
          : { cx: W / 2, cy: H / 2 };
      // An upright tablet keeps the desktop's panels, which leave too little beside the center.
      if (!phoneMq.matches && H > W && !app.storm.active) ({ cx, cy } = clearOfPanels(W, H));
      shift.tx = W / 2 - cx;
      shift.ty = H / 2 - cy;
    }
    const k = app.reducedMotion ? 1 : damping(dt, 0.085);
    shift.x += (shift.tx - shift.x) * k;
    shift.y += (shift.ty - shift.y) * k;
    if (Math.abs(shift.x - shift.tx) < 0.5) shift.x = shift.tx;
    if (Math.abs(shift.y - shift.ty) < 0.5) shift.y = shift.ty;
    if (shift.x || shift.y) camera.setViewOffset(W, H, shift.x, shift.y, W, H);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();
    else return;
    camera.updateProjectionMatrix();
  }
  /** Frame step 22: the controls' damping, then the frame. */
  function render({ dt }) {
    if (zoom) {
      const step = app.reducedMotion || Math.abs(zoom) < 0.0001 ? zoom : zoom * damping(dt, 0.072);
      camera.position.multiplyScalar(Math.exp(step));
      zoom -= step;
    }
    controls.dampingFactor = app.reducedMotion ? 1 : damping(dt, 0.16);
    controls.update();
    viewShift(dt);
    draw();
  }
  Object.assign(app, { draw, resize });
  app.three = { canvas, renderer, scene, camera, controls, sunLight };
  return { canvas, renderer, scene, camera, controls, sunLight, draw, resize, render };
}
