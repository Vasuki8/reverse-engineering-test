// Temporary: finds out where a stuck page load in Firefox stops.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { firefox } from 'playwright';
const page = readFileSync('dist/site/editor/index.html');
const csp = /Content-Security-Policy: (.*)/i.exec(readFileSync('dist/site/_headers', 'utf8').split('/editor/').pop())?.[1];
const options = process.env.OLD_FF ? { channel: 'moz-firefox', executablePath: process.env.OLD_FF } : {};
const until = Date.now() + 50000;
const variant = async (name, port, { close = false, body = page, workers = 2 }) => {
  const seen = new Map();
  const server = createServer((q, r) => {
    seen.set(q.url, 'asked');
    r.on('finish', () => seen.set(q.url, 'sent')).on('close', () => seen.set(q.url, `${seen.get(q.url)}, closed`));
    if (csp) r.setHeader('content-security-policy', csp);
    if (close) r.setHeader('connection', 'close');
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body);
  }).listen(port, 'localhost');
  let done = 0, hung = 0;
  await Promise.all(Array.from({ length: workers }, async (_, w) => {
    const b = await firefox.launch(options);
    for (let i = 0; Date.now() < until; i++) {
      const p = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage(); const events = [];
      for (const e of ['request', 'response', 'requestfinished', 'requestfailed', 'domcontentloaded', 'load', 'crash', 'framenavigated']) p.on(e, () => events.push(e));
      const url = `/editor/?${w}-${i}`;
      try { await p.goto(`http://localhost:${port}${url}`, { timeout: 8000 }); done++; }
      catch (error) {
        hung++;
        const state = await Promise.race([p.evaluate(() => [location.href, document.readyState, document.documentElement.outerHTML.length]), new Promise((r) => setTimeout(() => r('no answer'), 2000))]).catch((x) => x.message.split('\n')[0]);
        console.log(`${name} HUNG after ${done}: server ${seen.get(url)} | events ${events} | page ${state} | ${error.message.split('\n')[0]}`);
      }
      await p.context().close();
    }
    await b.close();
  }));
  server.close(); console.log(`${name}: ${done} loaded, ${hung} hung`);
};
await Promise.all([
  variant('as it is', 4301, {}),
  variant('connection closed', 4302, { close: true }),
  variant('small page', 4303, { body: '<!doctype html><title>x</title><p>x', workers: 1 }),
]);
process.exit();
