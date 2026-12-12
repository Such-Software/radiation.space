/**
 * The films tools/render-films.mjs records: each one a starting view (as in views.mjs) and steps a
 * visitor could do by hand. A film is plain data:
 *
 *   name   unique; names the output files
 *   what   one line: what the film shows
 *   view   { path, query } of the page it opens on, in a 1920 x 1080 window
 *   scale  device pixels per CSS pixel (default 1); 3 keeps a film sharp when it pushes in on a card
 *   hide   selectors hidden for the film: what follows the pointer and would distract ('#tip')
 *   steps  in order:
 *            { hold: ms }                          let the page run
 *            { wheel: travel, over: ms, at: [x, y] }  turn the wheel (positive pulls back)
 *            { drag: [dx, dy], over: ms, from: [x, y] }  drag with the button down
 *            { click: selector, over: ms, after: ms }    move the pointer there, click, wait
 *            { point: selector, over: ms }         move the pointer there
 *            { select: [selector, value] }         set a control's value
 *            { key: 'k', after: ms }               press a key
 *            { push: selector | 'out', over: ms, pad: px }  move the frame onto an element, or back out
 *            { goto: 'mission/' }                  open another page of the site (a cut)
 *            { cursor: false }                     hide the pointer
 */
export const FILMS = [
  {
    name: 'station-to-solar-system',
    what: 'The 3D view: from the Space Station out to the planets',
    view: { path: '', query: 'focus=iss&shot=1' },
    hide: ['#tip'],
    steps: [
      { hold: 2000 },
      { wheel: 3600, over: 5000 },
      { drag: [-260, 60], over: 3000 },
      { wheel: 12000, over: 8000 },
      { drag: [-300, 120], over: 4000 },
    ],
  },
  {
    name: 'live-card',
    what: 'The live card: space weather now and the dose now',
    scale: 3,
    view: { path: '', query: 'shot=1' },
    steps: [
      { hold: 1500 },
      { push: '#nowcard', over: 2000, pad: 60 },
      { hold: 5000 },
      { click: '#now-open', after: 800 },
      { cursor: false },
      { push: '#nowcard', over: 1500, pad: 40 },
      { hold: 5000 },
    ],
  },
  {
    name: 'explorer-and-mars',
    what: 'The spectrum explorer, then the opening of the Fly to Mars game',
    view: { path: 'explorer/', query: '' },
    steps: [
      { hold: 2000 },
      { select: ['#alt', '1400'], after: 2500 },
      { select: ['#phi', '1100'], after: 2500 },
      { cursor: false },
      { goto: 'mission/' },
      { hold: 3000 },
      { click: '#go-now', after: 3500 },
      { click: '#launch', after: 8000 },
    ],
  },
];
