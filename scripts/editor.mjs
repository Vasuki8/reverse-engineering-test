/** Builds dist/pagewright.html: the whole app in one file that needs no server. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { zipSync } from 'fflate';

const PDFJS = 'node_modules/pdfjs-dist';
const used = new Set();

const bundle = async (options) => {
  const result = await build({
    bundle: true,
    write: false,
    minify: true,
    format: 'iife',
    target: 'chrome140',
    legalComments: 'none',
    metafile: true,
    logLevel: 'warning',
    // Only the PDF.js viewer styles refer to pictures, for buttons this app doesn't have.
    loader: { '.svg': 'empty', '.gif': 'empty' },
    // Unreachable code for loading more scripts, which this app never does.
    define: { 'import.meta.url': '"about:blank"' },
    ...options,
  });
  for (const file of Object.keys(result.metafile.inputs)) {
    const name = /.*node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(file)?.[0];
    if (name) used.add(name);
  }
  return result.outputFiles[0].text;
};

const [rawJs, css, pdfWorker, engineWorker] = await Promise.all([
  bundle({ entryPoints: ['src/renderer/app.ts'] }),
  bundle({ entryPoints: ['src/renderer/styles.css'] }),
  bundle({ entryPoints: [`${PDFJS}/build/pdf.worker.mjs`] }),
  bundle({ entryPoints: ['src/engine/engine.worker.ts'] }),
]);

// ---------------------------------------------------------------- licenses

const licenses = [];
const addLicense = (title, file) => licenses.push(`${'='.repeat(70)}\n${title}\n${'='.repeat(70)}\n\n${readFileSync(file, 'utf8').trim()}\n`);
used.add('node_modules/@fontsource/caveat');
for (const folder of [...used].sort()) {
  const { name, version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  const file = readdirSync(folder).find((f) => /^(licen[cs]e|copying)/i.test(f));
  if (file) addLicense(`${name} ${version} (${license})`, join(folder, file));
  else licenses.push(`${'='.repeat(70)}\n${name} ${version}\n${'='.repeat(70)}\n\nLicense: ${license}\n`);
}
for (const folder of ['cmaps', 'standard_fonts', 'wasm']) {
  for (const file of readdirSync(join(PDFJS, folder)).filter((f) => f.startsWith('LICENSE'))) {
    addLicense(`Included with pdfjs-dist: ${folder}/${file}`, join(PDFJS, folder, file));
  }
}

// ---------------------------------------------------------------- built-in files

const text = (value) => new TextEncoder().encode(value);
const files = {
  'pdf.worker.js': text(pdfWorker),
  'engine.worker.js': text(engineWorker),
  'caveat.woff2': readFileSync('node_modules/@fontsource/caveat/files/caveat-latin-400-normal.woff2'),
  'LICENSES.txt': text(licenses.join('\n\n')),
};
const addFolder = (folder, wanted) => {
  for (const file of readdirSync(join(PDFJS, folder)).filter(wanted)) {
    files[`${folder}/${file}`] = readFileSync(join(PDFJS, folder, file));
  }
};
addFolder('cmaps', (f) => f.endsWith('.bcmap'));
addFolder('standard_fonts', (f) => !f.startsWith('LICENSE'));
addFolder('wasm', (f) => f === 'openjpeg.wasm' || f === 'jbig2.wasm');
const packed = Buffer.from(zipSync(files, { level: 9 })).toString('base64');

// ---------------------------------------------------------------- the page

// "<!--" and "</script" would confuse the HTML parser. Both only occur inside strings.
const js = rawJs.replace(/<(?=!--|\/?script)/gi, '\\x3c');

const csp = [
  "default-src 'none'",
  `script-src 'sha256-${createHash('sha256').update(js).digest('base64')}' 'wasm-unsafe-eval'`,
  'worker-src blob:',
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data: blob:',
  // The promise that documents stay here: no request of any kind may leave the page.
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

const parts = {
  csp,
  css,
  js,
  embedded: packed,
  head: '',
  body: '',
  guides: '',
  home: '',
  icon: `data:image/svg+xml,${encodeURIComponent(readFileSync('src/renderer/icon.svg', 'utf8').trim())}`,
};
const html = readFileSync('src/renderer/index.html', 'utf8').replace(/\{\{(\w+)\}\}/g, (_, name) => parts[name]);

if (!existsSync('dist')) mkdirSync('dist');
writeFileSync('dist/pagewright.html', html);
console.log(`dist/pagewright.html  ${(html.length / 1e6).toFixed(1)} MB, ${used.size} open-source packages`);
