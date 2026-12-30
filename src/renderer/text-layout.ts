import { BASELINE } from '../engine/draw';
import { uprightSize } from '../engine/geometry';
import { LINE_HEIGHT, TEXT_PADDING, type Rect, type TextMark } from '../engine/model';
import { encodeWinAnsi } from '../engine/winansi';

/** Arial and Liberation Sans share Helvetica's letter widths, so wrapping matches the PDF. */
export const TEXT_FONT = 'Arial, "Liberation Sans", Helvetica, sans-serif';

const context = document.createElement('canvas').getContext('2d')!;

const measure = (text: string, size: number): number => {
  context.font = `${size}px ${TEXT_FONT}`;
  return context.measureText(text).width;
};

/** Breaks text into lines no wider than `width` points. */
export const wrap = (text: string, size: number, width: number): string[] => {
  const limit = Math.max(size, width - 2 * TEXT_PADDING);
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];
    let line = '';
    for (const word of paragraph.replaceAll('\t', '    ').split(/(?<=\s)/)) {
      if (line && measure((line + word).trimEnd(), size) > limit) {
        lines.push(line.trimEnd());
        line = '';
      }
      line += word;
      // A single word wider than the box has to break somewhere.
      while (measure(line.trimEnd(), size) > limit && [...line].length > 1) {
        const chars = [...line];
        let fit = 1;
        while (fit < chars.length && measure(chars.slice(0, fit + 1).join(''), size) <= limit) fit++;
        lines.push(chars.slice(0, fit).join(''));
        line = chars.slice(fit).join('');
      }
    }
    lines.push(line.trimEnd());
    return lines;
  });
};

const boxHeight = (lines: number, size: number): number => lines * size * LINE_HEIGHT + 2 * TEXT_PADDING;

/** Resizes the box to its text, keeping the top left corner where the reader sees it. */
const resize = (mark: TextMark, width: number, height: number): Rect => {
  const { x, y, w, h } = mark.rect;
  switch (mark.rot) {
    case 0:
      return { x, y: y + h - height, w: width, h: height };
    case 90:
      return { x, y, w: height, h: width };
    case 180:
      return { x: x + w - width, y, w: width, h: height };
    case 270:
      return { x: x + w - height, y: y + h - width, w: height, h: width };
  }
};

/** Re-wraps a text mark. `hug` also narrows the box to its longest line. */
export const reflow = (mark: TextMark, hug = false): TextMark => {
  const { w } = uprightSize(mark.rect, mark.rot);
  const lines = wrap(mark.text, mark.size, w);
  const width = hug
    ? Math.min(w, Math.max(...lines.map((l) => measure(l, mark.size)), mark.size) + 2 * TEXT_PADDING + 1)
    : w;
  return { ...mark, lines, rect: resize(mark, width, boxHeight(lines.length, mark.size)) };
};

export const needsRaster = (mark: TextMark): boolean => mark.lines.some((l) => encodeWinAnsi(l) === null);

/**
 * Draws text as a picture, for scripts and symbols that a PDF's built-in fonts
 * lack. The text itself is still stored with the annotation.
 */
export const rasterize = (mark: TextMark): string => {
  const { w, h } = uprightSize(mark.rect, mark.rot);
  const scale = Math.min(4, 4000 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const c = canvas.getContext('2d')!;
  c.scale(canvas.width / w, canvas.height / h);
  c.font = `${mark.size}px ${TEXT_FONT}`;
  c.fillStyle = mark.color;
  mark.lines.forEach((line, i) => {
    c.fillText(line, TEXT_PADDING, TEXT_PADDING + (i * LINE_HEIGHT + BASELINE) * mark.size);
  });
  return canvas.toDataURL('image/png');
};
