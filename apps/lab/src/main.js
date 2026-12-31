import { sweep } from './sweep.js';
import { geometry } from './geometry.js';
import { studio } from './studio.js';
import { initTerms } from '../../shared/terms/terms.js';
import { fullscreenKind, fullscreenLabel, toggleFullscreen } from '../../shared/fullscreen.js';

const params = new URLSearchParams(location.search);
// Retain shared geometry experiments, including the Hall's original ?view=beam links.
const classic =
  params.get('mode') === 'geometry' ||
  (!params.has('mode') &&
    ['b', 'p', 'target', 'seed', 'view', 'replay', 'energy', 'scale', 't'].some((k) => params.has(k)));
document.querySelector('main').hidden = !classic;
const impact = params.get('mode') === 'impact';
document.getElementById('studio').hidden = classic || impact;
document.getElementById('sweep').hidden = !impact;
// One page bar for the three modes: the experiments, this mode's beam and help.
document.getElementById('beam').hidden = classic;
document.getElementById('setup').hidden = !classic;
document.getElementById('beamChoice').hidden = classic || impact;
document.getElementById('bRun').hidden = !impact;
if (!classic)
  document.getElementById(impact ? 'impactLink' : 'eventsLink').setAttribute('aria-current', 'page');
if (classic) geometry();
else if (impact) sweep(params);
else studio(params);
if (fullscreenKind() === 'button') {
  const button = document.getElementById('fullscreen');
  const label = () => (button.textContent = fullscreenLabel());
  button.hidden = false;
  button.onclick = () => {
    document.getElementById('labNav').close();
    toggleFullscreen();
  };
  document.addEventListener('fullscreenchange', label);
  label();
}
initTerms();
