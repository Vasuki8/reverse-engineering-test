import { NOTE_SIZE, type Mark, type Pt, type Rect, type Rotation } from './model';

export type Matrix = [number, number, number, number, number, number];

export const applyMatrix = (m: Matrix, p: Pt): Pt => ({
  x: m[0] * p.x + m[2] * p.y + m[4],
  y: m[1] * p.x + m[3] * p.y + m[5],
});

export const rectOf = (points: Pt[]): Rect => {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const { x, y } of points) {
    x1 = Math.min(x1, x);
    y1 = Math.min(y1, y);
    x2 = Math.max(x2, x);
    y2 = Math.max(y2, y);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
};

export const corners = (r: Rect): Pt[] => [
  { x: r.x, y: r.y },
  { x: r.x + r.w, y: r.y },
  { x: r.x + r.w, y: r.y + r.h },
  { x: r.x, y: r.y + r.h },
];

export const inflate = (r: Rect, by: number): Rect => ({
  x: r.x - by,
  y: r.y - by,
  w: r.w + 2 * by,
  h: r.h + 2 * by,
});

/** Width and height of a box as the reader sees it on a page turned by `rot`. */
export const uprightSize = (r: Rect, rot: Rotation): { w: number; h: number } =>
  rot % 180 === 0 ? { w: r.w, h: r.h } : { w: r.h, h: r.w };

/**
 * Maps an upright box (origin bottom left, as the reader sees it) onto `r` in
 * page space, for a page shown turned clockwise by `rot`.
 */
export const uprightMatrix = (r: Rect, rot: Rotation): Matrix => {
  switch (rot) {
    case 0:
      return [1, 0, 0, 1, r.x, r.y];
    case 90:
      return [0, 1, -1, 0, r.x + r.w, r.y];
    case 180:
      return [-1, 0, 0, -1, r.x + r.w, r.y + r.h];
    case 270:
      return [0, -1, 1, 0, r.x, r.y + r.h];
  }
};

/** Arrow head as two points either side of the tip `b`. */
export const arrowHead = (a: Pt, b: Pt, width: number): [Pt, Pt] => {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const length = Math.max(8, width * 4);
  const wing = (offset: number): Pt => ({
    x: b.x - length * Math.cos(angle + offset),
    y: b.y - length * Math.sin(angle + offset),
  });
  return [wing(Math.PI / 7), wing(-Math.PI / 7)];
};

/** Line drawn for an underline or strikethrough on one rect. */
export const markupLine = (type: 'underline' | 'strike', r: Rect, rot: Rotation): [Pt, Pt] => {
  const { w, h } = uprightSize(r, rot);
  const y = type === 'underline' ? h * 0.06 : h * 0.42;
  const m = uprightMatrix(r, rot);
  return [applyMatrix(m, { x: 0, y }), applyMatrix(m, { x: w, y })];
};

export const markupLineWidth = (r: Rect, rot: Rotation): number =>
  Math.max(0.75, uprightSize(r, rot).h * 0.07);

/** Page-space box that contains everything a mark draws. */
export const markBounds = (mark: Mark): Rect => {
  switch (mark.type) {
    case 'highlight':
    case 'underline':
    case 'strike':
      return rectOf(mark.rects.flatMap(corners));
    case 'ink':
      return inflate(rectOf(mark.strokes.flat()), mark.width / 2 + 1);
    case 'rect':
    case 'ellipse':
      return inflate(mark.rect, mark.width / 2);
    case 'line':
      return inflate(rectOf([mark.a, mark.b]), mark.width / 2 + 1);
    case 'arrow':
      return inflate(
        rectOf([mark.a, mark.b, ...arrowHead(mark.a, mark.b, mark.width)]),
        mark.width / 2 + 1,
      );
    case 'text':
    case 'image':
    case 'redact':
      return mark.rect;
    case 'note':
      return {
        x: mark.at.x - NOTE_SIZE / 2,
        y: mark.at.y - NOTE_SIZE / 2,
        w: NOTE_SIZE,
        h: NOTE_SIZE,
      };
  }
};

const movePt = (p: Pt, dx: number, dy: number): Pt => ({ x: p.x + dx, y: p.y + dy });
const moveRect = (r: Rect, dx: number, dy: number): Rect => ({ ...r, x: r.x + dx, y: r.y + dy });

export const translateMark = <M extends Mark>(mark: M, dx: number, dy: number): M => {
  const m: Mark = mark;
  switch (m.type) {
    case 'highlight':
    case 'underline':
    case 'strike':
      return { ...m, rects: m.rects.map((r) => moveRect(r, dx, dy)) } as Mark as M;
    case 'ink':
      return { ...m, strokes: m.strokes.map((s) => s.map((p) => movePt(p, dx, dy))) } as Mark as M;
    case 'line':
    case 'arrow':
      return { ...m, a: movePt(m.a, dx, dy), b: movePt(m.b, dx, dy) } as Mark as M;
    case 'note':
      return { ...m, at: movePt(m.at, dx, dy) } as Mark as M;
    default:
      return { ...m, rect: moveRect(m.rect, dx, dy) } as Mark as M;
  }
};
