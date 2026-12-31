/** The website around the editor, served the way a real host would. */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test as base, type Page } from '@playwright/test';
import { makePdf } from '../unit/helpers';
import { App, expect } from './app';

const PUBLISHER = 'pub-1234567890123456';
const settings = {
  name: 'YouKeepPDF',
  url: 'https://example.com',
  operator: 'Example & Co',
  contactEmail: 'hello@example.com',
  adsense: { publisherId: PUBLISHER, homeSlot: '1111111111', guideSlot: '2222222222', guideEndSlot: '3333333333' },
};

const build = (dir: string, config: object, ...flags: string[]): { ok: boolean; output: string } => {
  writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));
  const run = spawnSync('node', ['scripts/site.mjs', '--config', path.join(dir, 'config.json'), '--out', path.join(dir, 'site'), ...flags], { encoding: 'utf8' });
  return { ok: run.status === 0, output: run.stdout + run.stderr };
};
const files = (dir: string): string[] =>
  readdirSync(path.join(dir, 'site'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.\w+$|_headers$/.test(f)).sort();
const read = (dir: string, file: string): string => readFileSync(path.join(dir, 'site', file), 'utf8');

interface Site {
  dir: string;
  address: string;
}
const test = base.extend<{ folder: string }, { site: Site }>({
  folder: async ({}, use) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'site-'));
    await use(dir);
    rmSync(dir, { recursive: true, force: true });
  },
  site: [
    async ({}, use, info) => {
      const dir = mkdtempSync(path.join(tmpdir(), 'site-'));
      expect(build(dir, { ...settings, adsense: undefined })).toMatchObject({ ok: true });
      const port = 4200 + info.workerIndex;
      const server: ChildProcess = spawn('node', ['scripts/serve.mjs', path.join(dir, 'site'), String(port)]);
      await new Promise((resolve) => server.stdout!.once('data', resolve));
      await use({ dir, address: `http://localhost:${port}` });
      server.kill();
      rmSync(dir, { recursive: true, force: true });
    },
    { scope: 'worker' },
  ],
});

test('puts ads on the home page and guides, and nowhere near a document', ({ folder }) => {
  expect(build(folder, settings)).toMatchObject({ ok: true });
  const all = files(folder);
  const withAds = all.filter((f) => /googlesyndication|adsbygoogle/.test(read(folder, f)) && f.endsWith('.html'));
  const guides = all.filter((f) => /^guides\/.+\/index\.html$/.test(f));
  expect(guides.length).toBeGreaterThan(9);
  expect(withAds.sort()).toEqual(['index.html', ...guides].sort());
  for (const file of withAds) {
    const html = read(folder, file);
    const units = html.match(/<ins class="adsbygoogle"/g)!.length;
    expect(html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-1234567890123456"/g)).toHaveLength(1);
    expect(html.match(/<p>Advertisement<\/p>/g)).toHaveLength(units);
    expect(units).toBe(file === 'index.html' ? 1 : 2);
  }
  expect(read(folder, 'ads.txt')).toBe(`google.com, ${PUBLISHER}, DIRECT, f08c47fec0942fa0\n`);
  const privacy = read(folder, 'privacy/index.html');
  for (const needed of ['Third-party vendors, including Google, use cookies', 'https://adssettings.google.com', 'www.aboutads.info']) expect(privacy).toContain(needed);
  expect(read(folder, 'about/index.html')).toContain('run by Example &amp; Co.');
  expect(read(folder, 'sitemap.xml').match(/<loc>https:\/\/example\.com\//g)).toHaveLength(guides.length + 5);
});

test('has no trace of ads until there is a publisher ID', ({ folder }) => {
  expect(build(folder, { ...settings, adsense: { publisherId: '', homeSlot: '' } })).toMatchObject({ ok: true });
  for (const file of files(folder).filter((f) => f.endsWith('.html'))) expect(read(folder, file), file).not.toMatch(/adsbygoogle|googlesyndication|Advertisement/);
  expect(existsSync(path.join(folder, 'site/ads.txt'))).toBe(false);
  expect(read(folder, 'privacy/index.html')).toContain('has no ads or visitor tracking');
});

test('says nothing about contact when there is no address', ({ folder }) => {
  expect(build(folder, settings)).toMatchObject({ ok: true });
  for (const file of ['about/index.html', 'privacy/index.html', 'terms/index.html']) expect(read(folder, file), file).toContain('mailto:hello@example.com');
  expect(build(folder, { ...settings, contactEmail: '' })).toMatchObject({ ok: true });
  for (const file of files(folder).filter((f) => f.endsWith('.html') && !f.startsWith('editor/'))) {
    expect(read(folder, file), file).not.toMatch(/mailto:|contact|get in touch|write to (us|you)|\{\{/i);
  }
});

test('won’t build a site that isn’t ready, but shows a preview', ({ folder }) => {
  const blank = { name: 'YouKeepPDF', url: '', operator: '', contactEmail: '', adsense: { publisherId: 'ca-pub-1', homeSlot: '', guideSlot: '', guideEndSlot: '' } };
  const refused = build(folder, blank);
  expect(refused.ok).toBe(false);
  for (const setting of ['url', 'adsense.publisherId']) expect(refused.output).toContain(setting);
  expect(existsSync(path.join(folder, 'site'))).toBe(false);
  expect(build(folder, blank, '--preview')).toMatchObject({ ok: true });
  expect(read(folder, 'index.html')).toContain('An ad would go here');
  expect(read(folder, 'index.html')).not.toContain('googlesyndication');
});

test('has no broken links or missing descriptions', ({ site }) => {
  const pages = files(site.dir).filter((f) => f.endsWith('.html') && !f.startsWith('editor/'));
  const tasks = [...readFileSync('src/renderer/app.ts', 'utf8').matchAll(/^ {2}'?([\w-]*)'?: \{ title:/gm)].map((m) => m[1]);
  expect(tasks).toContain('merge');
  const titles = new Set<string>();
  for (const page of pages) {
    const html = read(site.dir, page);
    expect(html, page).not.toMatch(/\{\{|undefined|\[object/);
    expect(html.match(/<h1/g), page).toHaveLength(1);
    expect(/<meta name="description" content="([^"]{20,165})">/.test(html), `${page} description`).toBe(true);
    titles.add(/<title>(.+)<\/title>/.exec(html)![1]!);
    for (const [, link] of html.matchAll(/(?:href|src|srcset)="(\/[^"]*)"/g)) {
      const [target, hash] = link!.split('#') as [string, string?];
      expect(existsSync(path.join(site.dir, 'site', target, target.endsWith('/') ? 'index.html' : '')), `${page} links to ${link}`).toBe(true);
      if (hash && target === '/editor/') expect(tasks, `${page} links to ${link}`).toContain(hash);
    }
  }
  expect(titles.size).toBe(pages.length);
});

/** The editor's tests, but at a web address */
const visit = async (page: Page, address: string): Promise<App> => {
  const app = new App(page);
  await app.start(address);
  return app;
};

test('goes from a guide to the right job, and still can’t send anything', async ({ page, site }) => {
  const app = await visit(page, `${site.address}/guides/merge-pdf-files/`);
  await page.getByRole('main').getByRole('link', { name: 'Combine files' }).click();
  await expect(page.locator('#task-title')).toHaveText('Combine files');
  const requested = app.requests.length;
  await app.put('a.pdf', await (await makePdf('A', 2)).save());
  await app.put('b.pdf', await (await makePdf('B', 1)).save());
  await app.choose('a.pdf', 'b.pdf');
  await page.locator('#task-start').click();
  await app.ready();
  await app.save();
  expect((await app.read('Combined.pdf')).length).toBeGreaterThan(500);
  expect(app.requests.slice(requested)).toEqual([]);
  expect(app.problems).toEqual([]);
  expect(await page.evaluate(() => fetch('/robots.txt').then(() => 'sent', () => 'blocked'))).toBe('blocked');
});

test('sends the headers that protect the editor', async ({ page, site }) => {
  const response = (await page.goto(`${site.address}/editor/`))!;
  const headers = response.headers();
  const inPage = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(headers['content-security-policy']).toBe(`${inPage}; frame-ancestors 'none'`);
  expect(headers).toMatchObject({ 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'cross-origin-opener-policy': 'same-origin' });
  // Cloudflare ignores longer lines.
  for (const line of read(site.dir, '_headers').split('\n')) expect(line.length).toBeLessThan(2000);
  await page.locator('#help-menu-button').click();
  await expect(page.locator('#help-menu a')).toHaveAttribute('href', '/guides/');
});

test('tells the host not to add anything to the pages', async ({ request, site }) => {
  const pages = [...read(site.dir, 'sitemap.xml').matchAll(/<loc>https:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]!);
  expect(pages).toEqual(expect.arrayContaining(['/', '/privacy/', '/guides/merge-pdf-files/']));
  // Values from several matching rules would be joined, so each page must match only one.
  for (const page of pages) expect((await request.get(site.address + page)).headers()['cache-control'], page).toBe('public, max-age=0, must-revalidate, no-transform');
});

test('fits narrow screens', async ({ browser, site }) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  for (const address of ['/', '/guides/', '/guides/pdf-to-pictures/', '/privacy/', '/nowhere']) {
    const response = await page.goto(site.address + address);
    expect(response!.status()).toBe(address === '/nowhere' ? 404 : 200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), address).toBeLessThanOrEqual(320);
  }
  await page.close();
});
