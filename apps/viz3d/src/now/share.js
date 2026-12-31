/**
 * Share (live-ux 9): one button per layout (the toolbar's on a desktop, the Now header's on a
 * phone), the S key, and More › Share options on a phone.
 *
 * Where the page runs in a native shell its bridge shares; on a touch screen with a system share
 * sheet that opens at once, with the defaults; otherwise the share popover opens: Live (or "Now
 * instead" off live) or This moment, whether the camera, place and layers go with it, the link,
 * Copy link and Save image. The link is always on the public site (apps/shared/share.js), and
 * the words that go with it are composed when the visitor shares, with their time (shareText).
 *
 * During the tour a share is of the view on screen without the tour, with the visitor's own
 * display switches rather than the stop's. Save image draws a frame and reads it in the same task,
 * so the renderer keeps no drawing buffer for it.
 */
import { share, shareUrl, shareText, SHARE_TITLE, dayText, clockText } from '../../../shared/share.js';
import { saveBlob } from '../../../shared/save.js';
import { PRESETS } from '../layers.js';
import { encode } from '../state/url.js';
import { writeTime } from '../state/codec.js';
import { defaultShare, layersOf, sameLayers } from '../state/schema.js';
import { PROBE_BY_KEY } from '../spacecraft.js';
import { headline } from './model.js';
import { doseNow, dose2 } from './derived.js';
import { eventDate } from '../flares.js';
import { openPop, closePop, isPopOpen } from './pop.js';
import { rsApp } from './rsapp.js';
import { PHONE } from './media.js';
import * as SR from '../../../../model/index.js';

/** What a view of a preset shows, for the share text when nothing measured is said. */
const PRESET_TEXT = {
  'Radiation belts': "Earth's radiation belts in 3D",
  'Inner heliosphere': 'The solar wind, cosmic rays and Jovian electrons of the inner heliosphere, in 3D',
  'Jovian electrons': "Jupiter's electrons along the Parker spiral, in 3D",
  'Cosmic rays near Earth': "Cosmic rays near Earth and the field's shield, in 3D",
  'Solar storm': "A solar storm's photons, neutrons and protons, in 3D",
};

/** The words for the view itself: its preset, else where it is. Pure. */
export function viewText({ layers, focus, follow, bodyName }) {
  for (const [name, text] of Object.entries(PRESET_TEXT))
    if (sameLayers(layers, PRESETS[name].layers)) return text;
  if (follow) return 'Space radiation along a spacecraft orbit around Earth, in 3D';
  if (focus === 'free') return 'Space radiation from the Sun to the heliopause, in 3D';
  return `Space radiation around ${bodyName || 'Earth'}, in 3D`;
}

/** Install Share on the app: rs.actions.share(anchor) and shareOptions(); provides 'share'. */
export function installShare(app) {
  const { st, $ } = app;
  const rs = rsApp();
  const pop = $('sharepop');
  const phone = matchMedia(PHONE);
  const coarse = matchMedia('(pointer: coarse)');
  let choice = { moment: false, place: true };
  let image = null; // Promise<Blob|null>: the frame when the popover opened

  // ---------------------------------------------------------------- what is shared
  /** The share state for a choice: the view as it is, or the present, with or without its place. */
  function stateFor({ moment, place }) {
    let s = app.shareState();
    // the tour's stop is shown, not shared: the view, with the visitor's own display switches
    if (s.tour !== null) s = { ...s, tour: null, ctx: app.userCtx ? [...app.userCtx] : s.ctx };
    // An open sheet is the sender's, not the view: only the drawer a sender means to show travels.
    s = { ...s, spot: null, panel: s.panel === 'dose' || s.panel === 'spectra' ? s.panel : null };
    if (moment) s = { ...s, live: false, playing: false };
    else s = { ...s, live: true };
    if (!place) {
      const d = defaultShare(Date.now());
      for (const k of [
        'focus',
        'free',
        'follow',
        'cam',
        'orbit',
        'layers',
        'ctx',
        'pin',
        'wall',
        'dur',
        'panel',
      ])
        s[k] = d[k];
    }
    return s;
  }
  const urlFor = (c) => shareUrl(encode(stateFor(c)));

  /** The words that go with the link (apps/shared/share.js shareText). */
  function textFor({ moment }) {
    const now = Date.now();
    const live = !moment || st.live;
    const summary = rs.live && rs.live.summary;
    const bodyName = (app.NAV.find((n) => n.key === st.focus) || PROBE_BY_KEY[st.focus] || {}).name;
    const view = viewText({ layers: layersOf(st.on), focus: st.focus, follow: st.follow, bodyName });
    const event = st.event.on ? eventDate(SR.EVENTS[st.event.key]?.label) : null;
    if (live && !event) {
      const h = headline(summary, now);
      const storm = h.scale ? { title: h.title, measured: h.line.split(' · ')[0] } : null;
      const d = h.scale ? null : doseNow({ summary, full: null, now });
      const iss = d && d.ok ? d.places.find((p) => p.id === 'iss') : null;
      return shareText({
        mode: 'live',
        ms: now,
        storm: h.known ? storm : null,
        quiet: h.known && !h.scale,
        dose: iss ? dose2(iss.mSv_day) : null,
        view,
      });
    }
    const mode = rs.last('mode') === 'recorded' ? 'recorded' : 'modeled';
    return shareText({ mode, ms: st.ms, event, view });
  }
  const payload = (c) => ({ title: SHARE_TITLE, text: textFor(c), url: urlFor(c) });

  // ---------------------------------------------------------------- the popover
  function render() {
    const off = !st.live;
    pop.innerHTML = `<div class="sp-head"><h2 id="sp-title">Share this view</h2><button type="button" class="x" id="sp-x" aria-label="Close">×</button></div>
      <div class="sp-opts" role="radiogroup" aria-labelledby="sp-title">
        <label class="sp-opt"><input type="radio" name="sp-when" value="live"${choice.moment ? '' : ' checked'} /><span><b>${off ? 'Now instead' : 'Live'}</b><span class="sp-sub">opens on whatever is happening</span></span></label>
        <label class="sp-opt"><input type="radio" name="sp-when" value="moment"${choice.moment ? ' checked' : ''} /><span><b>This moment</b><span class="sp-sub">${dayText(st.ms)}, ${clockText(st.ms)}, paused</span></span></label>
      </div>
      <label class="sp-check"><input type="checkbox" id="sp-place"${choice.place ? ' checked' : ''} /> Camera, place and layers</label>
      <input class="sp-url" id="sp-url" type="text" readonly aria-label="Link" spellcheck="false" />
      <div class="sp-acts">
        <button type="button" class="rs-btn rs-btn--primary" id="sp-copy">Copy link</button>
        <button type="button" class="rs-btn" id="sp-send" hidden>Share</button>
        <button type="button" class="rs-btn" id="sp-save">Save image</button>
      </div>
      <p class="sp-msg" id="sp-msg" role="status"></p>`;
    $('sp-send').hidden = !(typeof navigator.share === 'function' && coarse.matches);
    syncUrl();
  }
  function syncUrl() {
    const el = $('sp-url');
    if (el) el.value = urlFor(choice);
  }
  /** Draw a frame and read it in the same task (the renderer keeps no drawing buffer). */
  function snapshot() {
    return new Promise((resolve) => {
      app.draw();
      app.canvas.toBlob((b) => resolve(b), 'image/png');
    });
  }
  function open(anchor, { sheet = phone.matches } = {}) {
    if (isPopOpen(pop)) {
      closePop();
      return;
    }
    choice = { moment: !st.live, place: true };
    render();
    image = snapshot();
    pop.classList.toggle('as-sheet', sheet);
    openPop(pop, anchor, {
      side: 'bottom',
      align: 'end',
      sheet,
      beside: $('drawer'),
      yield: sheet ? [$('left'), $('places'), $('drawer')] : [],
    });
    $('sp-copy').focus({ preventScroll: true });
  }
  pop.addEventListener('change', (e) => {
    if (e.target.name === 'sp-when') choice.moment = e.target.value === 'moment';
    if (e.target.id === 'sp-place') choice.place = e.target.checked;
    syncUrl();
    $('sp-msg').textContent = '';
  });
  pop.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const msg = (t) => ($('sp-msg').textContent = t);
    if (b.id === 'sp-x') closePop();
    else if (b.id === 'sp-copy') {
      const how = await share({ url: urlFor(choice) }, { copy: true }).catch(() => 'failed');
      if (how === 'copied') {
        msg('Link copied');
        toast('Link copied');
      } else {
        // no clipboard here: the link is selected for a manual copy
        $('sp-url').focus();
        $('sp-url').select();
        msg('Select the link and copy it');
      }
    } else if (b.id === 'sp-send') {
      const how = await share(payload(choice)).catch(() => 'failed');
      if (how === 'shared') closePop();
      else if (how === 'copied') msg('Link copied');
    } else if (b.id === 'sp-save') {
      const blob = await (image || snapshot());
      if (!blob) return msg('Could not read the view');
      const how = await saveBlob(blob, `radiation-space-${writeTime(st.ms)}.png`).catch(() => 'failed');
      msg(how === 'failed' ? 'Could not save the image' : how === 'cancelled' ? '' : 'Image saved');
    }
  });
  pop.addEventListener('focusin', (e) => e.target.id === 'sp-url' && e.target.select());

  // ---------------------------------------------------------------- the button, S, More
  async function shareNow(anchor) {
    anchor = anchor || (phone.matches ? $('now-share') : $('tb-share'));
    const shell = window.RadiationSpaceShell && typeof window.RadiationSpaceShell.share === 'function';
    if (shell || (coarse.matches && typeof navigator.share === 'function')) {
      // with the defaults, at once: the system sheet is the dialog
      const c = { moment: !st.live, place: true };
      const how = await share(payload(c)).catch(() => 'failed');
      if (how === 'copied') toast('Link copied');
      if (how !== 'failed') return;
    }
    open(anchor);
  }
  let toastTimer = null;
  function toast(text) {
    let t = $('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.setAttribute('role', 'status');
      document.body.append(t);
    }
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
  }
  rs.actions.share = shareNow;
  rs.actions.shareOptions = () => open($('tab-more'), { sheet: phone.matches });
  rs.provide('share', true);
  return { open, textFor, urlFor };
}
