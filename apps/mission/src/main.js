/**
 * Fly to Mars: load the game's table (data/mission.json, see data.js), then start the game. The
 * title stays on screen meanwhile; when the table cannot be read, it says why and what works.
 */
import { loadData } from './data.js';
import { initTerms } from '../../shared/terms/terms.js';

initTerms();

loadData().then(
  () => import('./app.js'),
  (err) => {
    console.error(err);
    const note = document.getElementById('now-note');
    // every control on the title needs the game behind it
    for (const b of document.querySelectorAll('#title button, #title input')) b.disabled = true;
    if (note)
      note.textContent =
        location.protocol === 'file:'
          ? 'This page cannot read its data table from disk. Open the one-file copy (download/radiation-space-mission.html) instead, or serve the folder.'
          : 'The game’s data table did not load. Reload the page to try again.';
  },
);
