import { fullscreenKind, fullscreenLabel, toggleFullscreen } from '../../shared/fullscreen.js';
import { initTerms } from '../../shared/terms/terms.js';
import { emblem } from '../../particles/src/guide/tiles.js';
/**
 * The 3D explorer, wired together. Each module installs itself on the app context (app.js) in the
 * order the scene and the interface are built, the boot (boot.js) acts on the decoded address, the
 * history (state/history.js) keeps the address bar in step with the view, and the frame loop
 * (loop.js) runs the modules' frame steps. docs/architecture/overview.md maps the modules.
 */
import { offerHook } from './testhook.js';
import { createStore } from './state/store.js';
import { createApp, expose } from './app.js';
import { installTime } from './time.js';
import { mountDetails } from './now/details.js';
import { installTimeline } from './now/timeline.js';
import { installTimePanel } from './now/timepanel.js';
import { installControls } from './hud/controls.js';
import { installScale } from './hud/scale.js';
import { installPanels } from './hud/panels.js';
import { installSheets } from './hud/sheets.js';
import { installPlaces } from './now/places.js';
import { installShare } from './now/share.js';
import { decode, encode, toShareState } from './state/url.js';
import { installHistory } from './state/history.js';
import { runBoot, applyShare } from './boot.js';
import { shareUrl } from '../../shared/share.js';
import { installLive } from './live/conditions.js';
import { installAdjust } from './live/adjust.js';
import { rsApp } from './now/rsapp.js';
import { createChart } from '../../shared/chart/chart.js';
import { FLAGS } from '../../shared/inputs/flags.js';
import { installRenderer } from './scene/renderer.js';
import { installWorld } from './scene/world.js';
import { installEmphasis } from './scene/emphasis.js';
import { installPopulations } from './scene/populations.js';
import { installStorm } from './story/storm.js';
import { installFlight } from './scene/flight.js';
import { installLabels } from './hud/labels.js';
import { installEarthSats } from './scene/earthsats.js';
import { installPointer } from './input/pointer.js';
import { installKeys } from './input/keys.js';
import { installCards } from './story/cards.js';
import { installTour } from './story/tour.js';
import { installHighlights } from './story/highlights.js';
import { installIntro } from './story/intro.js';
import { installCoach } from './story/coach.js';
import { createLoop } from './loop.js';
import { deviceTier } from './scene/tier.js';

const $ = (id) => document.getElementById(id);

// The page's own parts first: they work without the 3D view.
rsApp().provide('mountDetails', mountDetails);
initTerms();
const full = $('mm-full');
full.hidden = fullscreenKind() !== 'button';
document.addEventListener('fullscreenchange', () => (full.textContent = fullscreenLabel()));
rsApp().actions.fullscreen = () => toggleFullscreen();
for (const link of document.querySelectorAll('#moremenu [data-art]')) link.prepend(emblem(link.dataset.art));

// ------------------------------------------------------------------ state
// The address, decoded once (state/url.js): the initial state, the boot actions and the developer
// parameters. Nothing else reads the query.
const link = decode(new URLSearchParams(location.search));
const store = createStore(link.state);
const st = store.state;
// The context the modules share (app.js): the store, the state, and the entry points each module
// publishes.
const app = createApp({ store });
// A slow touch device draws half the tracers and starts without the glow (scene/tier.js).
app.tier = deviceTier();
if (app.tier === 'low') st.glow = false;
expose(app, {
  link: () => link,
  canvas: () => canvas,
});

// ------------------------------------------------------------------ the scene
const { canvas, resize, render } = installRenderer(app);
const world = installWorld(app);
installEmphasis(app);
const populations = installPopulations(app);
const flight = installFlight(app);
const labels = installLabels(app);
const earthsats = installEarthSats(app);

// ------------------------------------------------------------------ panels, pointer, cards, clock, controls
const panels = installPanels(app);
const pointer = installPointer(app);
installCards(app);
installTour(app);
const time = installTime(app);
const hud = installControls(app);
const timeline = installTimeline(app);
installTimePanel(app);
const loop = createLoop(app, {
  // A frame step that keeps failing leaves a still picture; say so, with the way out.
  onStuck() {
    const t = document.getElementById('toast') || document.body.appendChild(document.createElement('div'));
    t.id = 'toast';
    t.setAttribute('role', 'alert');
    t.textContent = 'The 3D view stopped drawing. Reload the page to restart it.';
    t.classList.add('on');
  },
});
installHighlights(app);
installIntro(app);
installCoach(app);
installStorm(app);
const scale = installScale(app);
installKeys(app);

if (link.dev.debug)
  window.addEventListener('error', (e) => {
    document.body.dataset.err = (e.message || '') + ' @' + (e.lineno || '') + ':' + (e.colno || '');
  });

// ------------------------------------------------------------------ small screens, live conditions, model inputs
installSheets(app);
installPlaces(app);
const liveCond = installLive(app);
installAdjust(app);
// The Now card (the page's first script) draws its Details charts with the chart component, which
// is too large for that script: the scene hands it over.
rsApp().provide('createChart', createChart);
// The flags' words likewise (now/derived.js useFlagWords).
rsApp().provide('flags', FLAGS);

// ------------------------------------------------------------------ boot
/**
 * The panel a link reopens: the shortcuts, the time panel, the Dose and spectra drawer on its tab,
 * the Now card's Details (the Now sheet on a phone), Places or Layers.
 */
function openPanel() {
  const body = document.body;
  if ($('help').classList.contains('open')) return 'help';
  if (app.timePanelOpen?.()) return 'time';
  const right = body.dataset.right;
  if (right === 'dose' || right === 'spectra') return right;
  if (body.classList.contains('now-open') || body.classList.contains('now-sheet')) return 'now';
  if (body.dataset.left === 'places') return 'places';
  return body.dataset.left ? 'layers' : null;
}
/** The share state of the view now (state/url.js): the state, the settled camera, the panel, the tour and card. */
const shareState = () =>
  toShareState(st, {
    cam: app.camView(),
    panel: openPanel(),
    tour: app.tour ? app.tour.i : null,
    spot: app.spotId,
    ...app.dose.choice(),
  });
Object.assign(app, { shareState, applyShare: (share, opts) => applyShare(app, share, opts) });
installShare(app);
// The address bar follows the view from here on (state/history.js); a legacy address is rewritten
// once as the v2 link of what it opened, after its boot actions settle.
const hist = installHistory(app);
const ready = runBoot(app, link).then(() => {
  if (link.boot.watch === 'storm') {
    app.endIntro(true);
    app.applyPreset('Solar storm');
  }
  hist.rewrite();
  hist.start();
});
loop.start({
  labels,
  time,
  world,
  renderer: { resize, render },
  flight,
  populations,
  earthsats,
  pointer,
  // frame step 18: the scale line, the timeline's clock and the conditions at the clock's time
  scale: {
    update(F) {
      scale.update(F);
      timeline.update(F);
      liveCond.update(F);
    },
  },
  hud,
  panels,
});
// The public surface, for a native shell and for tools: open an address, the link to this view,
// the share state. Debug handles are added only when the address asks for them.
/* global __VERSION__, __REVISION__ */
window.radiationSpace = {
  version: typeof __VERSION__ === 'string' ? __VERSION__ : 'dev',
  revision: typeof __REVISION__ === 'string' ? __REVISION__ : 'dev',
  ready,
  navigate: hist.navigate,
  shareUrl: () => shareUrl(encode(shareState())),
  snapshot: () => JSON.parse(JSON.stringify(shareState())),
  ...(link.dev.debug ? { state: st, flyTo: app.flyTo, ringProjection: app.ringProj } : {}),
};
// A state snapshot for regression tooling, offered only to a harness that asked for it (testhook.js).
offerHook(st, () => ({
  tour: app.tour && app.tour.i,
  card: app.card.classList.contains('open') ? app.card.querySelector('.ct')?.textContent || '' : null,
  intro: !!app.intro,
  flight: !!app.flight,
  tier: app.tier,
}));
