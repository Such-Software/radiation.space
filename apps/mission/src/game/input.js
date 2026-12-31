/**
 * One analog control from keys, a mouse or a thumb.
 *
 *   Keys:   arrows or WASD push in that direction (one-axis scenes read up and down)
 *   Mouse:  hold the button; the push points from the commander (or the ship) to the pointer,
 *           harder farther away
 *   Touch:  drag anywhere; a floating stick under the thumb. Two fingers: pause.
 *
 * Scenes read `keys()` (screen space, y down) and `pointer`; discrete keys go to `on.key(name)`.
 */
const DIRS = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

export function createInput(el) {
  const down = new Set();
  const on = { key: () => {}, pause: () => {}, any: () => {} };
  const pointer = { active: false, x: 0, y: 0, ox: 0, oy: 0, touch: false, id: null };
  let touches = 0;
  let enabled = true;
  const gone = new AbortController();
  const { signal } = gone;

  const keydown = (e) => {
    // Pause and resume work from anywhere, a focused button and the pause menu included.
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (!e.repeat) on.pause();
      return;
    }
    if (!enabled) return;
    if (e.target && /^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(e.target.tagName) && !DIRS[e.code]) return;
    if (DIRS[e.code]) {
      down.add(e.code);
      e.preventDefault();
      if (!e.repeat) on.any();
      return;
    }
    if (e.repeat) return;
    const k = e.code;
    if (k !== 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) on.any();
    if (k === 'Space') (on.key('drop'), e.preventDefault());
    else if (k === 'KeyF') on.key('ff');
    else if (k === 'KeyM') on.key('map');
  };
  const keyup = (e) => down.delete(e.code);
  const blur = () => {
    down.clear();
    pointer.active = false;
  };
  window.addEventListener('keydown', keydown, { signal });
  window.addEventListener('keyup', keyup, { signal });
  window.addEventListener('blur', blur, { signal });

  const pdown = (e) => {
    if (!enabled) return;
    if (e.pointerType === 'touch') {
      touches++;
      if (touches >= 2) {
        on.pause();
        pointer.active = false;
        return;
      }
    }
    if (e.button !== undefined && e.button > 0) return;
    pointer.active = true;
    pointer.id = e.pointerId;
    pointer.touch = e.pointerType !== 'mouse';
    pointer.x = pointer.ox = e.clientX;
    pointer.y = pointer.oy = e.clientY;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    on.any();
    e.preventDefault();
  };
  const pmove = (e) => {
    if (!pointer.active || e.pointerId !== pointer.id) {
      if (e.pointerType === 'mouse') ((pointer.x = e.clientX), (pointer.y = e.clientY));
      return;
    }
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    // a floating stick: the origin follows a thumb that goes too far
    if (pointer.touch) {
      const dx = pointer.x - pointer.ox,
        dy = pointer.y - pointer.oy,
        d = Math.hypot(dx, dy),
        R = 70;
      if (d > R) {
        pointer.ox = pointer.x - (dx / d) * R;
        pointer.oy = pointer.y - (dy / d) * R;
      }
    }
  };
  const pup = (e) => {
    if (e.pointerType === 'touch') touches = Math.max(0, touches - 1);
    if (e.pointerId === pointer.id) pointer.active = false;
  };
  el.addEventListener('pointerdown', pdown, { signal });
  el.addEventListener('pointermove', pmove, { signal });
  el.addEventListener('pointerup', pup, { signal });
  el.addEventListener('pointercancel', pup, { signal });
  el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });

  return {
    on,
    pointer,
    /** Keyboard push, screen space, length up to 1. */
    keys() {
      let x = 0,
        y = 0;
      for (const k of down) {
        x += DIRS[k][0];
        y += DIRS[k][1];
      }
      x = Math.max(-1, Math.min(1, x));
      y = Math.max(-1, Math.min(1, y));
      const l = Math.hypot(x, y);
      return l > 1 ? { x: x / l, y: y / l } : { x, y };
    },
    /** The touch stick, screen space, length up to 1; null when no thumb is down. */
    stick() {
      if (!pointer.active || !pointer.touch) return null;
      const dx = pointer.x - pointer.ox,
        dy = pointer.y - pointer.oy;
      const d = Math.hypot(dx, dy);
      if (d < 6) return { x: 0, y: 0 };
      const k = Math.min(1, d / 55) / d;
      return { x: dx * k, y: dy * k };
    },
    /** Mouse held: the pointer, screen space; null otherwise. */
    mouse() {
      return pointer.active && !pointer.touch ? { x: pointer.x, y: pointer.y } : null;
    },
    get busy() {
      return down.size > 0 || pointer.active;
    },
    set enabled(v) {
      enabled = v;
      if (!v) blur();
    },
    clear: blur,
    /** The flight is over: stop listening. */
    destroy() {
      blur();
      gone.abort();
    },
  };
}
