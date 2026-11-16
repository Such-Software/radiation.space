/**
 * What every hosted page carries in its head: the content security policy, the description and
 * icons, and, only when this deployment configures it, one analytics script.
 *
 * Analytics is off unless site/analytics.json exists. The one-file offline copies never carry it.
 */
import fs from 'node:fs';
import path from 'node:path';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HOSTNAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/**
 * Read and validate site/analytics.json.
 * @returns {?{provider: 'umami', script_url: string, website_id: string, domains: string[], origin: string}}
 *   null when the file is absent, which means the site runs no analytics
 */
export function loadAnalytics(root) {
  const file = path.join(root, 'site/analytics.json');
  if (!fs.existsSync(file)) return null;
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  const refuse = (why) => {
    throw new Error(`site/analytics.json: ${why}`);
  };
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

/** The policy every hosted page declares: this origin only, plus the analytics origin if one is configured. */
export function contentSecurityPolicy(analytics) {
  const extra = analytics ? ` ${analytics.origin}` : '';
  return [
    "default-src 'self'",
    `script-src 'self'${extra}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    `connect-src 'self'${extra}`,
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
 * Head elements shared by every hosted page. `root` is the relative path from the page to the
 * site root ('' or '../').
 */
export function sharedHead(root, { title, description }, analytics = null) {
  return [
    `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(analytics)}">`,
    `<meta name="description" content="${description}">`,
    '<meta name="theme-color" content="#05070b">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    '<meta property="og:type" content="website">',
    `<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">`,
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
