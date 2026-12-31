/** Shows dist/site at http://localhost:4173, with the same headers the real host will send. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, posix } from 'node:path';

const root = process.argv[2] ?? 'dist/site';
const port = Number(process.argv[3] ?? 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.txt': 'text/plain', '.xml': 'text/xml' };

const rules = readFileSync(join(root, '_headers'), 'utf8')
  .trim()
  .split(/\n\n/)
  .map((block) => {
    const [path, ...lines] = block.split('\n');
    const matches = path.endsWith('*') ? (p) => p.startsWith(path.slice(0, -1)) : (p) => p === path;
    return { matches, headers: lines.map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]) };
  });

createServer((request, response) => {
  const path = posix.normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  for (const { matches, headers } of rules) if (matches(path)) for (const [key, value] of headers) response.setHeader(key, value);
  let file = join(root, path);
  if (existsSync(file) && statSync(file).isDirectory()) {
    if (!path.endsWith('/')) return response.writeHead(308, { location: `${path}/` }).end();
    file = join(file, 'index.html');
  }
  const found = existsSync(file);
  if (!found) file = join(root, '404.html');
  response.writeHead(found ? 200 : 404, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
}).listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
