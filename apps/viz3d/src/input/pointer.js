/**
 * Names on hover, an explicit press and hold for the near-Earth reading, click to fly or pin.
 * A drag, a pinch and the first touch taking over a flight never drop a pin.
 */
import * as THREE from 'three';
import { R_E_AU } from '../astro.js';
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
  const mode = $('probe-mode');
  function cancelProbe() {
    mode.hidden = true;
    canvas.classList.remove('probing');
  }
  function probePoint() {
    if (!mode.hidden) return cancelProbe();
    app.interruptFlight();
    app.coach.hide();
    app.drawer.close();
    app.setLeft(false);
    mode.hidden = false;
    canvas.classList.add('probing');
    canvas.focus({ preventScroll: true });
    hideTip();
  }
  rsApp().actions.probe = probePoint;
  $('probe-cancel').onclick = cancelProbe;
  $('dr-probe').onclick = probePoint;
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
      if (!down || down.drag || hovered || app.flight) return;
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
      if (!mode.hidden) dropPin(e.clientX, e.clientY);
      else if (hovered) activate(hovered);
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
  function dropPin(px, py) {
    if (app.flight) return;
    pinNdc.set((px / canvas.clientWidth) * 2 - 1, -(py / canvas.clientHeight) * 2 + 1);
    pinRay.setFromCamera(pinNdc, camera);
    const camDist = camera.position.length();
    let pin = null;
    if (st.focus === 'earth' && camDist < 150 * R_E_AU * app.prevSE) {
      app.earth.root.updateMatrixWorld(true);
      const c = app.earth.root.getWorldPosition(new THREE.Vector3());
      pinPlane.setFromNormalAndCoplanarPoint(camera.position.clone().sub(c).normalize(), c);
      if (!pinRay.ray.intersectPlane(pinPlane, pinHit)) return;
      const g = app.earth.geo.worldToLocal(pinHit.clone()),
        rg = g.length();
      if (rg < 1.02) {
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
      if (!pinRay.ray.intersectPlane(pinPlane, pinHit)) return;
      const p = [pinHit.x + app.origin[0], pinHit.y + app.origin[1], pinHit.z + app.origin[2]],
        r = Math.hypot(...p);
      if (r < 0.05 || r > 60) return;
      pin = { kind: 'helio', p };
    }
    cancelProbe();
    st.pin = pin;
    app.store.touch('pin');
    app.probe.setPin(pin);
    placePin();
    // the numbers about the point: the Dose tab (live-ux 5.5)
    app.closeCard();
    app.drawer.open('dose');
    hideTip();
  }
  function clearPin() {
    if (!st.pin) return;
    st.pin = null;
    app.store.touch('pin');
    app.probe.setLocation(st.focus === 'free' ? 'earth' : st.focus);
    if (st.focus === 'earth') app.probe.setOrbit(st.orbit);
  }
  const pinV = new THREE.Vector3();
  function placePin() {
    const mk = $('pinmk');
    if (!st.pin) {
      mk.style.display = 'none';
      return;
    }
    if (st.pin.kind === 'near') {
      pinV.set(...st.pin.g);
      app.earth.geo.localToWorld(pinV);
    } else pinV.set(st.pin.p[0] - app.origin[0], st.pin.p[1] - app.origin[1], st.pin.p[2] - app.origin[2]);
    const pr = app.project([pinV.x, pinV.y, pinV.z]);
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
  function pin() {
    placePin();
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
    if (down || !mode.hidden || performance.now() < held) return;
    if (best && (changed || !pointer.still))
      showTipAt(best.ring ? app.ringText(best.key) : best.name, pointer.x, pointer.y);
    else if (!best && changed) hideTip();
    pointer.still = 1;
  }
  const api = { dropPin, clearPin, placePin, cancelProbe };
  Object.assign(app, api);
  expose(app, {
    pointer: { get: () => pointer, set: (v) => (pointer = v) },
  });
  return { ...api, pin, hover };
}
