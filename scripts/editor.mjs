/** Puts the whole editor into one HTML page, so that it never has to fetch anything while a document is open. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { zipSync } from 'fflate';

const PDFJS = 'node_modules/pdfjs-dist';
/** The oldest versions the app runs in, all from the first half of 2024. Older ones are asked to update. */
const BROWSERS = ['chrome125', 'edge125', 'firefox125', 'safari17.5', 'ios17.5'];
const used = new Set();

const bundle = async (options) => {
  const result = await build({
    bundle: true,
    write: false,
    minify: true,
    format: 'iife',
    target: BROWSERS,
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
  bundle({ entryPoints: [`${PDFJS}/legacy/build/pdf.worker.mjs`] }),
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
// A fixed date, so that visitors only download the editor again when it has changed.
const packed = Buffer.from(zipSync(files, { level: 9, mtime: new Date(2026, 0, 1) })).toString('base64');

// ---------------------------------------------------------------- the page

// "<!--" and "</script" would confuse the HTML parser. Both only occur inside strings.
const js = rawJs.replace(/<(?=!--|\/?script)/gi, '\\x3c');

const template = readFileSync('src/renderer/index.html', 'utf8');
const hash = (script) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`;
/** The small script that turns away browsers that are too old. It has to run even in those. */
const check = /<script id="check">([^]*?)<\/script>/.exec(template)[1];

export const csp = [
  "default-src 'none'",
  `script-src ${hash(js)} ${hash(check)} 'wasm-unsafe-eval'`,
  'worker-src blob:',
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data: blob:',
  // The promise that documents stay here: no request of any kind may leave the page.
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

export const icon = readFileSync('src/renderer/icon.svg', 'utf8').trim();
export const packages = used.size;

/** The finished page. The website fills in `head`, `guides` and `home`. */
export const editorPage = (extra = {}) => {
  const parts = {
    csp,
    css,
    js,
    embedded: packed,
    icon: `data:image/svg+xml,${encodeURIComponent(icon)}`,
    head: '',
    guides: '',
    home: '',
    ...extra,
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => parts[name]);
};
