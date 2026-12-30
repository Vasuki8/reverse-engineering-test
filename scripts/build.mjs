/** Builds dist/pagewright.html, the editor to keep on your own computer. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { editorPage, packages } from './editor.mjs';

const html = editorPage();
mkdirSync('dist', { recursive: true });
writeFileSync('dist/pagewright.html', html);
console.log(`dist/pagewright.html  ${(html.length / 1e6).toFixed(1)} MB, ${packages} open-source packages`);
