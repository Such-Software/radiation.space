/**
 * Idle highlights: now and then, while nobody is touching anything, one population in view steps
 * forward with its name. Any input stops it; the tour, an open card and reduced motion keep it off.
 * The populations' frame step gives it its turn (idleHighlight).
 */
import { ROWS } from '../layers.js';
import { R_E_AU } from '../astro.js';
import { esc } from '../ui.js';

/** Install the highlights on the app: publishes endHighlight and idleHighlight. */
export function installHighlights(app) {
  const { st, $ } = app;
  let lastInput = performance.now(),
    nextHighlight = performance.now() + 12000,
    hlRow = null;
  const capEl = $('spotcap');
  function endHighlight() {
    if (hlRow && app.emph && app.emph.ids.has(hlRow.id) && app.emph.ids.size === 1) app.emphasize(null);
    hlRow = null;
    capEl.classList.remove('on');
  }
  function noteInput() {
    lastInput = performance.now();
    if (hlRow) endHighlight();
    if (app.intro) app.endIntro(true);
  }
  for (const ev of ['pointerdown', 'wheel', 'keydown', 'touchstart'])
    addEventListener(ev, noteInput, { passive: true, capture: true });
  function idleHighlight(now, camDist, sE) {
    if (hlRow && !app.emph) endHighlight();
    if (
      !st.highlights ||
      app.reducedMotion ||
      app.tour ||
      app.flight ||
      app.intro ||
      app.storm.active ||
      app.sampling.enabled() ||
      app.coach?.open ||
      app.emph ||
      hlRow ||
      document.hidden
    )
      return;
    if (app.card.classList.contains('open') || now < nextHighlight || now - lastInput < 9000) return;
    nextHighlight = now + 22000 + Math.random() * 14000;
    const nearEarth = st.focus === 'earth' && camDist < 80 * R_E_AU * sE;
    // Only populations with a shape of their own: helium and heavy ions look like the proton cloud.
    const ids = [...new Set([...st.on].map((k) => k.split('|')[0]))].filter((id) => {
      const r = ROWS.find((q) => q.id === id);
      if (id === 'gcr_he' || id === 'gcr_hz' || id === 'gcre') return false;
      if (r.section === 'Earth') return nearEarth;
      if (r.section === 'Solar event') return st.event.on;
      return !nearEarth; // near Earth the heliosphere populations are a thin haze
    });
    if (!ids.length) return;
    const pick = ids[Math.floor(Math.random() * ids.length)];
    const row = ROWS.find((r) => r.id === pick);
    const b = Math.min(...[...st.on].filter((k) => k.startsWith(row.id + '|')).map((k) => +k.split('|')[1]));
    hlRow = row;
    app.emphasize([row.id], { ms: 6500, dim: 0.7, strength: 0.5 });
    const first = row.info.split(/(?<=\.)\s/)[0];
    capEl.innerHTML =
      `<span class="sw" style="background:${row.color}"></span><b>${esc(row.name)}</b>` +
      `<span class="band">${esc(row.bands[b].label)}</span><span class="txt">${esc(first)}</span>`;
    capEl.style.setProperty('--c', row.color);
    capEl.classList.add('on');
    capEl.onclick = () => app.spotlight(row);
    setTimeout(() => {
      if (hlRow === row) endHighlight();
    }, 6200);
  }
  Object.assign(app, { endHighlight, idleHighlight });
}
