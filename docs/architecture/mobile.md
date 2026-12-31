# Packaging for phones and tablets

> Status: draft · Updated 2026-11-23 · Applies to: site build, apps/viz3d, apps/explorer, apps/mission, apps/shared/engine

How the static site becomes something installable, and what is and is not done yet.

## The approach

The site is already the app. It is a folder of static files with relative links, it bundles
everything it needs, and it runs without a network. An app for iOS or Android is that folder
inside a thin native shell that shows it in a web view. There is one codebase and one build.

The alternative, a native renderer, would buy performance we do not need: the per-frame work is
already on the GPU, and the model is fast where it is evaluated most. Not everywhere: a place in
interplanetary space or at GEO takes a few milliseconds, but a low-Earth orbit average takes 0.1
to 0.5 s on a desktop (measured in Node, 2026-11-22), and we expect two to four times that on a
phone (an estimate from typical phone and desktop CPU speeds, not yet measured on one). That
is why the spectrum explorer runs the model in a Web Worker (the model engine, `apps/shared/engine/`,
[overview](overview.md#the-model-engine)), which a native shell's web view runs as a browser does
when it serves the site from a real origin (Android `WebViewAssetLoader`, an iOS scheme handler);
where workers are unavailable the engine runs on the page, unchanged.

## What is in place

- **A layout for small screens.** A window narrower than 761 px or shorter than 501 px (one
  media query, `src/now/media.js`, spelled the same in the stylesheets) gets the phone layout. The
  Now card is a header at the top with Share at its right; the timeline sits above a tab bar of
  four (Layers, Places, Dose, More); the navigation bar moves into Places (the bodies as a grid
  of named buttons, the deep-space probes with their light time, the reference orbits with
  Follow, and Fly to Mars). Each panel is a bottom sheet above the timeline, one at a time, the
  Now sheet included: it opens at half height, so the view and the clock stay in sight, and its
  head is a handle (drag up for the full height, down for half or to close, tap to switch). A
  card over the view closes them, so the 3D view is never fully covered. The spectrum explorer
  and the wiki reflow on their own.
- **A phone on its side.** Below 501 px of height in landscape the Now header is one line, the
  timeline and the tab bar (icons only) share the bottom row, and every sheet is a 360 px panel
  on the right, as tall as the screen allows.
- **Back.** On a touch screen opening a sheet adds a history entry, so the Back gesture closes
  it; closing it from the page goes Back to the entry before, so Back never reopens it
  (`state/history.js`).
- **Touch.** Targets are at least 44 px on coarse pointers. Hover tips are off where nothing
  can hover, so none gets stuck open; the dose ladders' references and bar segments show their
  tip on a tap instead, and the readout of the field and belts at a point near Earth (a hover
  with a mouse) comes with a long press, staying a few seconds after the finger lifts.
- **Sharing.** Share (the Now header's button) hands the view to the system share sheet at once
  where there is one, with the link on the public site and words that carry their time; else, and
  from More › Share options, the share choices open as a sheet. Save image is among them.
- **A device tier.** A touch device with four cores or fewer, or 4 GB of memory or less, draws
  half the tracers and starts without the glow (`src/scene/tier.js`); the state hook reports the
  tier so visual checks can pin it. The renderer keeps no drawing buffer: Save image draws a frame
  and reads it in the same task.
- **Safe areas.** The viewport covers display cutouts, and the header, the timeline, the tab bar
  and the side panels respect the insets.
- **A web app manifest** (`site/static/manifest.webmanifest`), so the site can be installed or
  added to a home screen: the vector favicon, PNG icons at 180, 192 and 512 px, a separate
  maskable icon whose artwork sits inside the 80 % safe circle (a maskable crop of the full-bleed
  icon would cut its edges), and two install screenshots, narrow (780 x 1688) and wide
  (2880 x 1800). `tools/render-cards.mjs` renders all of them, with `shot=1` on a fake clock and
  the frozen live data of `tools/visual/fixtures/live`, so a rerun gives the same pictures;
  `tools/test/manifest.test.js` checks that each file exists at its declared size. Shortcuts wait
  for the v2 link format.
- **Self-containment.** Relative links, bundled fonts and libraries, and no cross-origin request
  other than the optional analytics script, which an app shell build should leave out.
- **A service worker, never stale live data** (live-ux 10.2). `tools/build-site.mjs` writes
  `sw.js` at the site root with this build's files (`tools/lib/sw.mjs`); it is never edited by
  hand. The 3D page's first script registers it after load (`src/now/pwa.js`), on the hosted site
  only: not in the one-file copies, not under a native shell (`RadiationSpaceShell`), and only
  where the browser offers service workers. It never answers for `live/` (no handler, nothing
  stored: the server's revalidate-always headers apply, and the series client keeps its own copies
  of closed archive files in `rs-archive-v1`) or `download/`. Hashed `assets/` are cache first,
  the 3D page's own precached at install and the explorer's and the game's kept on their first
  visit; pages are network first with a three-second timeout, then the copy kept without its
  query, so a shared link opens offline with the scene and the model working and the Now card
  saying what it last had and when. A new worker installs in the background and takes over on the
  next launch, with no banner; older `rs-site-*` caches go on activation. The policy is
  unchanged (`worker-src` falls back to `script-src 'self'`). `tools/site-check.mjs` checks that
  `sw.js` exists, names no other origin, leaves `live/` to the network and precaches only files
  of the build; `tools/test/sw.test.js` runs the generated worker against fake caches. The visual
  harness blocks service workers so a capture never downloads the precache.

Verified so far in a desktop browser engine at phone size (390 x 844 and 844 x 390) with touch
emulation: the layout, the sheets and their heights, Places, Share, the coach line and the tour,
and dropping a dose pin by touch. Not yet verified on a physical phone.

**Fly to Mars on phones.** The game turns its habitat upright when the screen is portrait, takes
a floating stick under the thumb (two fingers pause), keeps its map and coach lines in a band
below the habitat, and uses the shell's `RadiationSpaceShell.haptic` when present, else
`navigator.vibrate`, never under reduced motion. Its share button hands the card image to the
platform's share sheet where the browser accepts files.

**The live base.** The apps read live data from a relative `live/` folder at the site root:
`live/` from the 3D explorer, `../live/` from `mission/` (the page carries its root in a
`rs-root` meta tag). In a native shell, `live/` is not on the app's origin; whichever way the
shell solves that (an absolute base with the matching `connect-src`, or a proxy) applies to both
apps, and the one-file copies show no live data.

**The game's table.** Fly to Mars fetches its table (`assets/mission-data-<hash>.json`, named by a
preload link in the page) from its own origin, so a shell that serves the web root from a bundled
origin serves it like the scripts. Browsers refuse that fetch from a `file:` page; the one-file
copy carries the table inline instead.

**Browser bars.** A phone's browser hides its bars only when the document scrolls. The explorer, the
wiki and the reference pages scroll. The home view, the labs and a Mars flight fill the screen and
do not, so on Android their menus offer Full screen (`apps/shared/fullscreen.js`). iPhone Safari has
no such request for a page; the installed site opens without bars. Boxes that fill the height use
`100dvh`.

## What is not done

- **Browser bars on real phones.** Checked in desktop engines only; one pass on an iPhone and an
  Android phone is still owed.

- **Native shells.** No iOS or Android project exists yet. The web root for either is the
  output of `make site`.
- **Splash screens.** Browsers build one from the manifest's name, icon and background color;
  a native shell would need its own.
- **Performance on real devices.** The device tier's thresholds are a first guess, not yet
  measured on phones.
- **Hover-only readouts.** The local readout near Earth and the source tips on the dose ladder
  have no touch equivalent yet. The same sources are on the wiki.

## Reusable checklist

- [ ] The change was looked at below 760 px and with touch.
- [ ] No link or resource became absolute.
- [ ] A hover-only affordance has a touch path, or is listed above.
