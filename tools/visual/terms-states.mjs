/** The page states the terms audit opens: [name, address, what to do there]. */
const lessons =
  'atom ion radiation photon spectrum infrared visible ultraviolet ionization xray-gamma interactions silicon protons beams alpha-sources stopping water fragments plasma acceleration sun';
const click = (sel) => (page) => page.locator(`${sel}:visible`).first().click();
export const STATES = {
  home: [
    ['first screen', ''],
    ['dose', '?v=2&u=dose'],
    ['layers', '?v=2&u=layers'],
    ['places', '?v=2&u=places'],
    ['time', '?v=2&u=time'],
  ],
  primer: [['cover', 'particles/'], ...lessons.split(' ').map((id) => [id, `particles/?lesson=${id}`])],
  explorer: [
    ['protons', 'explorer/'],
    ['iron', 'explorer/?sp=iron'],
    [
      'all panels',
      'explorer/',
      (page) => page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true))),
    ],
  ],
  lab: [
    ['reaction', 'lab/?mode=events'],
    ['analyze', 'lab/?mode=events', click('#analyze, #inspectSmall')],
    ['geometry', 'lab/?mode=geometry'],
    ['yields', 'lab/?mode=impact'],
  ],
  collisions: [
    ['wall', 'collisions/?scene=wall&moment=impact'],
    ['atmosphere', 'collisions/?scene=atmosphere'],
    ['track', 'collisions/?scene=wall&particle=Fe56&track=340'],
  ],
  silicon: ['sweep', 'beam', 'deposits', 'pulse', 'damage'].map((m) => [m, `silicon/?mode=${m}`]),
  mission: [
    ['title', 'mission/'],
    ['plan', 'mission/', click('#go-now')],
  ],
};
