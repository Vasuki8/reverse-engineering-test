import { PDFDocument, PDFHexString, PDFString, type PDFDict } from '@cantoo/pdf-lib';
import { MARK_KEY, rgb } from './draw';
import { markBounds } from './geometry';
import type { InspectResult, Mark, Pt, Rect, Rotation } from './model';
import { uid } from './model';
import { annotations, arrayAt, dictAt, N, nameAt, numberAt, numbers, pageNodes, rectAt, setAnnotations } from './pdfutil';

const MAX_POINTS = 200_000;

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e6;
const isPt = (v: unknown): v is Pt => !!v && num((v as Pt).x) && num((v as Pt).y);
const isRect = (v: unknown): v is Rect =>
  isPt(v) && num((v as Rect).w) && num((v as Rect).h) && (v as Rect).w >= 0 && (v as Rect).h >= 0;
const isRot = (v: unknown): v is Rotation => v === 0 || v === 90 || v === 180 || v === 270;
const isWidth = (v: unknown): v is number => num(v) && v > 0 && v <= 200;
const list = <T>(v: unknown, test: (x: unknown) => x is T, min = 1): v is T[] =>
  Array.isArray(v) && v.length >= min && v.length <= MAX_POINTS && v.every(test);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length <= 100_000;

/** Reads a mark stored in a file. The file may come from anyone, so trust nothing. */
export const parseMark = (json: string): Mark | null => {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const { type, color, rot, width, rect, text } = raw;
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return null;
  const base = { id: uid(), color };
  switch (type) {
    case 'highlight':
    case 'underline':
    case 'strike':
      return list(raw.rects, isRect) && isRot(rot)
        ? { ...base, type, rects: raw.rects, rot, ...(isText(text) ? { text } : {}) }
        : null;
    case 'ink':
      return list(raw.strokes, (s): s is Pt[] => list(s, isPt)) && isWidth(width)
        ? { ...base, type, strokes: raw.strokes, width }
        : null;
    case 'rect':
    case 'ellipse':
      return isRect(rect) && isWidth(width) ? { ...base, type, rect, width } : null;
    case 'line':
    case 'arrow':
      return isPt(raw.a) && isPt(raw.b) && isWidth(width)
        ? { ...base, type, a: raw.a, b: raw.b, width }
        : null;
    case 'text':
      return isRect(rect) && isRot(rot) && isText(text) && list(raw.lines, isText) && isWidth(raw.size)
        ? { ...base, type, rect, rot, text, lines: raw.lines, size: raw.size, ...(raw.numbering === true ? { numbering: true } : {}) }
        : null;
    case 'note':
      return isPt(raw.at) && isRot(rot) && isText(text) ? { ...base, type, at: raw.at, rot, text } : null;
    default:
      return null;
  }
};

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.05;

/** False when another app has changed the annotation since this one wrote it. */
const stillMatches = (annot: PDFDict, mark: Mark): boolean => {
  const rect = rectAt(annot, 'Rect');
  const box = markBounds(mark);
  if (!rect || !near(rect.x, box.x) || !near(rect.y, box.y) || !near(rect.w, box.w) || !near(rect.h, box.h)) {
    return false;
  }
  if (mark.type !== 'text') {
    const c = numbers(arrayAt(annot, 'C'));
    if (c.length !== 3 || !rgb(mark.color).every((v, i) => near(v, c[i]!))) return false;
  }
  if (mark.type === 'text' || mark.type === 'note') {
    const contents = annot.lookup(N('Contents'));
    if (!(contents instanceof PDFHexString || contents instanceof PDFString)) return false;
    return contents.decodeText() === mark.text;
  }
  return true;
};

export const hasSignatures = (doc: PDFDocument): boolean => {
  const form = dictAt(doc.catalog, 'AcroForm');
  return !!form && ((numberAt(form, 'SigFlags') ?? 0) & 1) === 1;
};

export const loadPdf = (bytes: Uint8Array, password?: string): Promise<PDFDocument> =>
  PDFDocument.load(bytes, {
    updateMetadata: false,
    preserveXFA: true,
    parseSpeed: 1500,
    // An empty string is a real password: files with editing limits open with it.
    password: password ?? '',
  });

export const inspectPdf = async (bytes: Uint8Array, password?: string): Promise<InspectResult> => {
  const doc = await loadPdf(bytes, password);
  const pages = pageNodes(doc);
  const signed = hasSignatures(doc);
  const marks: Record<number, Mark[]> = {};
  if (!signed) {
    pages.forEach(({ node }, index) => {
      const all = annotations(node);
      const lifted = all.filter(({ dict }) => {
        const data = dict.lookup(N(MARK_KEY));
        if (!(data instanceof PDFHexString) || nameAt(dict, 'Subtype') === 'Widget') return false;
        const mark = parseMark(data.decodeText());
        if (!mark || !stillMatches(dict, mark)) return false;
        (marks[index] ??= []).push(mark);
        return true;
      });
      if (lifted.length) {
        setAnnotations(
          doc.context,
          node,
          all.filter((a) => !lifted.includes(a)).map((a) => a.ref),
        );
      }
    });
  }
  const changed = Object.keys(marks).length > 0;
  return {
    pageCount: pages.length,
    bytes: changed ? await doc.save({ updateFieldAppearances: false, addDefaultPage: false }) : bytes,
    marks,
    signed,
  };
};
