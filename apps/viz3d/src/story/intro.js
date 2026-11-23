/**
 * How the bare address opens (live-ux 12.5, 12.6). A first visit flies from above the inner solar
 * system down into Earth's radiation belts; a return visit opens at Earth with a short dolly in.
 * Either way the coach line (story/coach.js) follows, until it is dismissed. Any input ends the
 * flight where it is.
 */
import { R_E_AU } from '../astro.js';
import { HOME_CAM } from '../state/schema.js';
import { remember } from '../ui.js';
import { expose } from '../app.js';

/** The return visit's dolly: from this many times the home distance, over this many seconds. */
const DOLLY = { from: 1.7, s: 1.5 };

/** Install the opening on the app: publishes opening, startIntro, endIntro, and whether it runs (intro). */
export function installIntro(app) {
  const { controls } = app.three;
  let intro = null; // { coach } while the opening flight runs

  /** The opening of the bare address: the flight in on a first visit, else the dolly. */
  function opening({ coach = false } = {}) {
    const first = !remember.get('visited');
    remember.set('visited', '1');
    if (first) startIntro({ coach });
    else startDolly({ coach });
  }
  /** The first visit's flight: from above the inner solar system, down into Earth's radiation belts. */
  function startIntro({ coach = false } = {}) {
    intro = { coach };
    app.flyTo('sun', { dist: 3.2, az: 238, el: 38, instant: true });
    setTimeout(() => {
      if (!intro) return;
      app.flyTo('earth', {
        dist: 30 * R_E_AU,
        az: 215,
        el: 22,
        dur: 8,
        onDone: () => endIntro(false),
      });
    }, 2200);
  }
  /** A return visit: at Earth already, a short dolly in to the home view. */
  function startDolly({ coach = false } = {}) {
    intro = { coach };
    app.flyTo('earth', {
      dist: HOME_CAM.dist * DOLLY.from,
      az: HOME_CAM.az + 14,
      el: HOME_CAM.el + 6,
      instant: true,
    });
    app.flyTo('earth', { ...HOME_CAM, dur: DOLLY.s, onDone: () => endIntro(false) });
  }
  function endIntro(interrupted) {
    if (!intro) return;
    const { coach } = intro;
    intro = null;
    if (interrupted && app.flight) {
      app.flight = null;
      controls.enabled = true;
    }
    if (coach) app.coach.show();
  }
  Object.assign(app, { opening, startIntro, endIntro });
  expose(app, { intro: () => intro });
}
