import fs from 'node:fs';

/**
 * The shared header (site/templates/header.html, site/styles/ui.css): {{siteBrand}}, the mark that
 * leads home, and {{siteNav}}, Learn, Play and the site menu. A page writes its name and its own
 * actions between them. `section` ('learn' or 'play') marks where the page belongs.
 */
const template = fs.readFileSync(new URL('../../site/templates/header.html', import.meta.url), 'utf8');
const [, brand, nav] = template.split(/<!-- (?:brand|nav) -->\n/);

export const siteHeader = (html, root, section = '') =>
  html
    .replaceAll('{{siteBrand}}', brand.trim())
    .replaceAll(
      '{{siteNav}}',
      nav.trim().replace(/ data-section="(\w+)"/g, (_, s) => (s === section ? ' aria-current="true"' : '')),
    )
    .replaceAll('{{root}}', root);
