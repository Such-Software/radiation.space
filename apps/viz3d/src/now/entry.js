/**
 * The page's first script (`now`): the one live poll and the Now card, small enough (under 20 kB
 * gzip, checked by tools/build-site.mjs) that the measured space weather is on screen before the
 * 3D scene has downloaded. It creates globalThis.RS_APP (rsapp.js), which the scene's script,
 * loaded after it, attaches to.
 */
import { rsApp } from './rsapp.js';
import { createLive } from '../live.js';
import { mountNow } from './card.js';
import { mountToolbar } from './toolbar.js';
import { registerWorker } from './pwa.js';

const rs = rsApp();
rs.live ||= createLive();
mountNow(rs);
mountToolbar(rs);
registerWorker();
