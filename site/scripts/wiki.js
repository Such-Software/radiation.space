// On a narrow screen the wiki contents start folded, so the article is the first thing a reader
// sees; the summary line opens them. Loaded right after the contents, before the first paint.
const side = document.querySelector('details.side');
if (side && matchMedia('(max-width: 820px)').matches) side.open = false;
