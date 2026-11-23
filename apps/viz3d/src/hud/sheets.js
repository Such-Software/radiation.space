/**
 * Small screens and the probe menu. Below 760 px the two side panels become bottom sheets, opened
 * from a tab bar; the probe menu lists the deep-space probes under the navigation bar.
 */
import { helio } from '../astro.js';
import { PROBES, AU_PER_LIGHT_DAY } from '../spacecraft.js';
import { esc } from '../ui.js';
import { probePos } from '../scene/probes3d.js';
import { rsApp } from '../now/rsapp.js';

/** Install the sheets and the probe menu on the app: publishes setSheet and probeMenu. */
export function installSheets(app) {
  const { st, $ } = app;
  // Below 760 px the two side panels become bottom sheets, opened from a tab bar and shown one at
  // a time. A card or the dose panel closes them, so the 3D view is never fully covered.
  const smallScreen = window.matchMedia('(max-width: 760px)');
  // One sheet at a time, the Now sheet included: each side tells the other on RS_APP.
  const rs = rsApp();
  function setSheet(name) {
    if (name && document.body.dataset.sheet !== name) rs.emit('sheet', name);
    document.body.dataset.sheet = name;
    $('m-layers').setAttribute('aria-pressed', String(name === 'left'));
    $('m-probe').setAttribute('aria-pressed', String(name === 'probe'));
    $('m-dose').setAttribute('aria-pressed', String(app.dose.isOpen));
  }
  $('m-layers').onclick = () => setSheet(document.body.dataset.sheet === 'left' ? '' : 'left');
  $('m-probe').onclick = () => setSheet(document.body.dataset.sheet === 'probe' ? '' : 'probe');
  $('m-dose').onclick = () => {
    app.closeCard();
    app.dose.toggle();
    setSheet('');
  };
  for (const id of ['card', 'dose'])
    new MutationObserver(() => {
      document.body.classList.toggle(id + '-open', $(id).classList.contains('open'));
      if (smallScreen.matches && $(id).classList.contains('open')) {
        setSheet('');
        rs.emit('sheet', id);
      } else setSheet(document.body.dataset.sheet || '');
    }).observe($(id), { attributes: true, attributeFilter: ['class'] });
  rs.on('sheet', (name) => {
    if (name === 'now' && document.body.dataset.sheet) setSheet('');
  });
  smallScreen.addEventListener('change', () => setSheet(''));
  setSheet('');

  function probeMenu(open) {
    const m = $('probemenu');
    m.classList.toggle('open', open);
    document.querySelector('#nav .probes')?.setAttribute('aria-expanded', open);
    if (!open) return;
    const e = helio('earth', st.ms);
    m.innerHTML = PROBES.map((p) => {
      const q = probePos(p.key, st.ms);
      const d = q ? Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) : null;
      return `<button data-k="${p.key}"${q ? '' : ' disabled'} aria-current="${st.focus === p.key}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}<span class="m">${q ? `${Math.hypot(...q).toFixed(1)} AU · ${((d / AU_PER_LIGHT_DAY) * 24).toFixed(1)} light-h` : 'not launched'}</span></button>`;
    }).join('');
  }
  $('probemenu').onclick = (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    probeMenu(false);
    app.flyTo(b.dataset.k);
  };
  Object.assign(app, { setSheet, probeMenu });
  return { setSheet, probeMenu };
}
