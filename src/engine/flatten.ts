import { PDFDict, PDFRef, PDFStream, type PDFContext, type PDFDocument, type PDFPageLeaf } from '@cantoo/pdf-lib';
import { applyMatrix, corners, rectOf, type Matrix } from './geometry';
import {
  annotations,
  arrayAt,
  dictAt,
  drawOnPage,
  N,
  nameAt,
  numberAt,
  numbers,
  pageNodes,
  rectAt,
  setAnnotations,
} from './pdfutil';

const HIDDEN = 2;
const NO_VIEW = 32;

/** The picture a form field currently shows, allowing for checkbox states. */
const currentAppearance = (context: PDFContext, widget: PDFDict): PDFRef | undefined => {
  const ap = dictAt(widget, 'AP');
  if (!ap) return undefined;
  let value = ap.get(N('N'));
  const resolved = context.lookup(value);
  if (resolved instanceof PDFDict) {
    const state = nameAt(widget, 'AS');
    value = state ? resolved.get(N(state)) : undefined;
  }
  const stream = context.lookup(value);
  if (!(stream instanceof PDFStream)) return undefined;
  return value instanceof PDFRef ? value : context.register(stream);
};

/** Where an appearance lands on the page (ISO 32000-1, 12.5.5, algorithm 8.1). */
const placement = (stream: PDFStream, widget: PDFDict): Matrix | undefined => {
  const rect = rectAt(widget, 'Rect');
  const bbox = rectAt(stream.dict, 'BBox');
  if (!rect || !bbox) return undefined;
  const raw = numbers(arrayAt(stream.dict, 'Matrix'));
  const matrix = (raw.length === 6 && raw.every(Number.isFinite) ? raw : [1, 0, 0, 1, 0, 0]) as Matrix;
  const box = rectOf(corners(bbox).map((p) => applyMatrix(matrix, p)));
  if (!box.w || !box.h) return undefined;
  const sx = rect.w / box.w;
  const sy = rect.h / box.h;
  return [sx, 0, 0, sy, rect.x - box.x * sx, rect.y - box.y * sy];
};

const flattenPage = (context: PDFContext, node: PDFPageLeaf): void => {
  const all = annotations(node);
  const widgets = all.filter(({ dict }) => nameAt(dict, 'Subtype') === 'Widget');
  if (widgets.length === 0) return;
  const xobjects: Record<string, PDFRef> = {};
  const ops: string[] = [];
  widgets.forEach(({ dict }, i) => {
    if ((numberAt(dict, 'F') ?? 0) & (HIDDEN | NO_VIEW)) return;
    const ref = currentAppearance(context, dict);
    if (!ref) return;
    const stream = context.lookup(ref) as PDFStream;
    const m = placement(stream, dict);
    if (!m) return;
    stream.dict.set(N('Type'), N('XObject'));
    stream.dict.set(N('Subtype'), N('Form'));
    const name = `PwField${i}`;
    xobjects[name] = ref;
    ops.push(`q ${m.map((v) => v.toFixed(4)).join(' ')} cm /${name} Do Q`);
  });
  if (ops.length) drawOnPage(context, node, xobjects, ops.join('\n'));
  setAnnotations(
    context,
    node,
    all.filter((a) => !widgets.includes(a)).map((a) => a.ref),
  );
};

/** Turns form fields into ordinary page content, keeping what they show. */
export const flattenForms = (doc: PDFDocument): void => {
  if (!dictAt(doc.catalog, 'AcroForm')) return;
  // Some files leave it to the viewer to draw field values. Draw those first.
  try {
    for (const field of doc.getForm().getFields()) {
      try {
        if (field.needsAppearancesUpdate()) {
          field.defaultUpdateAppearances(doc.getForm().getDefaultFont());
        }
      } catch {
        // Unsupported field: keep whatever appearance it has.
      }
    }
  } catch {
    // Malformed form: keep existing appearances.
  }
  for (const { node } of pageNodes(doc)) flattenPage(doc.context, node);
  doc.catalog.delete(N('AcroForm'));
};
