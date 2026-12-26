/** The shared page head: content security policy, and analytics only when configured. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  loadAnalytics,
  contentSecurityPolicy,
  analyticsTag,
  sharedHead,
  analyticsNotice,
  loadSignup,
  signupNotice,
  sitemap,
} from '../lib/site.mjs';

const page = { title: 'T', description: 'D' };
const umami = {
  provider: 'umami',
  script_url: 'https://stats.example.org/script.js',
  website_id: '01234567-89ab-cdef-0123-456789abcdef',
  domains: ['example.org', 'www.example.org'],
};
const withConfig = (config, env = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'site-test-'));
  fs.mkdirSync(path.join(root, 'site'));
  if (config !== undefined) fs.writeFileSync(path.join(root, 'site/analytics.json'), JSON.stringify(config));
  try {
    return loadAnalytics(root, env);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

test('without a configuration file there is no analytics', () => {
  assert.equal(withConfig(undefined), null);
  assert.equal(analyticsTag(null), '');
  assert.ok(!sharedHead('', page, null).includes('<script'));
  assert.match(analyticsNotice(null), /runs no analytics/);
});

test('the policy allows this origin only, unless analytics is configured', () => {
  const closed = contentSecurityPolicy(null);
  assert.match(closed, /default-src 'self'/);
  assert.match(closed, /script-src 'self';/);
  assert.match(closed, /connect-src 'self';/);
  assert.ok(!closed.includes('http'), 'no other origin may appear in the default policy');
});

test('configured analytics opens exactly its own origin, for scripts and reports only', () => {
  const a = withConfig(umami);
  const policy = contentSecurityPolicy(a);
  assert.match(policy, /script-src 'self' https:\/\/stats\.example\.org;/);
  assert.match(policy, /connect-src 'self' https:\/\/stats\.example\.org;/);
  for (const directive of ['default-src', 'style-src', 'img-src', 'object-src', 'base-uri', 'form-action'])
    assert.ok(
      !new RegExp(`${directive}[^;]*stats\\.example\\.org`).test(policy),
      `${directive} must not name the analytics origin`,
    );
});

test('the tag reports only from the listed hostnames and honors Do Not Track', () => {
  const tag = analyticsTag(withConfig(umami));
  assert.match(tag, /data-domains="example\.org,www\.example\.org"/);
  assert.match(tag, /data-do-not-track="true"/);
  assert.match(tag, /data-website-id="01234567-89ab-cdef-0123-456789abcdef"/);
  assert.match(tag, / defer /);
});

test('a malformed configuration is refused with its reason', () => {
  assert.throws(() => withConfig({ ...umami, provider: 'other' }), /provider must be "umami"/);
  assert.throws(
    () => withConfig({ ...umami, script_url: 'http://stats.example.org/script.js' }),
    /must be https/,
  );
  assert.throws(() => withConfig({ ...umami, script_url: 'not a url' }), /not a URL/);
  assert.throws(() => withConfig({ ...umami, website_id: 'abc' }), /must be a UUID/);
  assert.throws(() => withConfig({ ...umami, domains: [] }), /domains must list/);
  assert.throws(() => withConfig({ ...umami, domains: ['exa mple.org"><script>'] }), /is not a hostname/);
});

test('the privacy notice says what the build does', () => {
  const notice = analyticsNotice(withConfig(umami));
  assert.match(notice, /stats\.example\.org/);
  assert.match(notice, /no cookies/);
  assert.match(notice, /Do Not Track/);
});

test('the deployment can pass the configuration in SITE_ANALYTICS, which wins over the file', () => {
  const fromEnv = withConfig(undefined, { SITE_ANALYTICS: JSON.stringify(umami) });
  assert.equal(fromEnv.website_id, umami.website_id);
  const other = { ...umami, website_id: 'ffffffff-ffff-ffff-ffff-ffffffffffff' };
  assert.equal(withConfig(other, { SITE_ANALYTICS: JSON.stringify(umami) }).website_id, umami.website_id);
  assert.equal(withConfig(undefined, { SITE_ANALYTICS: '  ' }), null, 'an empty value means none');
  assert.throws(
    () => withConfig(undefined, { SITE_ANALYTICS: '{not json' }),
    /SITE_ANALYTICS: not valid JSON/,
  );
  assert.throws(
    () => withConfig(undefined, { SITE_ANALYTICS: JSON.stringify({ ...umami, website_id: 'x' }) }),
    /SITE_ANALYTICS: website_id/,
  );
});

test('link previews name an absolute card image on the public site, and the files exist', () => {
  const head = sharedHead('../', page, null);
  const img = head.match(/property="og:image" content="([^"]+)"/);
  assert.ok(img, 'og:image is present');
  assert.match(img[1], /^https:\/\//, 'previews require an absolute image URL');
  assert.match(head, /name="twitter:card" content="summary_large_image"/);
  const touch = head.match(/rel="apple-touch-icon" href="\.\.\/([^"]+)"/);
  assert.ok(touch, 'the touch icon is linked relative to the page');
  const statics = new URL('../../site/static/', import.meta.url);
  for (const f of [path.basename(new URL(img[1]).pathname), touch[1]])
    assert.ok(fs.existsSync(new URL(f, statics)), `site/static/${f} exists`);
});

const signupConfig = {
  endpoint: 'https://api.example.org/subscribe',
  app: 'demo',
  contact: 'hello@example.org',
};
const withSignup = (config, env = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'site-test-'));
  fs.mkdirSync(path.join(root, 'site'));
  if (config !== undefined) fs.writeFileSync(path.join(root, 'site/signup.json'), JSON.stringify(config));
  try {
    return loadSignup(root, env);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

test('signup is off unless configured, and the environment wins over the file', () => {
  assert.equal(withSignup(undefined), null);
  assert.match(signupNotice(null), /no signup form/);
  assert.equal(withSignup(signupConfig).origin, 'https://api.example.org');
  const fromEnv = withSignup(signupConfig, {
    SITE_SIGNUP: JSON.stringify({ endpoint: 'https://other.example.org/s', app: 'other' }),
  });
  assert.equal(fromEnv.app, 'other');
  assert.equal(fromEnv.contact, null);
});

test('configured signup opens its origin for requests only and keeps form-action closed', () => {
  const policy = contentSecurityPolicy(null, withSignup(signupConfig));
  assert.match(policy, /connect-src 'self' https:\/\/api\.example\.org;/);
  assert.match(policy, /script-src 'self';/);
  assert.match(policy, /form-action 'none'/);
  const both = contentSecurityPolicy(withConfig(umami), withSignup(signupConfig));
  assert.match(both, /connect-src 'self' https:\/\/stats\.example\.org https:\/\/api\.example\.org;/);
});

test('a malformed signup configuration is refused with its reason', () => {
  assert.throws(() => withSignup({ ...signupConfig, endpoint: 'http://api.example.org/s' }), /must be https/);
  assert.throws(() => withSignup({ ...signupConfig, app: 'Not Ok' }), /short lowercase name/);
  assert.throws(() => withSignup({ ...signupConfig, contact: 'nobody' }), /email address/);
});

test('a page names its one public address, and the sitemap lists directory pages by directory', () => {
  const head = sharedHead('../', { ...page, path: 'wiki/dose.html' });
  assert.match(head, /<link rel="canonical" href="https:\/\/radiation\.space\/wiki\/dose\.html">/);
  assert.match(head, /<meta property="og:url" content="https:\/\/radiation\.space\/wiki\/dose\.html">/);
  assert.ok(!sharedHead('', page).includes('canonical'));
  const xml = sitemap([{ path: '' }, { path: 'wiki/index.html', updated: '2026-12-26' }, { path: 'lab/' }]);
  assert.match(xml, /<loc>https:\/\/radiation\.space\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/radiation\.space\/wiki\/<\/loc><lastmod>2026-12-26<\/lastmod>/);
  assert.match(xml, /<loc>https:\/\/radiation\.space\/lab\/<\/loc>/);
});
