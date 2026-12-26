/**
 * What every hosted page carries in its head: the content security policy, the description and
 * icons, and, only when this deployment configures it, one analytics script.
 *
 * Analytics is off unless the deployment configures it. The hosting deployment passes the
 * configuration in the SITE_ANALYTICS environment variable, so the public repository carries no
 * company value. A self-hosted copy may instead commit site/analytics.json. The one-file
 * offline copies never carry it.
 */
import fs from 'node:fs';
import path from 'node:path';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HOSTNAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/**
 * Read and validate the analytics configuration: the SITE_ANALYTICS environment variable (JSON)
 * when it is set and not empty, otherwise site/analytics.json.
 * @returns {?{provider: 'umami', script_url: string, website_id: string, domains: string[], origin: string}}
 *   null when neither is present, which means the site runs no analytics
 */
export function loadAnalytics(root, env = process.env) {
  const file = path.join(root, 'site/analytics.json');
  let source, text;
  if (env.SITE_ANALYTICS && env.SITE_ANALYTICS.trim()) {
    source = 'SITE_ANALYTICS';
    text = env.SITE_ANALYTICS;
  } else if (fs.existsSync(file)) {
    source = 'site/analytics.json';
    text = fs.readFileSync(file, 'utf8');
  } else return null;
  const refuse = (why) => {
    throw new Error(`${source}: ${why}`);
  };
  let config;
  try {
    config = JSON.parse(text);
  } catch (error) {
    refuse(`not valid JSON (${error.message})`);
  }
  if (config.provider !== 'umami') refuse(`provider must be "umami", got ${JSON.stringify(config.provider)}`);
  let url;
  try {
    url = new URL(config.script_url);
  } catch {
    refuse(`script_url is not a URL: ${JSON.stringify(config.script_url)}`);
  }
  if (url.protocol !== 'https:') refuse('script_url must be https');
  if (!UUID.test(config.website_id || '')) refuse('website_id must be a UUID');
  if (!Array.isArray(config.domains) || !config.domains.length)
    refuse('domains must list the hostnames that may report');
  for (const d of config.domains) if (!HOSTNAME.test(d)) refuse(`"${d}" in domains is not a hostname`);
  return {
    provider: 'umami',
    script_url: url.href,
    website_id: config.website_id,
    domains: config.domains,
    origin: url.origin,
  };
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Read and validate the signup configuration: the SITE_SIGNUP environment variable (JSON) when it
 * is set and not empty, otherwise site/signup.json. Like analytics, it is off unless the deployment
 * configures it, so a copy hosted elsewhere never sends an address to our list.
 *
 *   endpoint  https URL the form posts {email, app} to (docs/workflows.md)
 *   app       the list's name at that endpoint
 *   contact   optional public address shown on the contact page
 *
 * @returns {?{endpoint: string, app: string, contact: ?string, origin: string}} null when not configured
 */
export function loadSignup(root, env = process.env) {
  const file = path.join(root, 'site/signup.json');
  let source, text;
  if (env.SITE_SIGNUP && env.SITE_SIGNUP.trim()) {
    source = 'SITE_SIGNUP';
    text = env.SITE_SIGNUP;
  } else if (fs.existsSync(file)) {
    source = 'site/signup.json';
    text = fs.readFileSync(file, 'utf8');
  } else return null;
  const refuse = (why) => {
    throw new Error(`${source}: ${why}`);
  };
  let config;
  try {
    config = JSON.parse(text);
  } catch (error) {
    refuse(`not valid JSON (${error.message})`);
  }
  let url;
  try {
    url = new URL(config.endpoint);
  } catch {
    refuse(`endpoint is not a URL: ${JSON.stringify(config.endpoint)}`);
  }
  if (url.protocol !== 'https:') refuse('endpoint must be https');
  if (!/^[a-z][a-z0-9_-]*$/.test(config.app || '')) refuse('app must be a short lowercase name');
  if (config.contact != null && !EMAIL.test(config.contact)) refuse('contact must be an email address');
  return { endpoint: url.href, app: config.app, contact: config.contact || null, origin: url.origin };
}

/**
 * The policy every hosted page declares: this origin only, plus the analytics origin if one is
 * configured and, for requests only, the signup endpoint's origin. The signup form is sent by
 * script, so form-action stays closed.
 */
export function contentSecurityPolicy(analytics, signup = null) {
  const extra = analytics ? ` ${analytics.origin}` : '';
  const post = signup && signup.origin !== analytics?.origin ? ` ${signup.origin}` : '';
  return [
    "default-src 'self'",
    `script-src 'self'${extra}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    `connect-src 'self'${extra}${post}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

/**
 * The analytics tag. It reports only from the listed hostnames, so a preview, a local build or a
 * copy hosted elsewhere stays silent, and it honors the browser's Do Not Track setting.
 */
export function analyticsTag(analytics) {
  if (!analytics) return '';
  return (
    `<script defer src="${analytics.script_url}" data-website-id="${analytics.website_id}"` +
    ` data-domains="${analytics.domains.join(',')}" data-do-not-track="true"></script>`
  );
}

/**
 * The canonical public address, for the few tags that must be absolute (link-preview images) and for
 * share links, which the apps get as the __SITE_URL__ build define (apps/shared/share.js).
 */
export const SITE_URL = 'https://radiation.space';

/**
 * Head elements shared by every hosted page. `root` is the relative path from the page to the
 * site root ('' or '../'). `image` names a 1200 x 630 link-preview card at the site root (default
 * og.jpg), with its `imageAlt`. `path` is the page's address under the site root.
 */
export function sharedHead(
  root,
  { title, description, image, imageAlt, path: pagePath },
  analytics = null,
  signup = null,
) {
  // The page's one public address, for search engines and link previews. `path` is relative to the
  // site root ('' for the home page, 'wiki/dose.html').
  const address = pagePath == null ? null : `${SITE_URL}/${pagePath}`;
  return [
    `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(analytics, signup)}">`,
    `<meta name="description" content="${description}">`,
    address && `<link rel="canonical" href="${address}">`,
    address && `<meta property="og:url" content="${address}">`,
    '<meta name="theme-color" content="#05070b">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="radiation.space">',
    // Link previews need an absolute image URL; the card is rendered by tools/render-cards.mjs.
    `<meta property="og:image" content="${SITE_URL}/${image || 'og.jpg'}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${imageAlt || 'The radiation.space 3D explorer: Earth inside its radiation belts'}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">`,
    `<link rel="apple-touch-icon" href="${root}apple-touch-icon.png">`,
    `<link rel="manifest" href="${root}manifest.webmanifest">`,
    analyticsTag(analytics),
  ]
    .filter(Boolean)
    .join('\n');
}

/** What the privacy section says about analytics, as Markdown. It states what this build actually does. */
export function analyticsNotice(analytics) {
  if (!analytics)
    return 'This site runs no analytics. It sets no cookies and loads nothing from any other site.';
  const host = new URL(analytics.script_url).host;
  return (
    `This site counts page views with [Umami](https://umami.is), which we host ourselves at \`${host}\`. ` +
    'It sets no cookies, stores no personal data, builds no profile and does not follow you to other sites. ' +
    "It honors your browser's Do Not Track setting, and it reports only from " +
    `${analytics.domains.map((d) => `\`${d}\``).join(' and ')}. ` +
    'That one script is the only thing the site loads from another host. The one-file copies carry no analytics at all.'
  );
}

/** What the privacy section says about the signup form, as Markdown. It states what this build does. */
export function signupNotice(signup) {
  if (!signup) return 'This copy of the site has no signup form and collects no email addresses.';
  const host = new URL(signup.endpoint).host;
  return (
    `The updates form sends the address you type, and nothing else, to our signup service at \`${host}\`. ` +
    'We keep the list with Resend, the provider that sends the mail. You get one message asking you to confirm, ' +
    'and we write only to confirmed addresses. Every message has an unsubscribe link. We do not sell or share the list.'
  );
}

/**
 * sitemap.xml for the hosted pages. `pages` are {path, updated?} with paths relative to the site
 * root; a directory index is listed by its directory address.
 */
export function sitemap(pages) {
  const rows = pages
    .map(({ path: p, updated }) => {
      const loc = `${SITE_URL}/${p.replace(/(^|\/)index\.html$/, '$1')}`;
      return `  <url><loc>${loc}</loc>${updated ? `<lastmod>${updated}</lastmod>` : ''}</url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}
