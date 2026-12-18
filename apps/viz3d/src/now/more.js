/**
 * More (live-ux 8): everything that is not live data, a place, a population or the numbers about
 * a place, in one menu. The tour, the Mars game, the spectrum explorer, how it works, the sources,
 * the shortcuts, and the version and disclaimer at its foot. A popover from the toolbar on a
 * desktop; on a phone, from the tab bar, a sheet above it. Its items are in index.html (the links
 * carry the site's root); the tour and the shortcuts are actions the scene registers.
 */
import { openPop, closePop, isPopOpen } from './pop.js';
import { PHONE } from './media.js';

const $ = (id) => document.getElementById(id);

/** Mount the More menu; rs.actions.more(anchor) toggles it. */
export function mountMore(rs) {
  const menu = $('moremenu');
  const phone = matchMedia(PHONE);
  menu.querySelector('.rs-menu-trigger')?.setAttribute('role', 'menuitem');
  function toggle(anchor) {
    if (isPopOpen(menu)) {
      closePop();
      return;
    }
    const sheet = phone.matches;
    menu.classList.toggle('as-sheet', sheet);
    openPop(menu, anchor, {
      side: sheet ? 'top' : 'bottom',
      align: 'end',
      sheet,
      onClose: () => rs.emit('more', false),
    });
    rs.emit('more', true);
    menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (e.target.closest('[role="menuitem"]')) closePop();
    if (b) rs.actions[b.dataset.act]?.();
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...menu.querySelectorAll('[role="menuitem"]')].filter((b) => b.offsetWidth);
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    e.preventDefault();
  });
  rs.actions.more = toggle;
  return { toggle };
}
