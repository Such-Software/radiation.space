/**
 * The films tools/render-films.mjs records: each one a starting view (as in views.mjs) and steps a
 * visitor could do by hand. A film is plain data:
 *
 *   name   unique; names the output files
 *   what   one line: what the film shows
 *   view   { path, query } of the page it opens on, in a 1920 x 1080 window
 *   scale  device pixels per CSS pixel the page is drawn at before scaling down to the film
 *          (default 2); 3 keeps a film sharp when it pushes in on a card
 *   clock  'station-noon': start the clock at the latest moment, up to one orbit back, when the
 *          Space Station is over the middle of the day side (else it may fly over a dark Earth)
 *   hide   selectors hidden for the film: what follows the pointer and would distract ('#tip')
 *   steps  in order:
 *            { hold: ms }                          let the page run
 *            { wheel: travel, over: ms, at: [x, y] }  turn the wheel (positive pulls back);
 *                                                  a page drawn at scale 2 zooms half as far per unit
 *            { drag: [dx, dy], over: ms, from: [x, y] }  drag with the button down
 *            { click: selector, over: ms, after: ms }    move the pointer there, click, wait
 *            { point: selector, over: ms }         move the pointer there
 *            { select: [selector, value] }         set a control's value
 *            { key: 'k', after: ms }               press a key
 *            { spot: selector | false, pad: px }   dim the page around one element, or lift the dimming
 *            { push: selector | 'out', over: ms, pad: px }  move the frame onto an element, or back out
 *            { goto: 'mission/' }                  open another page of the site (a cut)
 *            { cursor: false }                     hide the pointer
 *
 * Every film is one idea, starts and ends on a still hold (handles for the edit) and rests between
 * its moves, so it can be cut at a rest.
 */
export const FILMS = [
  {
    name: 'station-to-solar-system',
    what: 'The 3D view with its panels hidden: the Space Station, the whole Earth, then the inner planets',
    view: { path: '', query: 'focus=iss&shot=1' },
    clock: 'station-noon',
    hide: ['#tip'],
    steps: [
      { key: 'h' },
      { hold: 2500 },
      { wheel: 6600, over: 6000 },
      { hold: 600 },
      { drag: [-240, 50], over: 4500 },
      { hold: 600 },
      { wheel: 23000, over: 9000 },
      { drag: [-220, 120], over: 4500 },
      { hold: 2500 },
    ],
  },
  {
    name: 'live-card',
    what: 'The live card: space weather now, then the dose now',
    scale: 3,
    view: { path: '', query: 'shot=1' },
    hide: ['#tip'],
    steps: [
      { hold: 1500 },
      { push: '#nowcard', over: 2000, pad: 70 },
      { hold: 1000 },
      { spot: '#now-head', pad: 10 },
      { hold: 2500 },
      { spot: '#now-rows', pad: 6 },
      { hold: 2500 },
      { spot: '#now-dose', pad: 6 },
      { hold: 4000 },
      { spot: false },
      { hold: 1500 },
    ],
  },
  {
    name: 'explorer',
    what: 'The spectrum explorer: raise the orbit into the proton belt and watch the spectrum change',
    view: { path: 'explorer/', query: '' },
    steps: [
      { hold: 2000 },
      { spot: '#circ-ctrls', pad: 10 },
      { hold: 1200 },
      { select: ['#alt', '1400'], after: 1500 },
      { spot: '#tiles', pad: 8 },
      { hold: 2500 },
      { spot: false },
      { cursor: false },
      { push: '#chart', over: 2000, pad: 30 },
      { hold: 3500 },
    ],
  },
  {
    name: 'mars-plan',
    what: 'The Fly to Mars game: the title, then the plan, where a thicker wall barely lowers the dose',
    view: { path: 'mission/', query: '' },
    steps: [
      { hold: 2500 },
      { click: '#go-now', after: 2500 },
      { spot: '#row-wall', pad: 10 },
      { hold: 1500 },
      { click: '#walls > :nth-child(5)', after: 1500 },
      { cursor: false },
      { spot: '#summary', pad: 6 },
      { hold: 4000 },
      { spot: false },
      { hold: 1500 },
    ],
  },
];
