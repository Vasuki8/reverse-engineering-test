import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PDFDocument, PDFHexString, PDFName, PDFNumber, StandardFonts, type PDFRef } from '@cantoo/pdf-lib';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { BuildInput, Mark, PageEntry } from '../../src/engine/model';

/** A 2x2 red PNG */
export const RED_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==';

/** Pages reading "<label> page N", each a different size so mix-ups show. */
export const makePdf = async (label: string, count: number): Promise<PDFDocument> => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= count; i++) {
    const page = doc.addPage([400 + i, 500]);
    page.drawText(`${label} page ${i}`, { x: 50, y: 400, size: 18, font });
  }
  return doc;
};

export const addOutline = (doc: PDFDocument, titles: { title: string; page: number }[]): void => {
  const { context } = doc;
  const root = context.nextRef();
  const refs = titles.map(() => context.nextRef());
  titles.forEach(({ title, page }, i) => {
    context.assign(
      refs[i]!,
      context.obj({
        Title: PDFHexString.fromText(title),
        Parent: root,
        Dest: [doc.getPage(page).ref, 'Fit'],
        ...(refs[i - 1] ? { Prev: refs[i - 1] as PDFRef } : {}),
        ...(refs[i + 1] ? { Next: refs[i + 1] as PDFRef } : {}),
      }),
    );
  });
  context.assign(root, context.obj({ Type: 'Outlines', First: refs[0]!, Last: refs.at(-1)!, Count: PDFNumber.of(refs.length) }));
  doc.catalog.set(PDFName.of('Outlines'), root);
};

export const open = (bytes: Uint8Array, password?: string): Promise<PDFDocumentProxy> =>
  getDocument({ data: bytes.slice(), password, verbosity: 0, standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/' }).promise;

export const pageText = async (pdf: PDFDocumentProxy, n: number): Promise<string> => {
  const content = await (await pdf.getPage(n)).getTextContent();
  return content.items.map((i) => ('str' in i ? i.str : '')).join('');
};

export const texts = async (bytes: Uint8Array, password?: string): Promise<string[]> => {
  const pdf = await open(bytes, password);
  return Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pageText(pdf, i + 1)));
};

export const page = (id: string, index: number, extra: Partial<PageEntry> = {}): PageEntry => ({
  id: crypto.randomUUID(),
  source: { id, index },
  rotation: 0,
  marks: [],
  ...extra,
});

export const input = (bytes: Uint8Array, pages: PageEntry[], more: Partial<BuildInput> = {}): BuildInput => ({
  sources: [{ id: 'main', bytes }],
  pages,
  rasters: {},
  ...more,
});

let qpdf: boolean | undefined;
/** Second opinion from an unrelated PDF library, where it is installed. */
export const qpdfCheck = (bytes: Uint8Array, password = ''): void => {
  if (qpdf === undefined) {
    try {
      execFileSync('qpdf', ['--version'], { stdio: 'ignore' });
      qpdf = true;
    } catch {
      qpdf = false;
    }
  }
  if (!qpdf) return;
  const dir = mkdtempSync(path.join(tmpdir(), 'pw-'));
  try {
    const file = path.join(dir, 'out.pdf');
    writeFileSync(file, bytes);
    execFileSync('qpdf', [`--password=${password}`, '--check', file], { stdio: 'pipe' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

export const decompress = (bytes: Uint8Array): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pw-'));
  try {
    writeFileSync(path.join(dir, 'in.pdf'), bytes);
    return execFileSync('qpdf', ['--qdf', '--object-streams=disable', path.join(dir, 'in.pdf'), '-'], {
      maxBuffer: 1 << 28,
    }).toString('latin1');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

export const oneOfEach: Mark[] = [
  { id: '1', type: 'highlight', color: '#ffd54a', rects: [{ x: 50, y: 396, w: 120, h: 20 }], rot: 0 },
  { id: '2', type: 'underline', color: '#1b7f5c', rects: [{ x: 50, y: 396, w: 120, h: 20 }], rot: 0 },
  { id: '3', type: 'strike', color: '#c43d3d', rects: [{ x: 50, y: 396, w: 120, h: 20 }], rot: 0 },
  { id: '4', type: 'ink', color: '#2255cc', width: 2, strokes: [[{ x: 60, y: 200 }, { x: 80, y: 240 }, { x: 120, y: 210 }]] },
  { id: '5', type: 'rect', color: '#c43d3d', width: 2, rect: { x: 200, y: 200, w: 60, h: 40 } },
  { id: '6', type: 'ellipse', color: '#c43d3d', width: 2, rect: { x: 280, y: 200, w: 60, h: 40 } },
  { id: '7', type: 'line', color: '#222222', width: 1.5, a: { x: 60, y: 150 }, b: { x: 160, y: 150 } },
  { id: '8', type: 'arrow', color: '#222222', width: 1.5, a: { x: 180, y: 150 }, b: { x: 280, y: 170 } },
  { id: '9', type: 'text', color: '#222222', size: 12, rot: 0, rect: { x: 60, y: 80, w: 150, h: 36 }, text: 'Hello – world', lines: ['Hello – world'] },
  { id: '10', type: 'note', color: '#ffd54a', rot: 0, at: { x: 330, y: 330 }, text: 'Check this ✓ हिन्दी' },
];
