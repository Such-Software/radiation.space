# State and links

> Status: draft · Updated 2026-12-28 · Applies to: apps/viz3d/src/state, apps/viz3d/src/boot.js, apps/shared/url.js, apps/shared/share.js

How the 3D explorer turns what is on screen into an address and back: the share state, the v2
link format, the address bar following the view, and the links written before v2.

## The share state

The explorer's state (`st`) holds everything the scene needs. A link carries part of it, the
share state (`state/schema.js`): the clock (live, or a moment with a rate and whether it plays),
where the camera looks and from where, the probe's orbit or pinned point, the populations and
display flags, conditions set by hand, a running simulated event and how long ago it started,
the wall and duration chosen in the dose panel, the open panel, a tour stop, and an open population card.

It never carries what describes the visitor's screen rather than the view: hover, highlights,
the glow switch, magnification, local flags. Live and measured conditions are never written:
a live link opens on whatever is happening when it is opened.

`normalize()` gives a share state's canonical form, the one a link writes and reads back. Two
views that look the same give the same link.

## Links, version 2

A v2 link is a query on the page's own path (`/`), so a native shell's app links can match paths
only. Values use the characters a chat app keeps in a link (`A-Z a-z 0-9 - . _ ~`) and never need
percent-encoding; a link never ends in `.`, `_` or `~`. Defaults are left out, so the live view at
Earth is the bare address.

| Key    | Meaning                                                                                | Example                    |
| ------ | -------------------------------------------------------------------------------------- | -------------------------- |
| `v`    | codec version, present with any other key                                              | `v=2`                      |
| `t`    | the moment, UTC                                                                        | `t=20241010T1815Z`         |
| `r`    | clock rate in seconds per second; it plays                                             | `r=3600`                   |
| `p`    | paused                                                                                 | `p=1`                      |
| `f`    | focus: a body, a probe, an orbit, or free                                              | `f=voyager1`, `f=iss`      |
| `c`    | camera: distance (`re`, `au`), azimuth, elevation                                      | `c=18re_215_22`            |
| `o`    | the probe's orbit, when not following                                                  | `o=geo`                    |
| `l`    | populations: a preset, then changes                                                    | `l=belts.sep01.~te`        |
| `d`    | display flags added (`field`) or removed (`~stars`)                                    | `d=field.~stars`           |
| `k`    | conditions set by hand                                                                 | `k=phi550_smax_dp4.5_bz-8` |
| `e`    | simulated event, flare, site, seconds since onset                                      | `e=2003oct28_X17_W60_7200` |
| `pin`  | pinned point, Earth-fixed (Earth radii) or heliocentric (AU)                           | `pin=g_1.8_0.2_-0.4`       |
| `w`    | the dose panel's wall, when chosen: aluminum in g/cm², `iss`, or soil in cm            | `w=soil100`                |
| `h`    | the dose panel's duration, when chosen: `1h`, `1d`, `30d`, `6mo`, `1y`, `15y`, `event` | `h=1y`                     |
| `u`    | open panel: `dose`, `help`, `layers`, `now`, `places`, `spectra`, `time`               | `u=dose`                   |
| `tour` | tour stop, from 1                                                                      | `tour=5`                   |
| `s`    | open population card                                                                   | `s=gcrp`                   |

**Live.** A link is live when it has none of `t`, `r`, `p`, `e` and `tour`: the rule the explorer
always had, with the v2 names. A moment link (`t`) opens paused; with `r` it plays at that rate,
which is what a storm replay link is. `r` alone plays from the present, and `e` or `tour` alone
start from the present at a minute per second. A simulated event is not measured, so a view with
one is never live. A key counts only when its value reads: a damaged `t` or `r` (a link cut short
in a message) is ignored, and the view opens live rather than on a guess.

**Populations.** `l` starts from a preset (`belts`, `storm`, `everything`, ...; `none` is the empty
set; with no preset it starts from the default, every steady population) and lists the rows that
differ: `sep01` shows the solar protons in bands 0 and 1, `~te` hides trapped electrons. A preset
in a link sets populations only, never the clock, the event or the camera; those have their own
keys. The encoder picks the shortest form.

**Slugs.** Every name in a link comes from `state/registry.js`. A slug, once shipped, stays:
`apps/viz3d/test/fixtures/url-registry-v2.json` records every one, and the test fails if one
changes or disappears. A new population, preset or orbit needs a slug there before it ships;
record it with `UPDATE_URL_REGISTRY=1 node --test apps/viz3d/test/registry.test.js`, which writes
the fixture formatted as prettier would, so `make check` passes as it is. Changing a shipped slug
needs `v=3`, with the v2 decoder kept.

**Damaged links open.** A value that does not parse is ignored and the default stands.

## Parameters outside the view

`nohl=1` (no idle highlights) and `glow=0` describe the visitor's screen. They are accepted with
or without `v`, stay in the address bar for the tab, and are never written into a share link.
Developer parameters (`debug`, `hover`, `flow`, `gS`, `gT`, `gK`, `hint`, `welcome`, `group` and
`shot`) are treated the same way.

## What a link opens

- A link that names any part of a view opens on it at once, without the opening flight.
- The bare address opens with the flight in from the Sun on a first visit and a short move in at
  Earth on a later one (`story/intro.js`), then the coach line until it is dismissed
  (`story/coach.js`). A link shows the coach line as the bare address does, unless it opens the
  tour, a card or a panel of its own; `welcome=1` and `hint=1` show it anyway.
- `shot=1` turns off the opening and the coach line, for screenshot tooling.
- `u=now` opens the Now card's Details (the Now sheet on a phone); `u=places` opens Places on a
  phone and is ignored where the navigation bar shows the bodies; `u=time` opens the time panel
  (the full-height sheet on a phone), and opening it by hand writes `u=time`.

## The address bar follows the view

`state/history.js` owns `history.pushState` and `replaceState`. It subscribes to the state store;
the places that change the view mark what changed (`store.touch`).

| Change                                                     | Address bar                                |
| ---------------------------------------------------------- | ------------------------------------------ |
| Fly somewhere, follow an orbit, Go live, set the time      | new entry                                  |
| Start or end the tour                                      | new entry; tour stops replace              |
| Open a panel                                               | new entry on touch screens, else replace   |
| Open a popover (More, the speed menu, Share options)       | new entry, same address, on touch screens  |
| Close either from the page (its ×, its tab, a swipe)       | Back to the entry before, on touch screens |
| Populations, display, conditions, rate, play or pause, pin | replace, 0.5 s after the last change       |
| The camera settling after a drag or zoom                   | replace, after 1 s                         |
| The clock running                                          | nothing                                    |

Replaces are throttled to one a second with a trailing write, well under the 100 calls in 30 s
that Safari allows. Back and Forward decode the entry and apply it as clicks would
(`applyShare` in `boot.js`), with the camera flying there. On touch screens the Back gesture
closes a drawer, a sheet or a popover before it leaves the page. The open popover is named on
the body (`data-pop`, set by `now/pop.js`) for the history to observe; the time panel is a
popover too, and names itself in the address as `u=time`.

## Links before v2

An address without `v` is a legacy link and is decoded by `state/legacy.js` exactly as before:
the keys in the wiki's quick start (`preset`, `focus`, `dist`, `az`, `el`, `event`, `tau`, `rate`,
`pause`, `t`, `tour`, `orbit`, `follow`, `ctx`, `phi`, `pin`, `dose`, `spot`, `help`) and the
developer ones. Any parameter makes it a scripted view (no opening flight and no coach line), as it
always did. Without `ctx` the display switches are today's defaults, the magnetopause included.

Once its boot actions settle (the dose panel at 300 ms, a pin given in screen pixels at 400 ms),
the address is rewritten once, with `replaceState`, as the v2 link of what it opened. The rewrite
is taken from the resulting view, not translated from the query, so it cannot disagree with the
screen, and a pixel pin arrives as a point in space.

## Sharing

`apps/shared/share.js` builds share links on the public site (`shareUrl`), never from the page's
own origin, which in a native shell is a bundled one; the base is `SITE_URL` from
`tools/lib/site.mjs`, compiled in as `__SITE_URL__`. `share()` hands a link to a native shell's
bridge (`window.RadiationSpaceShell.share`) when there is one, else to the system share sheet,
else to the clipboard; files (the Fly to Mars result card) go to a share sheet that accepts
them, and the link goes alone otherwise. The game shares and copies its result links through it,
on `/mission/`. `apps/shared/kp.js` writes Kp in thirds (`5+`, `5-`), as it is published.

The 3D explorer's Share (`src/now/share.js`) builds its link from the share state: Live drops the
time (`t`, `r`, `p`), This moment keeps it and opens paused, and without "Camera, place and layers"
the place, camera, populations, display and panel go back to their defaults. A share made during
the tour is of the view on screen with the visitor's own display switches, not the stop's.
`shareText()` composes the words that go with it, with their time, measured values first and a
model number only with the word "model": "Space weather at 18:31 UTC, 22 Nov 2026: quiet. ISS
crew dose 0.61 mSv/day (model)." The title is always "radiation.space".

`window.radiationSpace` is the page's small public surface: `version`, `revision`, `ready` (a
promise, settled after boot), `navigate(address)` (a new entry, then the view: a shell's deep
link), `shareUrl()` (the link to the view now) and `snapshot()` (the share state). `?debug=1` adds
`state`, `flyTo` and `ringProjection`.

## Links of the other apps

The [spectrum explorer](../../apps/explorer/src/link.js) and the [silicon lab](../../apps/silicon/src/link.js)
keep their whole scenario in the address with `replaceState`, writing only what differs from the
default, so the opening address is bare. A key or value they do not know is ignored. Links made
before 2027 open as they did.

[Fly to Mars](../../apps/mission/src/save.js) keeps a flight in progress in local storage
(`mission.run`), not in the address. It saves at checkpoints and when the page closes, never during a
storm, a course correction or arrival. A save from another data table, older than 30 days or altered
is ignored.

## Tests

- `apps/viz3d/test/url.test.js`: round trip of generated states against `normalize()`, one link
  per state, the live table row by row, presets set populations only, link safety, damaged links
  (a `t` or `r` that does not read leaves the view live).
- `apps/viz3d/test/registry.test.js`: every name has a slug; slugs are safe and unambiguous; no
  shipped slug changes.
- `apps/viz3d/test/history.test.js`: the write policy and throttle, the decoder choice, the share
  state of the explorer, the parameters a tab keeps.
- `apps/viz3d/test/history-install.test.js`: the store subscriber against a stand-in tab: what
  pushes and what replaces, the tour's start, steps and end, panels and popovers on touch screens, nothing
  written before start, during the opening flight, for the boot's changes or while Back applies an
  entry, and Back to an entry that carries only developer parameters (`?shot=1`) without a reload.
- `apps/viz3d/test/boot.test.js`: `applyShare()` against a stand-in app; a v2 link that follows an
  orbit opens with the probe panel placed at Earth.
- `apps/viz3d/test/legacy.test.js`: legacy links decode as before. The equivalence test of
  architecture 4.5 (every link of the legacy corpus boots to the snapshot captured from the
  pre-v2 build, and its v2 re-encode decodes to the same share state) waits on that corpus.
- `apps/shared/test/`: the query primitives, Kp in thirds, share links and the share fallbacks.
