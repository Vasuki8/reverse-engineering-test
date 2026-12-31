/**
 * Builds dist/site: the home page, guides and the editor, ready for a web host.
 *
 *   node scripts/site.mjs            for the real site; stops if required settings are missing
 *   node scripts/site.mjs --preview  works without settings and shows where ads would go
 *
 * Settings are in site/config.json, or in the file given with --config.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { csp, editorPage, icon } from './editor.mjs';

const { values: options } = parseArgs({
  options: { config: { type: 'string', default: 'site/config.json' }, out: { type: 'string', default: 'dist/site' }, preview: { type: 'boolean', default: false } },
});
const { preview, out } = options;
const config = JSON.parse(readFileSync(options.config, 'utf8'));
const { name, operator, contactEmail } = config;
const { publisherId = '', homeSlot = '', guideSlot = '', guideEndSlot = '' } = config.adsense ?? {};
const url = config.url.replace(/\/+$/, '');

// ---------------------------------------------------------------- settings

const problems = [];
const need = (ok, message) => ok || problems.push(message);
need(url, 'url: the address of the site, such as https://example.com');
need(!url || /^https:\/\/[^/]+$/.test(url), 'url: must start with https:// and have nothing after the domain');
need(!publisherId || /^pub-\d{16}$/.test(publisherId), 'adsense.publisherId: looks like pub- followed by 16 digits');
for (const [key, slot] of Object.entries({ homeSlot, guideSlot, guideEndSlot })) {
  need(!slot || /^\d+$/.test(slot), `adsense.${key}: the ad unit’s number, digits only`);
  need(!slot || publisherId, `adsense.${key}: also needs adsense.publisherId`);
}
if (problems.length && !preview) {
  console.error(`The site was not built. Fill in these settings in ${options.config}:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

// ---------------------------------------------------------------- content

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** A content file is a few "key: value" lines, a line of dashes, and HTML. */
const read = (file) => {
  const source = readFileSync(file, 'utf8');
  const at = source.indexOf('\n---\n');
  const fields = Object.fromEntries(source.slice(0, at).split('\n').map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()]));
  return { ...fields, body: source.slice(at + 5).trim() };
};

const guides = readdirSync('site/guides')
  .map((file) => ({ slug: file.replace('.html', ''), ...read(join('site/guides', file)) }))
  .sort((a, b) => a.order - b.order);

const hasAds = !!publisherId || preview;
const values = {
  name: escape(name),
  date: new Date().toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' }),
  contact: contactEmail && `<a href="mailto:${escape(contactEmail)}">${escape(contactEmail)}</a>`,
  operatorLine: operator ? `<p>${escape(name)} is run by ${escape(operator)}.</p>` : '',
  funding: hasAds
    ? `It’s free to use. The home page and the guides carry ads, which pay for the site. The editor has none, because an ad network’s code could then read the document you have open.`
    : `It’s free to use, and there are no ads.`,
  adsPolicy: hasAds
    ? `<h2>Ads and cookies</h2>
<p>The home page and the guides show ads from Google. There are no ads in the editor.</p>
<ul>
  <li>Third-party vendors, including Google, use cookies to serve ads based on your earlier visits to this website or other websites.</li>
  <li>Google’s advertising cookies let it and its partners show you ads based on your visits to this site and other sites on the internet.</li>
  <li>You can turn off personalized ads from Google in <a href="https://adssettings.google.com">Ads Settings</a>, and from many other vendors at <a href="https://www.aboutads.info">www.aboutads.info</a>.</li>
  <li>Google explains <a href="https://policies.google.com/technologies/partner-sites">how it uses information from sites that use its services</a>.</li>
</ul>
<p>Where the law requires it, you’re asked for permission first, and you can change your answer later through the privacy link that Google adds to those pages.</p>`
    : `<h2>Cookies</h2>
<p>This website doesn’t set cookies, and has no ads or visitor tracking.</p>`,
  guideList: `<ul class="jobs">${guides.map((g) => `<li><a href="/guides/${g.slug}/">${escape(g.name)}</a><p>${escape(g.summary)}</p></li>`).join('')}</ul>`,
};
// Text between {{#contact}} and {{/contact}} is left out when there is no contact address.
const fill = (text, extra = {}) =>
  text.replace(/\{\{#contact\}\}([^]*?)\{\{\/contact\}\}/g, contactEmail ? '$1' : '').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const value = { ...values, ...extra }[key];
    if (value === undefined) throw new Error(`Nothing to put in {{${key}}}`);
    return value;
  });

// ---------------------------------------------------------------- ads

/** One ad, clearly labelled, in a box that already has room for it so that the page doesn't jump. */
const ad = (slot, tag = 'aside') => {
  if (!preview && !(publisherId && slot)) return '';
  const inner = preview
    ? '<div class="sample">An ad would go here</div>'
    : `<ins class="adsbygoogle" data-ad-client="ca-${publisherId}" data-ad-slot="${slot}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle = window.adsbygoogle || []).push({});</script>`;
  return `<${tag} class="ad" aria-label="Advertisement"><p>Advertisement</p>${inner}</${tag}>`;
};
// On every page that may show ads, and on no other, so that Google's code never runs next to a document.
const adScript =
  publisherId && !preview
    ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-${publisherId}" crossorigin="anonymous"></script>\n`
    : '';

// ---------------------------------------------------------------- pages

const css = readFileSync('site/style.css', 'utf8');
const pages = [];

const layout = ({ path, title, description, main, ads = false, listed = true }) => {
  const link = (href, text) => `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${text}</a>`;
  const heading = path === '/' ? `${values.name}: ${title}` : `${title} – ${values.name}`;
  if (listed) pages.push(path);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${heading}</title>
<meta name="description" content="${escape(description)}">
${listed ? '' : '<meta name="robots" content="noindex">\n'}${
    url && listed
      ? `<link rel="canonical" href="${url}${path}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}${path}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${url}/editor-light.webp">
<meta name="twitter:card" content="summary_large_image">
`
      : ''
  }<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
${ads ? adScript : ''}</head>
<body>
<a class="skip" href="#main">Skip to the content</a>
<header class="top">
  <nav aria-label="Main">
    <a class="logo" href="/"${path === '/' ? ' aria-current="page"' : ''}><img src="/icon.svg" width="28" height="28" alt=""> ${values.name}</a>
    ${link('/guides/', 'Guides')}
    ${link('/about/', 'About')}
    <a class="button small" href="/editor/">Open the editor</a>
  </nav>
</header>
<main id="main">
${main}
</main>
<footer>
  <nav aria-label="All pages">
    <ul>${guides.map((g) => `<li>${link(`/guides/${g.slug}/`, escape(g.name))}</li>`).join('')}</ul>
    <ul><li>${link('/about/', contactEmail ? 'About and contact' : 'About')}</li><li>${link('/privacy/', 'Privacy')}</li><li>${link('/terms/', 'Terms of use')}</li></ul>
  </nav>
  <p>Your documents never leave your device.</p>
</footer>
</body>
</html>
`;
};

const write = (file, content) => {
  const target = join(out, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
};

rmSync(out, { recursive: true, force: true });
write('style.css', css);
write('icon.svg', icon);
for (const theme of ['light', 'dark']) copyFileSync(`site/editor-${theme}.webp`, join(out, `editor-${theme}.webp`));

const home = read('site/pages/home.html');
write('index.html', layout({ ...home, path: '/', ads: true, main: fill(home.body, { ad: ad(homeSlot) }) }));

write(
  'guides/index.html',
  layout({
    path: '/guides/',
    title: 'Guides',
    description: `Step-by-step guides for working with PDFs in ${name}, without uploading them.`,
    main: `<h1>Guides</h1>\n<p class="lead">Each one takes a few minutes, and explains what can go wrong.</p>\n${values.guideList}`,
  }),
);
guides.forEach((guide, i) => {
  // The next few in the list, starting again at the top.
  const more = [1, 2, 3].map((step) => guides[(i + step) % guides.length]);
  write(
    `guides/${guide.slug}/index.html`,
    layout({
      ...guide,
      path: `/guides/${guide.slug}/`,
      ads: true,
      main: `<article class="prose">
<p class="crumbs"><a href="/guides/">Guides</a></p>
<h1>${guide.title}</h1>
<p class="actions"><a class="button" href="/editor/#${guide.task}">${escape(guide.action)}</a> <span>Your file stays on your device.</span></p>
${fill(guide.body, { ad: ad(guideSlot) })}
</article>
${ad(guideEndSlot)}
<section class="more"><h2>More guides</h2><ul class="jobs">${more.map((g) => `<li><a href="/guides/${g.slug}/">${escape(g.name)}</a><p>${escape(g.summary)}</p></li>`).join('')}</ul></section>`,
    }),
  );
});
for (const page of ['about', 'privacy', 'terms', '404']) {
  const content = read(`site/pages/${page}.html`);
  const missingPage = page === '404';
  write(
    missingPage ? '404.html' : `${page}/index.html`,
    layout({
      path: `/${page}/`,
      title: fill(content.title),
      description: fill(content.description),
      listed: !missingPage,
      main: `<article class="prose">\n<h1>${fill(content.title)}</h1>\n${fill(content.body)}\n</article>`,
    }),
  );
}

// ---------------------------------------------------------------- the editor

const blank = 'target="_blank" rel="noopener"';
write(
  'editor/index.html',
  editorPage({
    head: `<meta name="robots" content="noindex">\n`,
    guides: `<a href="/guides/" ${blank}>Guides</a>\n      <hr aria-hidden="true">\n      `,
    home: `<p class="home"><a href="/">About ${values.name}</a> · <a href="/guides/">Guides</a> · <a href="/privacy/">Privacy</a></p>`,
  }),
);
// "no-transform" stops the host from adding its own scripts to the pages. Cloudflare's
// free plan adds visitor analytics by default, and the privacy page says there is none.
// The editor doesn't need it, because its policy blocks any added script.
write(
  '_headers',
  `/*
  X-Content-Type-Options: nosniff
${pages.map((path) => `\n${path}\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n`).join('')}
/editor/*
  Content-Security-Policy: ${csp}; frame-ancestors 'none'
  Cross-Origin-Opener-Policy: same-origin
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
`,
);

// ---------------------------------------------------------------- for search engines and Google's ad checks

write('robots.txt', `User-agent: *\nAllow: /\n${url ? `\nSitemap: ${url}/sitemap.xml\n` : ''}`);
if (url) {
  write(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${url}${p}</loc></url>`).join('\n')}\n</urlset>\n`,
  );
}
if (publisherId) write('ads.txt', `google.com, ${publisherId}, DIRECT, f08c47fec0942fa0\n`);

console.log(`${out}  ${pages.length} pages and the editor${preview ? ', with sample ad spaces' : publisherId ? ', with ads' : ', without ads'}`);
if (!contactEmail) problems.push('contactEmail: optional here, but privacy laws and ad networks may expect a way to reach you');
if (!operator) problems.push('operator: optional here, but many countries require a business site to say who runs it');
if (problems.length) console.log(`To fill in or check before going live, in ${options.config}:\n  ${problems.join('\n  ')}`);
