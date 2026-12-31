/** Page numbers and watermarks: the same thing placed on every page. */
import { applyMatrix, corners, rectOf, uprightMatrix, uprightSize } from '../engine/geometry';
import { uid, type ImageMark, type Mark, type PageEntry, type Rect, type Rotation, type TextMark } from '../engine/model';
import { h } from './dom';
import { reflow, TEXT_FONT } from './text-layout';

export interface PageShape {
  /** The page's own box, in page space */
  box: Rect;
  /** How far the page is turned for the reader */
  rot: Rotation;
}

export interface NumberOptions {
  place: `${'top' | 'bottom'}-${'left' | 'center' | 'right'}`;
  format: 'n' | 'page' | 'of';
  first: number;
  skipFirst: boolean;
  size: number;
}

export interface WatermarkOptions {
  text: string;
  color: string;
  /** 0 to 1 */
  strength: number;
  diagonal: boolean;
}

const MARGIN = 26;

/** Turns a box given as the reader sees the page (origin bottom left) into page space. */
const place = ({ box, rot }: PageShape, upright: Rect): Rect =>
  rectOf(corners(upright).map((p) => applyMatrix(uprightMatrix(box, rot), p)));

const isNumber = (mark: Mark): boolean => mark.type === 'text' && !!mark.numbering;
const isWatermark = (mark: Mark): boolean => mark.type === 'image' && !!mark.watermark;

export const isAutomatic = (mark: Mark): boolean => isNumber(mark) || isWatermark(mark);
export const hasNumbers = (pages: PageEntry[]): boolean => pages.some((p) => p.marks.some(isNumber));
export const hasWatermark = (pages: PageEntry[]): boolean => pages.some((p) => p.marks.some(isWatermark));

const without = (page: PageEntry, test: (mark: Mark) => boolean): PageEntry =>
  page.marks.some(test) ? { ...page, marks: page.marks.filter((m) => !test(m)) } : page;

export const removeNumbers = (pages: PageEntry[]): PageEntry[] => pages.map((p) => without(p, isNumber));
export const removeWatermark = (pages: PageEntry[]): PageEntry[] => pages.map((p) => without(p, isWatermark));

/** Numbers every page, replacing numbers added earlier. */
export const addNumbers = (pages: PageEntry[], shapeOf: (page: PageEntry) => PageShape, options: NumberOptions): PageEntry[] => {
  const { format, first, skipFirst, size } = options;
  const [edge, side] = options.place.split('-') as ['top' | 'bottom', 'left' | 'center' | 'right'];
  const last = first + pages.length - 1 - (skipFirst ? 1 : 0);
  return removeNumbers(pages).map((page, i) => {
    if (skipFirst && i === 0) return page;
    const n = first + i - (skipFirst ? 1 : 0);
    const text = { n: `${n}`, page: `Page ${n}`, of: `${n} of ${last}` }[format];
    const shape = shapeOf(page);
    const sheet = uprightSize(shape.box, shape.rot);
    // Measure first, then line the box up with the edge of the sheet.
    const draft = reflow({ id: uid(), type: 'text', color: '#1c1f24', size, rot: 0, text, lines: [text], rect: { x: 0, y: 0, w: 400, h: size } }, true);
    const { w, h: height } = draft.rect;
    const x = { left: MARGIN, center: (sheet.w - w) / 2, right: sheet.w - MARGIN - w }[side];
    const y = edge === 'bottom' ? MARGIN - height / 2 : sheet.h - MARGIN - height / 2;
    const mark: TextMark = { ...draft, rot: shape.rot, rect: place(shape, { x, y, w, h: height }), numbering: true };
    return { ...page, marks: [...page.marks, mark] };
  });
};

/** Draws the watermark once per page size, see-through apart from the letters. */
const watermarkPicture = (sheet: { w: number; h: number }, { text, color, strength, diagonal }: WatermarkOptions): string => {
  const scale = Math.min(2, 2000 / Math.max(sheet.w, sheet.h));
  const canvas = h('canvas', { width: Math.max(1, Math.round(sheet.w * scale)), height: Math.max(1, Math.round(sheet.h * scale)) });
  const c = canvas.getContext('2d')!;
  const angle = diagonal ? -Math.atan2(canvas.height, canvas.width) : 0;
  const room = (diagonal ? Math.hypot(canvas.width, canvas.height) : canvas.width) * 0.74;
  c.font = `bold 100px ${TEXT_FONT}`;
  const size = Math.min((100 * room) / c.measureText(text).width, Math.min(canvas.width, canvas.height) * 0.22);
  c.translate(canvas.width / 2, canvas.height / 2);
  c.rotate(angle);
  c.font = `bold ${size}px ${TEXT_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.globalAlpha = strength;
  c.fillStyle = color;
  c.fillText(text, 0, 0);
  return canvas.toDataURL('image/png');
};

/** Puts the watermark on every page, replacing one added earlier. */
export const addWatermark = (pages: PageEntry[], shapeOf: (page: PageEntry) => PageShape, options: WatermarkOptions): PageEntry[] => {
  const pictures = new Map<string, string>();
  return removeWatermark(pages).map((page) => {
    const { box, rot } = shapeOf(page);
    const sheet = uprightSize(box, rot);
    const key = `${Math.round(sheet.w)}x${Math.round(sheet.h)}`;
    const src = pictures.get(key) ?? watermarkPicture(sheet, options);
    pictures.set(key, src);
    const mark: ImageMark = { id: uid(), type: 'image', color: options.color, src, rot, rect: box, watermark: true };
    // Below other marks, so it never tints a signature or comment.
    return { ...page, marks: [mark, ...page.marks] };
  });
};
