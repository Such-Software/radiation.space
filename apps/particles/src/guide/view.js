// Orthographic inspection controls. A second finger changes magnification
// about the midpoint and translates the crystal in CSS coordinates.
export function inspect(canvas, draw, pick) {
  const state = {},
    touches = new Map();
  let tap,
    enabled = false,
    atomic = false;
  const reset = () => Object.assign(state, { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 });
  const move = (dx, dy, pan = false) => {
    if (pan) {
      state.panX += dx;
      state.panY += dy;
    } else {
      state.yaw += dx * 0.012;
      state.pitch += dy * 0.009;
    }
  };
  function refresh() {
    state.zoom = Math.min(2.3, Math.max(0.6, state.zoom));
    for (const [k, d] of [
      ['panX', canvas.clientWidth],
      ['panY', canvas.clientHeight],
    ])
      state[k] = Math.min(d * 0.35, Math.max(-d * 0.35, state[k]));
    state.pitch = atomic
      ? Math.min(1.55, Math.max(-1.55, state.pitch))
      : Math.min(0.34, Math.max(-0.2, state.pitch));
    draw();
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    tap = atomic && !touches.size ? e : null;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, e);
  });
  canvas.addEventListener('pointermove', (e) => {
    const old = touches.get(e.pointerId);
    if (!old || !enabled) return;
    if (tap && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) > 5) tap = null;
    const other = [...touches.values()].find((p) => p.pointerId !== e.pointerId);
    state.dragging = true;
    const dx = e.clientX - old.clientX,
      dy = e.clientY - old.clientY;
    if (other) {
      const dist = (p) => Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
      state.zoom *= dist(e) / dist(old);
      move(dx / 2, dy / 2, true);
    } else move(dx, dy, e.shiftKey);
    touches.set(e.pointerId, e);
    refresh();
  });
  canvas.addEventListener('pointerup', (e) => {
    if (tap?.pointerId === e.pointerId && touches.has(e.pointerId)) pick?.(e.offsetX, e.offsetY);
    tap = null;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(type, (e) => {
      touches.delete(e.pointerId);
      if (state.dragging && !touches.size) {
        state.dragging = false;
        if (enabled) draw();
      }
    });
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!enabled || e.ctrlKey) return;
      e.preventDefault();
      state.zoom *= Math.exp(-e.deltaY * 0.001);
      refresh();
    },
    { passive: false },
  );
  canvas.ondblclick = () => {
    if (enabled) {
      reset();
      refresh();
    }
  };
  canvas.onkeydown = (e) => {
    if (!enabled) return;
    const dirs = { ArrowRight: [10, 0], ArrowLeft: [-10, 0], ArrowDown: [0, 10], ArrowUp: [0, -10] };
    if (Object.hasOwn(dirs, e.key)) move(...dirs[e.key], e.shiftKey);
    else if (e.key === 'Home' || e.key === '0') reset();
    else if (['+', '=', '-'].includes(e.key)) state.zoom *= e.key === '-' ? 1 / 1.1 : 1.1;
    else return;
    e.preventDefault();
    refresh();
  };
  return {
    state,
    reset,
    enable(on, atom = false) {
      atomic = atom;
      enabled = on;
      touches.clear();
      state.dragging = false;
      reset();
      canvas.tabIndex = enabled ? 0 : -1;
      canvas.style.touchAction = on ? 'none' : 'auto';
      canvas.style.cursor = on ? 'grab' : '';
      canvas.setAttribute('role', on ? 'group' : 'img');
    },
  };
}
