/** Draws marks on screen. Mirrors engine/draw.ts, which writes them to the file. */
import { BASELINE, inkPath } from '../engine/draw';
import { arrowHead, markupLine, markupLineWidth, uprightSize } from '../engine/geometry';
import { LINE_HEIGHT, NOTE_SIZE, TEXT_PADDING, type Mark, type Pt } from '../engine/model';
import { markBounds } from '../engine/geometry';
import { TEXT_FONT } from './text-layout';
import { css, uprightToScreen, type View } from './view-geometry';

const NS = 'http://www.w3.org/2000/svg';

export const svg = (tag: string, attrs: Record<string, string | number> = {}, ...children: Node[]): SVGElement => {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
  element.append(...children);
  return element;
};

const line = (a: Pt, b: Pt): string => `M${a.x} ${a.y}L${b.x} ${b.y}`;

const strokePath = (d: string, color: string, width: number): SVGElement =>
  svg('path', {
    d,
    fill: 'none',
    stroke: color,
    'stroke-width': width,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });

const draw = (mark: Mark, view: View): SVGElement => {
  const page = { transform: css(view.matrix).replaceAll(',', '') };
  switch (mark.type) {
    case 'highlight':
      return svg(
        'g',
        page,
        ...mark.rects.map((r) => svg('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: mark.color })),
      );
    case 'underline':
    case 'strike': {
      const { type } = mark;
      return svg(
        'g',
        page,
        ...mark.rects.map((r) => {
          const [a, b] = markupLine(type, r, mark.rot);
          return strokePath(line(a, b), mark.color, markupLineWidth(r, mark.rot));
        }),
      );
    }
    case 'ink': {
      const d = mark.strokes
        .flatMap(inkPath)
        .map((s) =>
          s.op === 'C'
            ? `C${s.c1.x} ${s.c1.y} ${s.c2.x} ${s.c2.y} ${s.p.x} ${s.p.y}`
            : `${s.op}${s.p.x} ${s.p.y}`,
        )
        .join('');
      return svg('g', page, strokePath(d, mark.color, mark.width));
    }
    case 'rect': {
      const { x, y, w, h } = mark.rect;
      return svg(
        'g',
        page,
        svg('rect', { x, y, width: w, height: h, fill: 'none', stroke: mark.color, 'stroke-width': mark.width }),
      );
    }
    case 'ellipse': {
      const { x, y, w, h } = mark.rect;
      return svg(
        'g',
        page,
        svg('ellipse', {
          cx: x + w / 2,
          cy: y + h / 2,
          rx: w / 2,
          ry: h / 2,
          fill: 'none',
          stroke: mark.color,
          'stroke-width': mark.width,
        }),
      );
    }
    case 'line':
    case 'arrow': {
      let d = line(mark.a, mark.b);
      if (mark.type === 'arrow') {
        const [l, r] = arrowHead(mark.a, mark.b, mark.width);
        d += `${line(l, mark.b)}L${r.x} ${r.y}`;
      }
      return svg('g', page, strokePath(d, mark.color, mark.width));
    }
    case 'text': {
      const transform = css(uprightToScreen(view, mark.rect, mark.rot)).replaceAll(',', '');
      return svg(
        'g',
        { transform },
        ...mark.lines.map((text, i) =>
          svg(
            'text',
            {
              x: TEXT_PADDING,
              y: TEXT_PADDING + (i * LINE_HEIGHT + BASELINE) * mark.size,
              'font-size': mark.size,
              'font-family': TEXT_FONT,
              fill: mark.color,
              'xml:space': 'preserve',
            },
            document.createTextNode(text),
          ),
        ),
      );
    }
    case 'image': {
      const { w, h } = uprightSize(mark.rect, mark.rot);
      return svg(
        'g',
        { transform: css(uprightToScreen(view, mark.rect, mark.rot)).replaceAll(',', '') },
        svg('image', { href: mark.src, width: w, height: h, preserveAspectRatio: 'none' }),
      );
    }
    case 'redact': {
      const { x, y, w, h } = mark.rect;
      return svg('g', { ...page, class: 'redaction' }, svg('rect', { x, y, width: w, height: h, fill: '#000' }));
    }
    case 'note': {
      const s = NOTE_SIZE;
      const at = (x: number, y: number): string => `${x} ${s - y}`;
      const bubble = `M${at(1, 5.5)}L${at(1, s - 1)}L${at(s - 1, s - 1)}L${at(s - 1, 5.5)}L${at(10, 5.5)}L${at(5.5, 1)}L${at(5.5, 5.5)}Z`;
      const ink = '#26262e';
      return svg(
        'g',
        { transform: css(uprightToScreen(view, markBounds(mark), mark.rot)).replaceAll(',', '') },
        svg('path', { d: bubble, fill: mark.color, stroke: ink, 'stroke-width': 1, 'stroke-linejoin': 'round' }),
        svg('path', { d: `M${at(4.5, 14.5)}L${at(15.5, 14.5)}M${at(4.5, 10.5)}L${at(12, 10.5)}`, stroke: ink, 'stroke-width': 1.2 }),
      );
    }
  }
};

/** Highlights go in `under`, which blends with the page like real ink. */
export const drawMarks = (under: SVGElement, over: SVGElement, marks: readonly Mark[], view: View): void => {
  const low: SVGElement[] = [];
  const high: SVGElement[] = [];
  for (const mark of marks) (mark.type === 'highlight' ? low : high).push(draw(mark, view));
  under.replaceChildren(...low);
  over.replaceChildren(...high);
};
