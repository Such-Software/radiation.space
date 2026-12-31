/**
 * Space weather now, on the title: NOAA's R, S and G levels and the GOES >10 MeV protons, with
 * their age. It reads this site's own live/ folder through the shared series client
 * (apps/shared/series), which polls the summary once a minute while the page is visible; a copy
 * with no live data hides the chip.
 */
import { createSeries } from '../../../shared/series/client.js';
import { fresh, ago } from '../../../shared/series/fresh.js';
import { show } from '../show.js';
import { term } from '../../../shared/terms/term.js';

/** The site root from the page ('' at the root, '../' under mission/), or null offline. */
export function siteRoot() {
  const m = document.querySelector('meta[name="rs-root"]');
  return m ? m.getAttribute('content') : null;
}

const SCALE = { R: 'rscale', S: 'sscale', G: 'gscale' };
const fmtFlux = (x) => (x >= 100 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x.toPrecision(2));

/**
 * Start the series client and keep `el` up to date. Calls `onNow({S, ge10, fresh, summary})` when
 * the summary changes. The chip reads only the summary, so nothing goes to Cache Storage.
 */
export function startLive(el, onNow) {
  const root = siteRoot();
  if (root == null || location.protocol === 'file:') return null;
  const series = createSeries({ base: `${root}live/`, persistent: false });
  series.subscribe((ev) => {
    if (ev.kind !== 'summary' || !series.summary) return;
    const s = series.summary;
    const now = Date.now();
    const sc = fresh(s, 'scales', now);
    const pr = fresh(s, 'protons', now);
    if (!sc && !pr) {
      el.hidden = true;
      onNow({ S: null, ge10: null, fresh: false, summary: s });
      return;
    }
    const lvl = (k) => (sc && sc[k] != null ? sc[k] : null);
    const chip = (k, label) => {
      const v = lvl(k);
      return `<span>${label} <b class="sc l${v == null ? 'x' : Math.min(v, 3)}">${term(SCALE[k], `${k}${v == null ? '?' : v}`)}</b></span>`;
    };
    el.innerHTML =
      '<span class="wxl">Space weather now</span>' +
      `<span class="chips">${chip('R', 'Radio blackouts')}${chip('S', 'Radiation storms')}${chip('G', 'Geomagnetic storms')}</span>` +
      (pr
        ? `<span>Solar protons ${show(fmtFlux(pr.ge10), 'pfu', '[ref:swpc_data]')}</span><span class="age">${ago(pr.newest, now)}</span>`
        : '');
    el.hidden = false;
    onNow({ S: lvl('S'), ge10: pr ? pr.ge10 : null, fresh: true, summary: s });
  });
  return series;
}
