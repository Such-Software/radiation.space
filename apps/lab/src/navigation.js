const menu = document.getElementById('labNav');
export function bindNavigation(pause) {
  for (const button of document.querySelectorAll('.lab-menu')) {
    button.onclick = () => {
      pause();
      menu.showModal();
      menu.scrollTop = 0;
    };
  }
  document.getElementById('toAim').onclick = pause;
  // History can restore the whole page, including an open modal.
  window.addEventListener('pagehide', () => menu.close());
}

// Carry an independent reaction bookmark through any number of geometry changes.
// Always construct a local query, even when opening a shared link.
export function updateLinks(setup, source) {
  const bookmark = new URLSearchParams(source);
  const back = new URLSearchParams({ mode: 'events' });
  if (bookmark.has('run')) {
    for (const key of ['run', 'event', 'frame', 'view', 't', 'product', 'family'])
      if (bookmark.has(key)) back.set(key, bookmark.get(key));
  } else if (
    setup.target === 'Al27' &&
    ['He4', 'C12', 'Fe56'].includes(setup.p) &&
    [0.2, 1].includes(setup.energy)
  ) {
    back.set('run', setup.p + '-' + setup.energy);
    back.set('frame', setup.frame);
  }
  for (const link of document.querySelectorAll('#eventsLink,#navEvents')) link.href = '?' + back;
  for (const link of document.querySelectorAll('[data-offset],#navWall')) {
    const wall = link.id === 'navWall';
    const b = link.dataset.offset || '0.6';
    const params = new URLSearchParams({
      mode: 'geometry',
      ...setup,
      b,
      view: Number(b) > 1 ? 'side' : 'beam',
    });
    if (wall) {
      params.set('replay', 'wall');
      if (!document.getElementById('studio').hidden) params.set('return', 'events');
    } else params.set('play', '1');
    if (bookmark.has('run')) params.set('from', back);
    link.href = '?' + params;
  }
}
