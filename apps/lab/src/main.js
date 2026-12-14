import { geometry } from './geometry.js';
import { studio } from './studio.js';

const params = new URLSearchParams(location.search);
// Retain shared geometry experiments, including the Hall's original ?view=beam links.
const classic =
  params.get('mode') === 'geometry' ||
  (!params.has('mode') &&
    ['b', 'p', 'target', 'seed', 'view', 'replay', 'energy', 'scale', 't'].some((k) => params.has(k)));
document.querySelector('main').hidden = !classic;
document.getElementById('studio').hidden = classic;
if (classic) geometry();
else studio(params);
