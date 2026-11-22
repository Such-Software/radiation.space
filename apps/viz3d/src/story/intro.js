/**
 * The opening flight of a first visit: from above the inner solar system down into Earth's
 * radiation belts, then the welcome. Any input ends it where it is.
 */
import { R_E_AU } from '../astro.js';
import { expose } from '../app.js';

/** Install the opening on the app: publishes startIntro, endIntro, and whether it runs (intro). */
export function installIntro(app) {
  const { controls } = app.three;
  let intro = null; // { welcome } while the opening flight runs
  /** The opening: from above the inner solar system, down into Earth's radiation belts. */
  function startIntro(welcomeAfter) {
    intro = { welcome: welcomeAfter };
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
  function endIntro(interrupted) {
    if (!intro) return;
    const w = intro.welcome;
    intro = null;
    if (interrupted && app.flight) {
      app.flight = null;
      controls.enabled = true;
    }
    if (w) app.welcome();
  }
  Object.assign(app, { startIntro, endIntro });
  expose(app, { intro: () => intro });
}
