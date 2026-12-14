import { Vector3 } from 'three';
import { samplePath } from './history.js';

// The label stays in the clear column beside the event. Project the leader
// endpoint from world space each frame, including the optional shower widening.
export function callout() {
  const card = document.querySelector('#cue');
  const title = document.querySelector('#process');
  const copy = document.querySelector('#story');
  const line = document.querySelector('#leader');
  const path = line.querySelector('path'),
    target = line.querySelector('g');
  const intro = document.querySelector('#intro');
  const spot = new Vector3();
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let previous;
  function show(cue) {
    if (previous !== cue) {
      previous = cue;
      title.textContent = cue.title;
      document.querySelector('main').style.setProperty('--signal', cue.color);
      if (!still.matches)
        card.animate(
          [
            { opacity: 0.52, translate: '-9px 0' },
            { opacity: 1, translate: '0 0' },
          ],
          { duration: 260, easing: 'ease-out' },
        );
    }
    if (copy.textContent !== cue.text) copy.textContent = cue.text;
  }
  function place(event, camera, u, spread, hover) {
    if (!previous) return;
    const air = event.id === 'atmosphere';
    const xyz = previous.follow ? samplePath(event, [0], u) : previous.point.slice(1);
    const scale = air ? 1 / 40000 : 1;
    spot.set(xyz[0] * spread, xyz[1], xyz[2] * spread).multiplyScalar(scale);
    spot.project(camera);
    const x = ((1 + spot.x) * innerWidth) / 2,
      y = ((1 - spot.y) * innerHeight) / 2;
    const portrait = innerWidth <= 640 && innerHeight >= innerWidth;
    const box = intro.getBoundingClientRect();
    const w = card.offsetWidth,
      h = card.offsetHeight;
    const low = box.bottom + 10;
    const limit =
      document
        .querySelector(
          air ? '#stretch' : innerHeight <= 540 ? 'footer' : innerWidth <= 900 ? '#explore' : '#key',
        )
        .getBoundingClientRect().top -
      10 -
      h;
    const top = portrait ? low : Math.round(Math.max(low, Math.min(limit, innerHeight * 0.36 - h * 0.42)));
    const left = portrait ? box.left : Math.round(Math.max(box.left, innerWidth * 0.43 - w));
    card.style.transform = 'translate(' + left + 'px,' + top + 'px)';
    const sx = portrait ? left + w * 0.68 : left + w + 4;
    const sy = portrait ? top + h + 3 : top + h * 0.48;
    const length = Math.hypot(x - sx, y - sy);
    const radius = previous.follow ? 12 : 20;
    const visible =
      !hover &&
      spot.z >= -1 &&
      spot.z <= 1 &&
      x > radius &&
      x < innerWidth - radius &&
      y > 64 &&
      y < innerHeight - 78 &&
      length > radius + 20 &&
      (portrait ? y > sy + radius : x > sx + radius);
    line.style.visibility = visible ? 'visible' : 'hidden';
    if (!visible) return;
    const ax = portrait ? sx : sx + Math.min(60, (x - sx) * 0.45);
    const ay = portrait ? sy + Math.min(24, (y - sy) * 0.4) : sy;
    const f = radius / Math.hypot(x - ax, y - ay);
    path.setAttribute('d', `M${sx},${sy} L${ax},${ay} L${x + (ax - x) * f},${y + (ay - y) * f}`);
    target.setAttribute('transform', `translate(${x} ${y}) scale(${radius / 20})`);
  }
  return { show, place };
}
