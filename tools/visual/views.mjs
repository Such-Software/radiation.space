/**
 * The views the visual harness renders: each one a page, a query, a viewport and how long to let
 * it settle. A view is plain data:
 *
 *   name       unique, letters, digits and dashes; names the output files
 *   path       page path relative to the site root ('' for the 3D view, 'explorer/')
 *   query      address parameters, as an object (written in order) or a string
 *   viewport   { width, height } in CSS pixels; screenshots are taken at device scale 1
 *   time       the fake clock's start (defaults to FIXTURE_NOW, when the frozen live data is fresh)
 *   settleMs   clock time to run after the actions (default 3000: layer fades and easing finish)
 *   actions    steps after load: { click: selector } | { select: [selector, value] } | { wait: ms }
 *   touch      emulate a phone: touch events and a coarse pointer
 *   storage    localStorage entries set before the page loads
 *   hideUi     scene only: every element but the canvas is hidden; renders at the profile's
 *              sceneScale
 *   live       a variant of the frozen live data laid over it ('s1': tools/visual/fixtures/live-s1,
 *              a synthetic S1 storm in progress and a four-hour GOES outage two days before)
 *   hud        selectors whose visible text is recorded in hud.txt (defaults by page below)
 *
 * 3D view queries are v2 links (docs/architecture/state-and-links.md), written in the codec's own
 * key order so each is the canonical link of its view; tools/test/visual.test.js decodes them.
 * Every 3D view passes nohl=1 (no idle highlights) and shot=1 (no opening flight, welcome or
 * hint), the screen a legacy link with any parameter gave. Each was taken from the address the
 * explorer rewrote the legacy view's link to, and boots to the same state snapshot. The live data
 * are the frozen directory tools/visual/fixtures/live, served at /live/, taken at FIXTURE_NOW: the
 * ingest job's own output for one snapshot of NOAA's files (tools/visual/live-fixture.mjs), with
 * the latest windows, the archive index, the rollups and the storm episodes.
 */

import { writeTime } from '../../apps/viz3d/src/state/codec.js';

/** When the frozen live data were fetched; every feed in the fixture is current at this time. */
export const FIXTURE_NOW = '2026-11-23T02:25:00Z';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };
/** The codec version, first in every 3D view's query. */
const V2 = { v: '2' };
/** A moment opens paused (a v2 `t` without `r`). */
const PAUSED = { t: writeTime(Date.parse(FIXTURE_NOW)) };
/** Presentation and developer keys, last, as the address bar keeps them. */
const SHOT = { nohl: '1', shot: '1' };
/** A moment inside the S1 variant's storm, four hours before the fixture time, paused. */
const IN_STORM = { t: writeTime(Date.parse(FIXTURE_NOW) - 4 * 3600e3) };

/** Text recorded per page when a view names no `hud` list. Hidden elements are skipped. */
export const DEFAULT_HUD = {
  '': [
    '#timeline',
    '#evchip',
    '#nowcard',
    '#toolbar',
    '#legrow',
    '#left',
    '#drawer',
    '#card',
    '#spotcap',
    '#tabbar',
    '#places',
    '#sharepop',
    '#labels',
  ],
  'explorer/': ['#place', '#guide', '#particle-note', '#chart-title', '#failure'],
  'mission/': ['#title', '#plan', '#challenge', '#wx'],
};

export const VIEWS = [
  {
    name: 'belts',
    path: '',
    query: { ...V2, ...PAUSED, c: '11re_205_18', l: 'belts', ...SHOT },
    viewport: { width: 1200, height: 630 },
    hideUi: true,
  },
  {
    name: 'everything-inner',
    path: '',
    query: { ...V2, ...PAUSED, f: 'sun', c: '3.2au_215_22', ...SHOT },
    viewport: DESKTOP,
    hideUi: true,
  },
  {
    name: 'heliosphere',
    path: '',
    query: { ...V2, ...PAUSED, f: 'voyager1', ...SHOT },
    viewport: DESKTOP,
    hideUi: true,
  },
  {
    name: 'iss-follow',
    path: '',
    query: { ...V2, ...PAUSED, f: 'iss', ...SHOT },
    viewport: DESKTOP,
    hideUi: true,
  },
  {
    name: 'sep-event',
    path: '',
    query: {
      ...V2,
      ...PAUSED,
      r: '600',
      p: '1',
      f: 'sun',
      c: '2.3au_285_55',
      l: 'storm',
      e: '2003oct28_X17_W60_3600',
      ...SHOT,
    },
    viewport: DESKTOP,
    hideUi: true,
  },
  {
    name: 'emphasis',
    path: '',
    query: { ...V2, ...PAUSED, s: 'gcrp', ...SHOT },
    viewport: DESKTOP,
  },
  {
    name: 'ui-desktop',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: DESKTOP,
  },
  {
    name: 'ui-desktop-s1',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: DESKTOP,
    live: 's1',
  },
  {
    name: 'replay-s1',
    path: '',
    query: { ...V2, ...IN_STORM, ...SHOT },
    viewport: DESKTOP,
    live: 's1',
  },
  {
    name: 'now-details',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: DESKTOP,
    actions: [{ click: '#now-open' }],
  },
  {
    name: 'dose-panel',
    path: '',
    query: { ...V2, f: 'iss', u: 'dose', ...SHOT },
    viewport: DESKTOP,
  },
  {
    name: 'spectra-panel',
    path: '',
    query: { ...V2, f: 'iss', u: 'spectra', ...SHOT },
    viewport: DESKTOP,
  },
  {
    name: 'layers-drawer',
    path: '',
    query: { ...V2, u: 'layers', ...SHOT },
    viewport: DESKTOP,
  },
  {
    name: 'time-panel',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: DESKTOP,
    live: 's1',
    actions: [{ click: '#tl-date' }, { wait: 1500 }],
  },
  {
    name: 'tour-voyager',
    path: '',
    query: { ...V2, tour: '5', ...SHOT },
    viewport: DESKTOP,
  },
  {
    name: 'tour-now',
    path: '',
    query: { ...V2, tour: '1', ...SHOT },
    viewport: PHONE,
    touch: true,
  },
  {
    name: 'share-popover',
    path: '',
    query: { ...V2, f: 'mars', ...SHOT },
    viewport: DESKTOP,
    actions: [{ click: '#tb-share' }],
  },
  {
    name: 'phone-live',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: PHONE,
    touch: true,
  },
  {
    name: 'phone-time',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: PHONE,
    touch: true,
    live: 's1',
    actions: [{ click: '#tl-date' }, { wait: 1500 }],
  },
  {
    name: 'phone',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: PHONE,
    touch: true,
    actions: [{ click: '#tab-layers' }],
  },
  {
    name: 'phone-dose',
    path: '',
    query: { ...V2, f: 'iss', ...SHOT },
    viewport: PHONE,
    touch: true,
    actions: [{ click: '#tab-dose' }],
  },
  {
    name: 'phone-places',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: PHONE,
    touch: true,
    actions: [{ click: '#tab-places' }],
  },
  {
    name: 'phone-now',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: PHONE,
    touch: true,
    actions: [{ click: '#now-bar' }],
  },
  {
    name: 'phone-landscape',
    path: '',
    query: { ...V2, ...SHOT },
    viewport: LANDSCAPE,
    touch: true,
    actions: [{ click: '#tab-places' }],
  },
  // Fly to Mars (mars-game T12): its title with the frozen live data, the plan of a cycle 23
  // window, and the title a result link opens (the challenge, at a fixed seed).
  {
    name: 'mission-title',
    path: 'mission/',
    query: {},
    viewport: DESKTOP,
  },
  {
    name: 'mission-plan',
    path: 'mission/',
    query: { m: 'w', w: '2003' },
    viewport: DESKTOP,
    actions: [{ click: '#go-now' }],
  },
  {
    name: 'mission-result-link',
    path: 'mission/',
    query: { v: '1', m: 'w', w: '2003', tr: 'eco', wall: '20', s: '20030608', r: '290_5_1' },
    viewport: PHONE,
    touch: true,
  },
  {
    name: 'explorer',
    path: 'explorer/',
    query: {},
    viewport: DESKTOP,
  },
  {
    name: 'explorer-shield',
    path: 'explorer/',
    query: {},
    viewport: DESKTOP,
    actions: [{ select: ['#shield', '10'] }],
  },
];

/** The view with defaults filled in. */
export function resolveView(v) {
  return {
    time: FIXTURE_NOW,
    settleMs: 3000,
    actions: [],
    hud: DEFAULT_HUD[v.path] || [],
    ...v,
  };
}

/** The address of a view relative to the site root, for the report. */
export function viewHref(v) {
  const q = typeof v.query === 'string' ? v.query : new URLSearchParams(v.query || {}).toString();
  return (v.path || '') + (q ? '?' + q : '');
}
