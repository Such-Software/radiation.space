/**
 * Names on hover, an explicit press and hold for the near-Earth reading, click to fly or pin.
 * A drag, a pinch and the first touch taking over a flight never drop a pin.
 */
import * as THREE from 'three';
import { installSampling, orbitSample, earthSample, spaceSample, lightTime } from '../hud/sampling.js';
import { R_E_AU, R_SUN_AU } from '../astro.js';
import { showTipAt, hideTip, fmt } from '../ui.js';
import { rsApp } from '../now/rsapp.js';
import { expose } from '../app.js';

/** A pointer held this long without moving is a long press (ms). */
export const LONG_PRESS_MS = 500;
/** How long a long press's readout stays after the finger lifts (ms). */
const READOUT_HOLD_MS = 4000;

/**
 * Install the pointer on the app: publishes dropPin, clearPin, placePin, and the pointer (boot.js
 * sets it for a developer's hover=x,y).
 */
export function installPointer(app) {
  const { st, $ } = app;
  const { camera, canvas } = app.three;
  let frame, previous;
  const sampling = (app.sampling = installSampling(app));
  const cancelProbe = sampling.cancel;
  function probePoint() {
    if (sampling.enabled()) return cancelProbe();
    if (!app.storm.active) app.interruptFlight();
    app.coach.hide();
    app.closeCard();
    app.setLeft(false);
    previous = null;
    sampling.open();
    if (st.pin) {
      const pin = st.pin;
      const reading = pin.kind === 'near' ? earthSample(pin.g) : spaceSample(Math.hypot(...pin.p));
      app.probe.setPin(pin);
      sampling.select({ ...reading, anchor: () => pinProjection(pin) });
    } else if (st.focus === 'earth' && (frame?.orbOn || app.drawer.isOpen()))
      sampleOrbit(st.follow || st.orbit);
    canvas.focus({ preventScroll: true });
    hideTip();
  }
  const rs = rsApp();
  rs.actions.probe = probePoint;
  rs.on('panels', ({ left, right }) => {
    if (left) cancelProbe();
    else sampling.dock(!!right);
  });
  rs.on('sheet', () => cancelProbe());
  $('probe-cancel').onclick = () => cancelProbe();
  for (const id of ['dr-probe', 'tb-probe', 'tab-probe', 'storm-probe']) $(id).onclick = probePoint;
  $('labels').addEventListener(
    'click',
    (e) => {
      if (!sampling.enabled()) return;
      e.stopImmediatePropagation();
      const label = e.target.closest('.lbl');
      if (label?.dataset.orbit) sampleOrbit(label.dataset.orbit);
      else if (label?.dataset.object) sampleBody(label.dataset.object);
    },
    true,
  );
  $('labels').addEventListener(
    'dblclick',
    (e) => {
      if (sampling.enabled()) e.stopImmediatePropagation();
    },
    true,
  );
  let pointer = null,
    down = null,
    hovered = null,
    press = null, // the long-press timer while a finger rests
    held = 0; // until when a long press's readout stays (performance.now ms)
  canvas.addEventListener('pointermove', (e) => {
    pointer = { x: e.clientX, y: e.clientY, still: 0 };
    if (e.buttons && !down) {
      pointer = null;
      return;
    }
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) {
      down.drag = true;
      hideTip();
    }
  });
  canvas.addEventListener('pointerleave', () => {
    pointer = null;
    hovered = null;
    if (performance.now() > held) hideTip();
    canvas.classList.remove('pick');
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (app.tookOver || down || !e.isPrimary || e.button !== 0) {
      clearTimeout(press);
      down = null;
      hovered = null;
      hideTip();
      return;
    }
    down = { x: e.clientX, y: e.clientY, drag: false, touch: e.pointerType !== 'mouse', long: false };
    pointer = { x: e.clientX, y: e.clientY, still: 0 };
    held = 0;
    clearTimeout(press);
    hideTip();
    press = setTimeout(() => {
      // Sample once, at the requested point.
      if (!down || down.drag || hovered || app.flight || sampling.enabled() || !pointer) return;
      const here = nearEarth() ? spaceReadout() : null;
      if (!here) return;
      down.long = true;
      showTipAt(here, down.x, down.y - 40);
    }, LONG_PRESS_MS);
  });
  // a long press is not a request for the page's menu
  canvas.addEventListener('contextmenu', (e) => {
    if (down && (down.touch || down.long)) e.preventDefault();
  });
  canvas.addEventListener('dblclick', () => {
    if (sampling.enabled()) return;
    // move closer to the focus (or fly to the body under the cursor)
    if (hovered && hovered.ring) {
      app.follow(hovered.key);
      return;
    }
    if (hovered && hovered.key !== st.focus) {
      app.flyTo(hovered.key);
      return;
    }
    const d = camera.position.length();
    app.flyTo(st.focus, { dist: Math.max(d * 0.35, app.bodyRadiusAU(st.focus) * 1.3) });
  });
  canvas.addEventListener('pointerup', (e) => {
    clearTimeout(press);
    if (e.pointerType !== 'mouse') pointer = null;
    if (down && down.long) {
      held = performance.now() + READOUT_HOLD_MS;
      const until = held;
      setTimeout(() => held === until && hideTip(), READOUT_HOLD_MS);
    } else if (down && !down.drag) {
      if (sampling.enabled()) {
        const now = performance.now();
        // A second release may land over a moving Earth or a newly shifted sheet.
        if (
          !previous ||
          now - previous.t > 450 ||
          Math.hypot(e.clientX - previous.x, e.clientY - previous.y) > 5
        )
          sampleAt(e.clientX, e.clientY);
        previous = { x: e.clientX, y: e.clientY, t: now };
      } else if (st.follow && hitsCraft(e.clientX, e.clientY)) {
        // The station is in front of Earth. Reading it must not end the chase.
        probePoint();
        app.drawer.open();
      } else if (hovered) activate(hovered);
      else {
        clearPin();
        hideTip();
      }
    }
    down = null;
  });
  canvas.addEventListener('pointercancel', () => {
    clearTimeout(press);
    down = null;
  });
  function activate(h) {
    if (h.ring) {
      app.selectOrbit(h.key);
      return;
    }
    app.bodyTapped?.();
    app.flyTo(h.key);
  }
  let near = { sE: Infinity, camDist: Infinity }; // the last frame's scale and camera distance
  const nearEarth = () => st.focus === 'earth' && near.sE < 1.5 && near.camDist < 120 * R_E_AU;
  // Near Earth the point lies on the plane through Earth's center facing the camera and is fixed to the
  // rotating Earth (same place over the ground); further out it lies on the ecliptic plane.
  const pinRay = new THREE.Raycaster(),
    pinNdc = new THREE.Vector2(),
    pinPlane = new THREE.Plane(),
    pinHit = new THREE.Vector3();
  function setRay(px, py) {
    pinNdc.set((px / canvas.clientWidth) * 2 - 1, -(py / canvas.clientHeight) * 2 + 1);
    pinRay.setFromCamera(pinNdc, camera);
  }
  function dropPin(px, py) {
    if (app.flight && !app.storm.active) return;
    setRay(px, py);
    const camDist = camera.position.length();
    let pin = null;
    if (st.focus === 'earth' && camDist < 150 * R_E_AU * app.prevSE) {
      app.earth.root.updateMatrixWorld(true);
      const c = app.earth.root.getWorldPosition(new THREE.Vector3());
      // In chase view use the spacecraft's depth so a point beside it is local.
      pinPlane.setFromNormalAndCoplanarPoint(
        camera.position.clone().normalize(),
        st.follow ? new THREE.Vector3() : c,
      );
      if (!pinRay.ray.intersectPlane(pinPlane, pinHit)) return;
      const g = app.earth.geo.worldToLocal(pinHit.clone()),
        rg = g.length();
      if (rg < 1.02) {
        if (sampling.enabled()) return sampleBody('earth', px, py);
        showTipAt(
          '<b>That is the ground</b><br><span class="m">The atmosphere is not modeled. Click in space around Earth to pin a point.</span>',
          px,
          py,
        );
        return;
      }
      pin = { kind: 'near', g: [g.x, g.y, g.z] };
    } else {
      pinPlane.set(new THREE.Vector3(0, 0, 1), app.origin[2]); // ecliptic: world z = -origin z
      if (!pinRay.ray.intersectPlane(pinPlane, pinHit)) {
        if (sampling.enabled())
          sampleInfo(null, 'Edge-on view', 'Tilt the camera to reach the plane of Earth’s orbit.');
        return;
      }
      const p = [pinHit.x + app.origin[0], pinHit.y + app.origin[1], pinHit.z + app.origin[2]],
        r = Math.hypot(...p);
      if (sampling.enabled() && (r < 0.3 || r > 60)) {
        if (frame.camDist < 0.1 && r < 1.55 * R_SUN_AU)
          return sampleInfo(
            () => projectPoint(p),
            'Solar corona',
            'Hot plasma traces loops in the Sun’s magnetic field.',
            'Illustration · no local flux estimate',
          );
        clearPin();
        return sampling.select({ ...spaceSample(r), anchor: () => projectPoint(p) });
      }
      if (r < 0.05 || r > 60) return;
      pin = { kind: 'helio', p };
    }
    setPin(pin);
    if (sampling.enabled()) {
      const reading = pin.kind === 'near' ? earthSample(pin.g) : spaceSample(Math.hypot(...pin.p));
      return sampling.select({ ...reading, anchor: () => pinProjection(pin) });
    }
    app.closeCard();
    app.drawer.open('dose');
  }
  function setPin(pin) {
    st.pin = pin;
    app.store.touch('pin');
    app.probe.setPin(pin);
    hideTip();
  }
  const projectPoint = (p) => app.project(p.map((x, i) => x - app.origin[i]));
  function sampleInfo(anchor, name, detail, note = '') {
    clearPin();
    sampling.select({ name, detail, note, anchor });
  }
  function sampleOrbit(key, x, y) {
    if (st.focus !== 'earth' || (st.follow && st.follow !== key)) return;
    if (sampling.orbit === key) return;
    app.selectOrbit(key, { quiet: true });
    const pts = app.ringProj[key] || [];
    let index = -1;
    if (x != null) {
      let best = Infinity;
      for (const [i, p] of pts.entries()) {
        if (!p.ok) continue;
        const distance = Math.hypot(p.x - x, p.y - y);
        if (distance < best) {
          index = i;
          best = distance;
        }
      }
    }
    const anchor = () => (index < 0 ? frame.craft : app.ringProj[key]?.[index]);
    sampling.select({
      ...orbitSample(key),
      anchor,
      gap: index < 0 ? Math.min(160, (frame.craft?.r || 15) + 26) : 38,
    });
  }
  function sampleBody(key, x, y) {
    const p = frame?.pos[key];
    if (!p) return;
    const anchor = () => projectPoint(frame.pos[key]);
    // Lock a surface reading to the clicked location on a magnified globe,
    // including a cropped limb whose center is outside the viewport.
    let surface = anchor;
    if (x != null && (key === 'sun' || key === 'earth')) {
      setRay(x, y);
      const center = new THREE.Vector3(...p).sub(new THREE.Vector3(...app.origin));
      if (pinRay.ray.intersectSphere(new THREE.Sphere(center, frame.dispR[key]), pinHit)) {
        if (key === 'earth') {
          const g = app.earth.geo.worldToLocal(pinHit.clone()).toArray();
          surface = () => pinProjection({ kind: 'near', g });
        } else {
          const direction = pinHit.clone().sub(center).normalize().toArray();
          surface = () => projectPoint(direction.map((c) => c * frame.dispR.sun));
        }
      }
    }
    if (key === 'sun')
      return sampleInfo(
        surface,
        'Sun · visible disk',
        'The flare starts above this surface.',
        'Illustration · no surface flux estimate',
      );
    if (key === 'earth') {
      clearPin();
      return sampling.select({
        earth: true,
        name: 'Earth',
        detail: 'Sunlight takes ' + lightTime(Math.hypot(...p)) + ' to get here.',
        note: 'Ground exposure needs an atmosphere model. Try the ISS orbit.',
        anchor: surface,
      });
    }
    const obj = frame.pickables.find((c) => c.key === key);
    const name = obj?.name || app.NAV.find((b) => b.key === key)?.name;
    if (!name) return;
    const ground = key === 'moon' ? 'moon' : null;
    const reading = spaceSample(Math.hypot(...p), name, !!ground);
    if (reading.model) setPin({ kind: 'helio', p: [...p], ground });
    else clearPin();
    sampling.select({ ...reading, anchor: () => projectPoint(p) });
  }
  function hitsCraft(x, y) {
    const craft = frame?.craft;
    return craft && Math.hypot(craft.x - x, craft.y - y) < craft.r;
  }
  function sampleAt(x, y) {
    if (!frame) return;
    const { craft, pickables, orbOn, dispR, pos } = frame;
    if (hitsCraft(x, y)) return sampleOrbit(craft.key);
    const ring = orbOn && app.pickRing(x, y);
    if (ring && st.focus === 'earth' && (!st.follow || ring === st.follow)) return sampleOrbit(ring, x, y);
    setRay(x, y);
    // At a limb close-up the center of the globe can be entirely off screen.
    const sphere = new THREE.Sphere();
    let target = null,
      closest = Infinity;
    for (const [key, radius] of Object.entries(dispR)) {
      if (key === 'moon' && !app.bodies.moon.group.visible) continue;
      sphere.center.set(...pos[key]).sub(new THREE.Vector3(...app.origin));
      sphere.radius = radius;
      if (pinRay.ray.intersectSphere(sphere, pinHit)) {
        const d = pinHit.distanceTo(camera.position);
        if (d < closest) {
          target = key;
          closest = d;
        }
      }
    }
    if (!target) {
      const obj = pickables.find((c) => c.r < 14 && Math.hypot(c.x - x, c.y - y) < 14);
      target = obj?.key;
    }
    if (target) return sampleBody(target, x, y);
    dropPin(x, y);
  }
  function clearPin() {
    if (!st.pin) return;
    st.pin = null;
    app.store.touch('pin');
    app.probe.setLocation(st.focus === 'free' ? 'earth' : st.focus);
    if (st.focus === 'earth') app.probe.setOrbit(st.orbit);
  }
  const pinV = new THREE.Vector3();
  function pinProjection(pin) {
    if (pin.kind === 'helio') return projectPoint(pin.p);
    pinV.set(...pin.g);
    app.earth.geo.localToWorld(pinV);
    return app.project([pinV.x, pinV.y, pinV.z]);
  }
  function placePin() {
    const mk = $('pinmk');
    if (!st.pin || sampling.enabled()) {
      mk.style.display = 'none';
      return;
    }
    const pr = pinProjection(st.pin);
    mk.style.display = pr.ok ? 'block' : 'none';
    if (pr.ok) mk.style.transform = `translate(${pr.x}px, ${pr.y}px)`;
  }

  // Holding a point near Earth: L shell, altitude, AP8/AE8 flux and cosmic-ray cutoff at that point
  // (on the plane through Earth's center facing the camera).
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2(),
    plane = new THREE.Plane(),
    hit = new THREE.Vector3();
  function spaceReadout() {
    ndc.set((pointer.x / canvas.clientWidth) * 2 - 1, -(pointer.y / canvas.clientHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const c = app.earth.root.position,
      n = camera.position.clone().sub(c).normalize();
    plane.setFromNormalAndCoplanarPoint(n, c);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    app.earth.root.updateMatrixWorld(true);
    const m = app.earth.magE.worldToLocal(hit.clone()),
      g = app.earth.geo.worldToLocal(hit.clone());
    const r = m.length(),
      rg = g.length();
    if (rg < 1.0 || r > 14) return null;
    const lam = Math.asin(m.z / r),
      cl = Math.cos(lam),
      L = r / (cl * cl),
      bb0 = Math.sqrt(1 + 3 * Math.sin(lam) ** 2) / cl ** 6;
    const sol = st.solar;
    const jp =
      app.earth.localFlux(`p_${sol}_10_100`, L, bb0) + app.earth.localFlux(`p_${sol}_100_400`, L, bb0);
    const je = app.earth.localFlux(`e_${sol}_0.5_2`, L, bb0) + app.earth.localFlux(`e_${sol}_2_7`, L, bb0);
    const cg = Math.sqrt(m.x * m.x + m.y * m.y) / r,
      Rc = (14.5 * cg ** 4) / (r * r),
      Ep = (Math.sqrt(Rc * Rc + 0.938 ** 2) - 0.938) * 1000;
    const alt = (rg - 1) * 6371.2;
    const head = `<b>Probe · ${Math.round(alt).toLocaleString('en-US')} km up</b><br>`;
    if (L > 15) return head + 'Outside the modeled belts';
    return (
      head +
      `L ${L.toFixed(2)} · proton cutoff ${Ep < 1000 ? Math.round(Ep) + ' MeV' : (Ep / 1000).toFixed(1) + ' GeV'}<br>` +
      `Trapped p⁺ &gt;10 MeV · ${fmt(jp)} cm⁻² s⁻¹<br>Trapped e⁻ &gt;0.5 MeV · ${fmt(je)} cm⁻² s⁻¹`
    );
  }
  /** Frame step 16: the pinned point's marker. */
  function pin(F) {
    frame = F;
    placePin();
    sampling.position();
    app.storm.label(F);
  }
  /** Frame step 17: what is under the pointer, its tip, and the readout in empty space near Earth. */
  function hover(F) {
    const { camDist, sE, orbOn, pickables } = F;
    near = { sE, camDist };
    if (!pointer || down?.drag || app.flight || app.storm.active) {
      if (hovered && performance.now() > held) hideTip();
      app.ringHover = null;
      hovered = null;
      canvas.classList.remove('pick');
      return;
    }
    let best = null,
      bd = 1e9;
    for (const c of pickables) {
      const d = Math.hypot(c.x - pointer.x, c.y - pointer.y),
        lim = Math.max(c.r + 6, 16);
      if (d < lim && d - c.r < bd) {
        bd = d - c.r;
        best = c;
      }
    }
    // orbit rings beat the focused Earth itself (its globe is not a useful click target while in focus)
    const ring =
      orbOn && (!best || (best.key === 'earth' && st.focus === 'earth'))
        ? app.pickRing(pointer.x, pointer.y)
        : null;
    app.ringHover = ring;
    if (ring) best = { ring: true, key: ring };
    const changed = best?.key !== hovered?.key;
    hovered = best;
    canvas.classList.toggle('pick', !!best);
    if (down || sampling.enabled() || performance.now() < held) return;
    if (best && (changed || !pointer.still))
      showTipAt(best.ring ? app.ringText(best.key) : best.name, pointer.x, pointer.y);
    else if (!best && changed) hideTip();
    pointer.still = 1;
  }
  const api = { sampleOrbit, dropPin, clearPin, placePin, cancelProbe };
  Object.assign(app, api);
  expose(app, {
    pointer: { get: () => pointer, set: (v) => (pointer = v) },
  });
  return { ...api, pin, hover };
}
