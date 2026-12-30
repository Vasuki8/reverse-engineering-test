/** Turns marks into PDF drawing operators and annotation dictionaries. */
import { PDFDict, PDFHexString, PDFName, PDFString, type PDFContext, type PDFRef } from '@cantoo/pdf-lib';
import {
  applyMatrix,
  arrowHead,
  markBounds,
  markupLine,
  markupLineWidth,
  uprightMatrix,
  uprightSize,
  type Matrix,
} from './geometry';
import {
  LINE_HEIGHT,
  NOTE_SIZE,
  TEXT_PADDING,
  type Mark,
  type Pt,
  type Rect,
} from './model';
import { encodeWinAnsi } from './winansi';

/** Marks saved as annotations. The others become part of the page. */
export type AnnotationMark = Exclude<Mark, { type: 'image' | 'redact' }>;

/**
 * Private key that lets this app reopen its own marks as editable objects.
 * It is the app's first name. Changing it would lock the marks in files people have already saved.
 */
export const MARK_KEY = 'PagewrightMark';

/** Baseline offset from the top of a line, in ems. Matches the on-screen text. */
export const BASELINE = 0.97;

const n = (value: number): string => {
  const s = value.toFixed(3).replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
};
const pt = (p: Pt): string => `${n(p.x)} ${n(p.y)}`;
const cm = (m: Matrix): string => `${m.map(n).join(' ')} cm`;

export const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];
const rgbOps = (hex: string): string => rgb(hex).map(n).join(' ');

export type PathStep =
  | { op: 'M' | 'L'; p: Pt }
  | { op: 'C'; c1: Pt; c2: Pt; p: Pt };

/** Smooths a pen stroke. The screen and the saved file both draw this path. */
export const inkPath = (stroke: Pt[]): PathStep[] => {
  const first = stroke[0];
  if (!first) return [];
  if (stroke.length === 1) {
    return [{ op: 'M', p: first }, { op: 'L', p: { x: first.x + 0.01, y: first.y } }];
  }
  const steps: PathStep[] = [{ op: 'M', p: first }];
  let from = first;
  for (let i = 1; i < stroke.length - 1; i++) {
    const q = stroke[i]!;
    const next = stroke[i + 1]!;
    const to = { x: (q.x + next.x) / 2, y: (q.y + next.y) / 2 };
    steps.push({
      op: 'C',
      c1: { x: from.x + (2 / 3) * (q.x - from.x), y: from.y + (2 / 3) * (q.y - from.y) },
      c2: { x: to.x + (2 / 3) * (q.x - to.x), y: to.y + (2 / 3) * (q.y - to.y) },
      p: to,
    });
    from = to;
  }
  steps.push({ op: 'L', p: stroke[stroke.length - 1]! });
  return steps;
};

const pathOps = (steps: PathStep[]): string =>
  steps
    .map((s) =>
      s.op === 'C'
        ? `${pt(s.c1)} ${pt(s.c2)} ${pt(s.p)} c`
        : `${pt(s.p)} ${s.op === 'M' ? 'm' : 'l'}`,
    )
    .join('\n');

const ellipseOps = (r: Rect): string => {
  const k = 0.5522847498;
  const rx = r.w / 2;
  const ry = r.h / 2;
  const cx = r.x + rx;
  const cy = r.y + ry;
  const curve = (...points: [number, number][]) =>
    `${points.map(([x, y]) => pt({ x, y })).join(' ')} c`;
  return [
    `${pt({ x: cx + rx, y: cy })} m`,
    curve([cx + rx, cy + k * ry], [cx + k * rx, cy + ry], [cx, cy + ry]),
    curve([cx - k * rx, cy + ry], [cx - rx, cy + k * ry], [cx - rx, cy]),
    curve([cx - rx, cy - k * ry], [cx - k * rx, cy - ry], [cx, cy - ry]),
    curve([cx + k * rx, cy - ry], [cx + rx, cy - k * ry], [cx + rx, cy]),
    'h',
  ].join('\n');
};

interface Appearance {
  ops: string;
  resources: Record<string, unknown>;
}

const strokeStyle = (color: string, width: number): string =>
  `${rgbOps(color)} RG ${n(width)} w 1 J 1 j`;

const appearance = (mark: AnnotationMark, raster?: PDFRef): Appearance => {
  switch (mark.type) {
    case 'highlight':
      return {
        ops: [
          `/G0 gs ${rgbOps(mark.color)} rg`,
          ...mark.rects.map((r) => `${n(r.x)} ${n(r.y)} ${n(r.w)} ${n(r.h)} re f`),
        ].join('\n'),
        resources: { ExtGState: { G0: { Type: 'ExtGState', BM: 'Multiply' } } },
      };
    case 'underline':
    case 'strike': {
      const { type, color, rot } = mark;
      return {
        ops: mark.rects
          .map((r) => {
            const [a, b] = markupLine(type, r, rot);
            return `${rgbOps(color)} RG ${n(markupLineWidth(r, rot))} w ${pt(a)} m ${pt(b)} l S`;
          })
          .join('\n'),
        resources: {},
      };
    }
    case 'ink':
      return {
        ops: `${strokeStyle(mark.color, mark.width)}\n${mark.strokes.map((s) => pathOps(inkPath(s))).join('\n')}\nS`,
        resources: {},
      };
    case 'rect': {
      const { x, y, w, h } = mark.rect;
      return {
        ops: `${rgbOps(mark.color)} RG ${n(mark.width)} w ${n(x)} ${n(y)} ${n(w)} ${n(h)} re S`,
        resources: {},
      };
    }
    case 'ellipse':
      return {
        ops: `${rgbOps(mark.color)} RG ${n(mark.width)} w\n${ellipseOps(mark.rect)}\nS`,
        resources: {},
      };
    case 'line':
    case 'arrow': {
      let ops = `${strokeStyle(mark.color, mark.width)}\n${pt(mark.a)} m ${pt(mark.b)} l S`;
      if (mark.type === 'arrow') {
        const [l, r] = arrowHead(mark.a, mark.b, mark.width);
        ops += `\n${pt(l)} m ${pt(mark.b)} l ${pt(r)} l S`;
      }
      return { ops, resources: {} };
    }
    case 'text': {
      const { w, h } = uprightSize(mark.rect, mark.rot);
      const place = cm(uprightMatrix(mark.rect, mark.rot));
      if (raster) {
        return {
          ops: `${place}\n${n(w)} 0 0 ${n(h)} 0 0 cm /Im0 Do`,
          resources: { XObject: { Im0: raster } },
        };
      }
      const rows = mark.lines.map((line, i) => {
        const bytes = encodeWinAnsi(line);
        if (!bytes) throw new Error('Text needs a picture fallback but none was supplied');
        const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        const y = h - TEXT_PADDING - (i * LINE_HEIGHT + BASELINE) * mark.size;
        return `1 0 0 1 ${n(TEXT_PADDING)} ${n(y)} Tm <${hex}> Tj`;
      });
      return {
        ops: `${place}\nBT /Helv ${n(mark.size)} Tf ${rgbOps(mark.color)} rg\n${rows.join('\n')}\nET`,
        resources: {
          Font: {
            Helv: {
              Type: 'Font',
              Subtype: 'Type1',
              BaseFont: 'Helvetica',
              Encoding: 'WinAnsiEncoding',
            },
          },
        },
      };
    }
    case 'note': {
      const box = markBounds(mark);
      const s = NOTE_SIZE;
      return {
        ops: [
          cm(uprightMatrix(box, mark.rot)),
          `${rgbOps(mark.color)} rg 0.15 0.15 0.18 RG 1 w 1 j`,
          `1 5.5 m 1 ${n(s - 1)} l ${n(s - 1)} ${n(s - 1)} l ${n(s - 1)} 5.5 l 10 5.5 l 5.5 1 l 5.5 5.5 l h B`,
          `1.2 w 4.5 14.5 m 15.5 14.5 l 4.5 10.5 m 12 10.5 l S`,
        ].join('\n'),
        resources: {},
      };
    }
  }
};

const SUBTYPE = {
  highlight: 'Highlight',
  underline: 'Underline',
  strike: 'StrikeOut',
  ink: 'Ink',
  rect: 'Square',
  ellipse: 'Circle',
  line: 'Line',
  arrow: 'Line',
  text: 'FreeText',
  note: 'Text',
} as const;

const typeSpecific = (mark: AnnotationMark): Record<string, unknown> => {
  switch (mark.type) {
    case 'highlight':
    case 'underline':
    case 'strike':
      return {
        QuadPoints: mark.rects.flatMap((r) => {
          const { w, h } = uprightSize(r, mark.rot);
          const m = uprightMatrix(r, mark.rot);
          // Top left, top right, bottom left, bottom right: the order viewers expect.
          return [
            { x: 0, y: h },
            { x: w, y: h },
            { x: 0, y: 0 },
            { x: w, y: 0 },
          ].flatMap((p) => {
            const q = applyMatrix(m, p);
            return [q.x, q.y];
          });
        }),
      };
    case 'ink':
      return {
        InkList: mark.strokes.map((s) => s.flatMap((p) => [p.x, p.y])),
        BS: { W: mark.width },
      };
    case 'rect':
    case 'ellipse':
      return { BS: { W: mark.width } };
    case 'line':
    case 'arrow':
      return {
        L: [mark.a.x, mark.a.y, mark.b.x, mark.b.y],
        LE: ['None', mark.type === 'arrow' ? 'OpenArrow' : 'None'],
        BS: { W: mark.width },
      };
    case 'text':
      return {
        DA: PDFString.of(`/Helv ${n(mark.size)} Tf ${rgbOps(mark.color)} rg`),
        BS: { W: 0 },
        ...(mark.rot ? { Rotate: mark.rot } : {}),
      };
    case 'note':
      return { Name: 'Comment', Open: false };
  }
};

/** Builds a standard PDF annotation, so other PDF apps can show and edit the mark. */
export const annotationFor = (
  context: PDFContext,
  mark: AnnotationMark,
  pageRef: PDFRef,
  raster?: PDFRef,
): PDFRef => {
  const box = markBounds(mark);
  const bbox = [box.x, box.y, box.x + box.w, box.y + box.h];
  const { ops, resources } = appearance(mark, raster);
  const form = context.flateStream(ops, {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: bbox,
    Resources: resources as never,
  });
  const contents = mark.type === 'text' || mark.type === 'note' ? mark.text : '';
  const dict = context.obj({
    Type: 'Annot',
    Subtype: SUBTYPE[mark.type],
    Rect: bbox,
    // A text annotation's C is its background, so leave that one out.
    ...(mark.type === 'text' ? {} : { C: rgb(mark.color) }),
    // Print flag. Note icons stay off paper.
    F: mark.type === 'note' ? 0 : 4,
    NM: PDFHexString.fromText(mark.id),
    M: PDFString.fromDate(new Date()),
    Contents: PDFHexString.fromText(contents),
    P: pageRef,
    AP: { N: context.register(form) },
    ...typeSpecific(mark),
  } as never) as unknown as PDFDict;
  dict.set(PDFName.of(MARK_KEY), PDFHexString.fromText(JSON.stringify(mark)));
  return context.register(dict);
};
