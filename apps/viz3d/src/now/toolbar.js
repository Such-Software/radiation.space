/**
 * The toolbar at the top right (live-ux 5.1): Layers, Dose and spectra and Share, with the site
 * group beside it (Learn and Play are links; More is a menu). It is in
 * the page's first script, so it is there with the Now card before the 3D scene has loaded; the
 * buttons call named actions on RS_APP that the scene registers (layers, dose, share), and their
 * pressed state follows the panels the scene reports ('panels'). Until an action exists its button
 * does nothing; Share (here and in a phone's Now header) stays hidden until the scene provides it.
 */
import { mountMore } from './more.js';

const $ = (id) => document.getElementById(id);

/** Mount the toolbar and the More menu. */
export function mountToolbar(rs) {
  const bar = $('toolbar');
  if (!bar) return null;
  const more = mountMore(rs);
  $('tb-layers').addEventListener('click', () => rs.actions.layers?.());
  $('tb-dose').addEventListener('click', () => rs.actions.dose?.());
  $('tb-share').addEventListener('click', () => rs.actions.share?.($('tb-share')));
  $('tb-more').addEventListener('click', () => more.toggle($('tb-more')));
  rs.on('panels', ({ left, right }) => {
    $('tb-layers').setAttribute('aria-pressed', String(left === 'layers'));
    $('tb-dose').setAttribute('aria-pressed', String(!!right));
  });
  // Share: the toolbar's on a desktop, the Now header's on a phone, once the scene has it
  $('now-share')?.addEventListener('click', () => rs.actions.share?.($('now-share')));
  rs.when('share', () => {
    $('tb-share').hidden = false;
    $('now-share').hidden = false;
    $('nowcard').classList.add('can-share');
  });
  return { more };
}
