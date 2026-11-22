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
 *   hud        selectors whose visible text is recorded in hud.txt (defaults by page below)
 *
 * Queries are legacy ones until the v2 codec lands (docs/architecture: state and links), then v2.
 * Every scene view passes nohl=1, so the idle highlights never fire. The live data are the frozen
 * directory tools/visual/fixtures/live, served at /live/, taken at FIXTURE_NOW.
 */

/** When the frozen live data were fetched; every feed in the fixture is current at this time. */
export const FIXTURE_NOW = '2026-11-22T18:30:00Z';

const RE_AU = 6371 / 1.495978707e8;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const PAUSED = { t: FIXTURE_NOW, pause: '1', nohl: '1' };

/** Text recorded per page when a view names no `hud` list. Hidden elements are skipped. */
export const DEFAULT_HUD = {
  '': [
    '#bar',
    '#wx',
    '#wxpop',
    '#scale',
    '#legend',
    '#probe',
    '#dose',
    '#dstrip',
    '#card',
    '#spotcap',
    '#mtabs',
    '#labels',
  ],
  'explorer/': ['#meta', '#tiles', '#flags', '#chart-title'],
};

export const VIEWS = [
  {
    name: 'belts',
    path: '',
    query: {
      focus: 'earth',
      dist: String(11 * RE_AU),
      az: '205',
      el: '18',
      preset: 'Radiation belts',
      ...PAUSED,
    },
    viewport: { width: 1200, height: 630 },
    hideUi: true,
  },
  {
    name: 'everything-inner',
    path: '',
    query: { preset: 'Everything', focus: 'sun', dist: '3.2', az: '215', el: '22', ...PAUSED },
    viewport: DESKTOP,
    hideUi: true,
  },
  {
    name: 'heliosphere',
    path: '',
    query: { focus: 'voyager1', ...PAUSED },
    viewport: DESKTOP,
    hideUi: true,
  },
  {
    name: 'iss-follow',
    path: '',
    query: { focus: 'iss', ...PAUSED },
    viewport: DESKTOP,
    hideUi: true,
  },
  {
    name: 'sep-event',
    path: '',
    query: {
      preset: 'Solar storm',
      event: 'sep2003_oct28',
      tau: '3600',
      focus: 'sun',
      dist: '2.3',
      az: '285',
      el: '55',
      ...PAUSED,
    },
    viewport: DESKTOP,
    hideUi: true,
  },
  {
    name: 'emphasis',
    path: '',
    query: { spot: 'gcr_p', ...PAUSED },
    viewport: DESKTOP,
  },
  {
    name: 'ui-desktop',
    path: '',
    query: { nohl: '1' },
    viewport: DESKTOP,
  },
  {
    name: 'wx-popover',
    path: '',
    query: { nohl: '1' },
    viewport: DESKTOP,
    actions: [{ click: '#wx' }],
  },
  {
    name: 'dose-panel',
    path: '',
    query: { focus: 'iss', dose: '1', nohl: '1' },
    viewport: DESKTOP,
  },
  {
    name: 'tour-3',
    path: '',
    query: { tour: '3', nohl: '1' },
    viewport: DESKTOP,
  },
  {
    name: 'phone',
    path: '',
    query: { nohl: '1' },
    viewport: PHONE,
    touch: true,
    actions: [{ click: '#m-layers' }],
  },
  {
    name: 'phone-dose',
    path: '',
    query: { focus: 'iss', nohl: '1' },
    viewport: PHONE,
    touch: true,
    actions: [{ click: '#m-dose' }],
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
