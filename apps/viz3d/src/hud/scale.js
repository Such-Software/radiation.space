/**
 * The scale line: how far the camera is from what it looks at, and how much the bodies are
 * enlarged to stay visible (frame step 18, with the timeline's clock, now/timeline.js).
 */
import { ORBIT_BY_KEY } from '../orbits.js';
import { PROBE_BY_KEY } from '../spacecraft.js';
import { esc } from '../ui.js';
import { say } from '../words.js';
import { distTxt, fmtMag } from '../format.js';

/** Install the scale line; its update(F) is frame step 18. */
export function installScale(app) {
  const { st, $ } = app;
  let lastScale = '';
  /** Runs every frame and redraws every sixth: the text changes slowly and layout is not free. */
  function update({ tick, sE, sSun, camDist }) {
    if (tick % 6 === 1) {
      // Distance first; the magnification note is secondary and phones drop it.
      const sc = [];
      if (sE > 1.01) sc.push('Earth ×' + fmtMag(sE));
      if (sSun > 1.01) sc.push('Sun ×' + fmtMag(sSun));
      const from = st.follow
        ? `the spacecraft · following ${ORBIT_BY_KEY[st.follow].name} (Esc stops)`
        : st.focus === 'free'
          ? 'the view center · right-drag or Shift-drag moves'
          : (app.NAV.find((n) => n.key === st.focus) || PROBE_BY_KEY[st.focus] || { name: 'Earth' }).name;
      const scaleHtml =
        `${say(distTxt(camDist))} from ${esc(from)}` +
        `<span class="scx"> · ${sc.length ? esc(sc.join(', ')) + ', enlarged to stay visible' : 'true scale'}</span>`;
      if (scaleHtml !== lastScale) $('scale').innerHTML = lastScale = scaleHtml;
    }
  }
  return { update };
}
