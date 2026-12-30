/** Turns pointer and keyboard input on the pages into marks. */
import { markBounds, translateMark, uprightSize } from '../engine/geometry';
import {
  LINE_HEIGHT,
  NOTE_SIZE,
  TEXT_PADDING,
  uid,
  type Mark,
  type NoteMark,
  type Pt,
  type Rect,
  type Rotation,
  type TextMark,
} from '../engine/model';
import { announce, h } from './dom';
import type { Editor } from './editor';
import { drawMarks, svg } from './marks-view';
import type { PageView } from './page-view';
import { reflow, TEXT_FONT } from './text-layout';
import { css, rectToPage, rectToScreen, toPage, toScreen, uprightToScreen } from './view-geometry';
import type { Viewer } from './viewer';

export type Tool =
  | 'select' | 'highlight' | 'underline' | 'strike' | 'draw' | 'text' | 'note'
  | 'rect' | 'ellipse' | 'line' | 'arrow' | 'check' | 'cross' | 'image' | 'redact' | 'sign';

export interface Style {
  color: string;
  width: number;
  size: number;
}

export type StyleGroup = 'highlight' | 'line' | 'ink' | 'text' | 'note';

export const styleGroup = (type: Tool | Mark['type']): StyleGroup | null => {
  switch (type) {
    case 'highlight':
      return 'highlight';
    case 'underline':
    case 'strike':
      return 'line';
    case 'draw':
    case 'ink':
    case 'rect':
    case 'ellipse':
    case 'line':
    case 'arrow':
    case 'check':
    case 'cross':
      return 'ink';
    case 'text':
      return 'text';
    case 'note':
      return 'note';
    default:
      return null;
  }
};

const isMarkup = (tool: string): tool is 'highlight' | 'underline' | 'strike' =>
  tool === 'highlight' || tool === 'underline' || tool === 'strike';

const segmentDistance = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};

const inside = (p: Pt, r: Rect, slack = 0): boolean =>
  p.x >= r.x - slack && p.x <= r.x + r.w + slack && p.y >= r.y - slack && p.y <= r.y + r.h + slack;

/** Whether a point in page space touches what a mark draws. */
const touches = (mark: Mark, p: Pt, slack: number): boolean => {
  switch (mark.type) {
    case 'highlight':
    case 'underline':
    case 'strike':
      return mark.rects.some((r) => inside(p, r));
    case 'ink':
      return mark.strokes.some((s) =>
        s.some((a, i) => segmentDistance(p, a, s[i + 1] ?? a) <= mark.width / 2 + slack),
      );
    case 'line':
    case 'arrow':
      return segmentDistance(p, mark.a, mark.b) <= mark.width / 2 + slack;
    case 'rect': {
      const { rect, width } = mark;
      const edge = width / 2 + slack;
      return inside(p, rect, edge) && !inside(p, rect, -edge);
    }
    case 'ellipse': {
      const { x, y, w, h } = mark.rect;
      const rx = w / 2 || 0.01;
      const ry = h / 2 || 0.01;
      const d = Math.hypot((p.x - x - rx) / rx, (p.y - y - ry) / ry);
      return Math.abs(d - 1) * Math.min(rx, ry) <= mark.width / 2 + slack;
    }
    case 'image':
      return !mark.watermark && inside(p, mark.rect, slack / 2);
    default:
      return inside(p, markBounds(mark), slack / 2);
  }
};

/** Ticks and crosses as pen strokes, in sixths of their size, as the reader sees them. */
const SIGNS: Record<'check' | 'cross', [number, number][][]> = {
  check: [[[-3, 0], [-1, 2.4]], [[-1, 2.4], [3, -2.6]]],
  cross: [[[-2.4, -2.4], [2.4, 2.4]], [[-2.4, 2.4], [2.4, -2.4]]],
};
const SIGN_SIZE = 12;

const caretAt = (x: number, y: number): { node: Node; offset: number } | null => {
  let found: { node: Node; offset: number } | null = null;
  if ('caretPositionFromPoint' in document) {
    const position = document.caretPositionFromPoint(x, y);
    found = position && { node: position.offsetNode, offset: position.offset };
  } else {
    // Safari's older name for it
    const range = (document as Document).caretRangeFromPoint(x, y);
    found = range && { node: range.startContainer, offset: range.startOffset };
  }
  return found?.node.nodeType === Node.TEXT_NODE ? found : null;
};

type Drag =
  | { kind: 'move'; mark: Mark; from: Pt; moved: boolean }
  | { kind: 'resize'; mark: Mark; handle: string; start: Rect }
  | { kind: 'draw'; points: Pt[] }
  | { kind: 'shape'; from: Pt }
  | { kind: 'area'; from: Pt }
  /** Marking text with a finger, where a drag would otherwise scroll */
  | { kind: 'words'; node: Node; offset: number }
  | { kind: 'text'; from: Pt };

export class Tools {
  tool: Tool = 'select';
  selected: { pageId: string; markId: string } | null = null;
  /** The signature or picture waiting to be placed. `width` is in points. */
  stamp: { src: string; ratio: number; width?: number } | null = null;
  styles: Record<StyleGroup, Style> = {
    highlight: { color: '#ffd54a', width: 1, size: 12 },
    line: { color: '#c8322b', width: 1, size: 12 },
    ink: { color: '#1f4fc4', width: 2, size: 12 },
    text: { color: '#1c1f24', width: 1, size: 14 },
    note: { color: '#ffd54a', width: 1, size: 12 },
  };
  onChange: () => void = () => {};
  /** Whether marks may be added at all */
  allowed: () => boolean = () => true;

  #drag: Drag | null = null;
  #view: PageView | null = null;
  #pointer = -1;
  #editing: { finish(): void } | null = null;
  readonly #box = h('div', { className: 'selection' });
  readonly #ghost = svg('svg', { class: 'marks over ghost', 'aria-hidden': 'true' });

  constructor(
    private readonly editor: Editor,
    private readonly viewer: Viewer,
  ) {
    const { column } = viewer;
    column.addEventListener('pointerdown', (e) => this.#down(e));
    column.addEventListener('pointermove', (e) => this.#move(e));
    column.addEventListener('pointerup', (e) => this.#up(e));
    column.addEventListener('pointercancel', () => this.#cancel());
    column.addEventListener('pointerleave', () => this.#ghost.remove());
    column.addEventListener('dblclick', (e) => this.#doubleClick(e));
    viewer.stage.addEventListener('pointerdown', (e) => {
      if (e.target === viewer.stage || e.target === column) this.select(null);
    });
  }

  // ------------------------------------------------------------ tool and selection

  setTool(tool: Tool): void {
    this.finishEditing();
    this.#cancel();
    this.#ghost.remove();
    this.tool = tool;
    if (tool !== 'select') this.selected = null;
    this.viewer.column.dataset.tool = tool;
    // Text already selected when a markup tool is chosen gets marked at once.
    if (isMarkup(tool)) this.#markSelection(tool);
    this.refresh();
    this.onChange();
  }

  select(target: { pageId: string; markId: string } | null): void {
    this.selected = target;
    this.refresh();
    this.onChange();
  }

  get selectedMark(): Mark | undefined {
    const { selected } = this;
    return selected
      ? this.editor.page(selected.pageId)?.marks.find((m) => m.id === selected.markId)
      : undefined;
  }

  get style(): { group: StyleGroup; value: Style } | null {
    const mark = this.selectedMark;
    const group = styleGroup(mark?.type ?? this.tool);
    if (!group) return null;
    const value = { ...this.styles[group] };
    if (mark) {
      value.color = mark.color;
      if ('width' in mark) value.width = mark.width;
      if ('size' in mark) value.size = mark.size;
    }
    return { group, value };
  }

  setStyle(change: Partial<Style>): void {
    const current = this.style;
    if (!current) return;
    Object.assign(this.styles[current.group], change);
    const mark = this.selectedMark;
    if (mark && this.selected) {
      const next = { ...mark } as Mark;
      if (change.color) next.color = change.color;
      if (change.width && 'width' in next) next.width = change.width;
      if (change.size && next.type === 'text') next.size = change.size;
      this.editor.replaceMark(this.selected.pageId, next.type === 'text' ? reflow(next) : next);
    }
    this.onChange();
  }

  deleteSelected(): boolean {
    if (!this.selected || !this.selectedMark || !this.allowed()) return false;
    const { pageId, markId } = this.selected;
    this.selected = null;
    this.editor.removeMark(pageId, markId);
    this.onChange();
    announce('Deleted');
    return true;
  }

  nudge(dx: number, dy: number): boolean {
    const mark = this.selectedMark;
    if (!mark || !this.selected || isMarkup(mark.type) || !this.allowed()) return false;
    const view = this.viewer.views.get(this.selected.pageId);
    if (!view) return false;
    // Arrow keys follow the screen, whichever way the page is turned.
    const a = toPage(view.view, { x: 0, y: 0 });
    const b = toPage(view.view, { x: dx * view.view.scale, y: dy * view.view.scale });
    this.editor.replaceMark(this.selected.pageId, translateMark(mark, b.x - a.x, b.y - a.y));
    return true;
  }

  editSelected(): boolean {
    const mark = this.selectedMark;
    const view = this.selected && this.viewer.views.get(this.selected.pageId);
    if (!view || !mark || !this.allowed()) return false;
    if (mark.type === 'text') this.#editText(view, mark, false);
    else if (mark.type === 'note') this.#editNote(view, mark, false);
    else return false;
    return true;
  }

  /** Redraws the selection outline. Call after any layout or document change. */
  refresh(): void {
    const mark = this.selectedMark;
    const view = this.selected && this.viewer.views.get(this.selected.pageId);
    if (!mark || !view) {
      if (this.selected) this.selected = null;
      this.#box.remove();
      return;
    }
    this.#drawBox(view, view.draft?.id === mark.id ? view.draft : mark);
  }

  #drawBox(view: PageView, mark: Mark): void {
    const r = rectToScreen(view.view, markBounds(mark));
    Object.assign(this.#box.style, {
      left: `${r.x - 3}px`,
      top: `${r.y - 3}px`,
      width: `${r.w + 6}px`,
      height: `${r.h + 6}px`,
    });
    let handles: [string, number, number][] = [];
    if (this.allowed()) {
      if (mark.type === 'rect' || mark.type === 'ellipse' || mark.type === 'image' || mark.type === 'redact') {
        handles = [['nw', 0, 0], ['ne', 1, 0], ['se', 1, 1], ['sw', 0, 1]];
      } else if (mark.type === 'text' && mark.rot === view.rotation) {
        handles = [['w', 0, 0.5], ['e', 1, 0.5]];
      } else if (mark.type === 'line' || mark.type === 'arrow') {
        handles = (['a', 'b'] as const).map((key) => {
          const p = toScreen(view.view, mark[key]);
          return [key, (p.x - r.x + 3) / (r.w + 6), (p.y - r.y + 3) / (r.h + 6)];
        });
      }
    }
    this.#box.replaceChildren(
      ...handles.map(([name, x, y]) => {
        const handle = h('span', { className: 'handle', data: { handle: name } });
        handle.style.left = `${x * 100}%`;
        handle.style.top = `${y * 100}%`;
        return handle;
      }),
    );
    if (this.#box.parentElement !== view.el) view.el.append(this.#box);
  }

  // ------------------------------------------------------------ pointer input

  #viewOf(event: Event): PageView | undefined {
    const el = (event.target as Element).closest<HTMLElement>('.page');
    return el ? this.viewer.views.get(el.dataset.page!) : undefined;
  }

  #point(view: PageView, event: MouseEvent): Pt {
    const r = view.el.getBoundingClientRect();
    return toPage(view.view, { x: event.clientX - r.left, y: event.clientY - r.top });
  }

  #hit(view: PageView, p: Pt): Mark | undefined {
    const slack = 5 / view.view.scale;
    return view.entry.marks.findLast((m) => touches(m, p, slack));
  }

  #capture(event: PointerEvent, view: PageView, drag: Drag): void {
    event.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    this.#view = view;
    this.#drag = drag;
    this.#pointer = event.pointerId;
    this.viewer.column.setPointerCapture(event.pointerId);
  }

  #down(event: PointerEvent): void {
    if (event.button !== 0 || this.#drag) return;
    const target = event.target as HTMLElement;
    if (target.closest('.editing')) return;
    const view = this.#viewOf(event);
    if (!view) return;
    this.finishEditing();
    const p = this.#point(view, event);

    const { handle } = target.dataset;
    const mark = this.selectedMark;
    if (handle && mark) {
      this.#capture(event, view, { kind: 'resize', mark, handle, start: rectToScreen(view.view, markBounds(mark)) });
      return;
    }

    const { tool } = this;
    if (tool === 'select') {
      const hit = this.#hit(view, p);
      if (hit && !isMarkup(hit.type)) {
        this.select({ pageId: view.entry.id, markId: hit.id });
        if (this.allowed()) this.#capture(event, view, { kind: 'move', mark: hit, from: p, moved: false });
      } else if (!hit) {
        this.select(null);
      }
      return;
    }
    if (!this.allowed()) return;
    if (isMarkup(tool)) {
      // Scans have no text to select, so drag out an area instead.
      if (view.rendered && !view.textDiv?.textContent) this.#capture(event, view, { kind: 'area', from: p });
      else if (event.pointerType === 'touch') {
        const caret = caretAt(event.clientX, event.clientY);
        if (caret && view.textDiv?.contains(caret.node)) this.#capture(event, view, { kind: 'words', ...caret });
      }
      return;
    }
    if (tool === 'draw') this.#capture(event, view, { kind: 'draw', points: [p] });
    else if (tool === 'text') this.#capture(event, view, { kind: 'text', from: p });
    else if (tool === 'note') {
      event.preventDefault();
      const note: NoteMark = {
        id: uid(),
        type: 'note',
        color: this.styles.note.color,
        at: p,
        text: '',
        rot: view.rotation,
      };
      this.#editNote(view, note, true);
    } else if (tool === 'sign' || tool === 'image') {
      event.preventDefault();
      this.placeStamp(view, p);
    } else if (tool === 'check' || tool === 'cross') {
      event.preventDefault();
      this.editor.addMark(view.entry.id, this.#sign(view, tool, p));
    } else this.#capture(event, view, { kind: 'shape', from: p });
  }

  #move(event: PointerEvent): void {
    const drag = this.#drag;
    if (!drag) {
      this.#hover(event);
      return;
    }
    if (event.pointerId !== this.#pointer) return;
    const view = this.#view!;
    const p = this.#point(view, event);
    switch (drag.kind) {
      case 'move': {
        const dx = p.x - drag.from.x;
        const dy = p.y - drag.from.y;
        if (!drag.moved && Math.hypot(dx, dy) * view.view.scale < 3) return;
        drag.moved = true;
        view.draft = translateMark(drag.mark, dx, dy);
        break;
      }
      case 'resize':
        view.draft = this.#resized(view, drag, event, p);
        break;
      case 'draw':
        for (const e of event.getCoalescedEvents?.() ?? [event]) {
          const q = this.#point(view, e);
          const last = drag.points.at(-1)!;
          if (Math.hypot(q.x - last.x, q.y - last.y) * view.view.scale >= 2) drag.points.push(q);
        }
        view.draft = this.#newMark(view, drag, p, event);
        break;
      case 'words': {
        const caret = caretAt(event.clientX, event.clientY);
        if (caret) getSelection()?.setBaseAndExtent(drag.node, drag.offset, caret.node, caret.offset);
        return;
      }
      default:
        view.draft = this.#newMark(view, drag, p, event);
    }
    view.drawMarks();
    if (view.draft && (drag.kind === 'move' || drag.kind === 'resize')) this.#drawBox(view, view.draft);
  }

  #up(event: PointerEvent): void {
    const drag = this.#drag;
    const view = this.#view;
    if (!drag || !view) {
      if (event.button === 0) this.#afterSelect(event);
      return;
    }
    if (event.pointerId !== this.#pointer) return;
    const p = this.#point(view, event);
    const draft = drag.kind === 'draw' || drag.kind === 'text' ? this.#newMark(view, drag, p, event) : view.draft;
    this.#drag = null;
    this.#view = null;
    view.draft = null;
    if (drag.kind === 'text') {
      view.drawMarks();
      this.#startText(view, drag.from, p);
      return;
    }
    if (drag.kind === 'words') {
      if (isMarkup(this.tool)) this.#markSelection(this.tool);
      return;
    }
    if (!draft) {
      view.drawMarks();
      return;
    }
    const pageId = view.entry.id;
    if (drag.kind === 'move' || drag.kind === 'resize') {
      this.editor.replaceMark(pageId, draft);
      this.refresh();
      return;
    }
    this.editor.addMark(pageId, draft);
    // Blacking out usually takes several areas, so that tool stays on.
    if (drag.kind === 'shape' && draft.type !== 'redact') {
      this.setTool('select');
      this.select({ pageId, markId: draft.id });
    }
  }

  #cancel(): void {
    if (this.#view) {
      this.#view.draft = null;
      this.#view.drawMarks();
    }
    this.#drag = null;
    this.#view = null;
    this.refresh();
  }

  /** Escape: stop what is happening, then clear the selection, then the tool. */
  escape(): void {
    if (this.#editing) this.finishEditing();
    else if (this.#drag) this.#cancel();
    else if (this.selected) this.select(null);
    else if (this.tool !== 'select') this.setTool('select');
  }

  #hover(event: PointerEvent): void {
    const view = this.#viewOf(event);
    if (!view) return;
    const p = this.#point(view, event);
    if ((this.tool === 'sign' || this.tool === 'image') && this.stamp) {
      drawMarks(svg('g'), this.#ghost, [this.#stampMark(view, p)], view.view);
      if (this.#ghost.parentElement !== view.el) view.el.append(this.#ghost);
      return;
    }
    if (this.tool !== 'select') return;
    const hit = this.#hit(view, p);
    view.el.dataset.hover = hit ? (isMarkup(hit.type) ? 'markup' : 'mark') : '';
  }

  /** After a click or text selection in the page, with no drag of our own running. */
  #afterSelect(event: PointerEvent): void {
    if (isMarkup(this.tool)) {
      if (this.allowed()) this.#markSelection(this.tool);
      return;
    }
    if (this.tool !== 'select' || !getSelection()?.isCollapsed) return;
    const view = this.#viewOf(event);
    const hit = view && this.#hit(view, this.#point(view, event));
    if (hit && isMarkup(hit.type)) this.select({ pageId: view.entry.id, markId: hit.id });
  }

  #doubleClick(event: MouseEvent): void {
    if (this.tool === 'select' && this.selectedMark && !(event.target as Element).closest('.editing')) this.editSelected();
  }

  #newMark(view: PageView, drag: Drag, p: Pt, event: PointerEvent): Mark | null {
    const { color, width } = this.styles.ink;
    const scale = view.view.scale;
    if (drag.kind === 'draw') {
      return { ...this.#stableId(view), type: 'ink', color, width, strokes: [drag.points] };
    }
    if (drag.kind !== 'shape' && drag.kind !== 'area') return null;
    let to = p;
    const { from } = drag;
    const { tool } = this;
    const line = tool === 'line' || tool === 'arrow';
    if (event.shiftKey && drag.kind === 'shape') {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      if (line) {
        const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        const length = Math.hypot(dx, dy);
        to = { x: from.x + length * Math.cos(angle), y: from.y + length * Math.sin(angle) };
      } else {
        const side = Math.max(Math.abs(dx), Math.abs(dy));
        to = { x: from.x + side * Math.sign(dx || 1), y: from.y + side * Math.sign(dy || 1) };
      }
    }
    if (Math.hypot(to.x - from.x, to.y - from.y) * scale < 4) return null;
    const rect: Rect = {
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
      w: Math.abs(to.x - from.x),
      h: Math.abs(to.y - from.y),
    };
    const id = this.#stableId(view);
    if (tool === 'redact') return { ...id, type: 'redact', color: '#000000', rect };
    if (drag.kind === 'area') {
      const type = tool as 'highlight' | 'underline' | 'strike';
      return { ...id, type, color: this.styles[type === 'highlight' ? 'highlight' : 'line'].color, rects: [rect], rot: view.rotation };
    }
    if (line) return { ...id, type: tool as 'line' | 'arrow', color, width, a: from, b: to };
    return { ...id, type: tool as 'rect' | 'ellipse', color, width, rect };
  }

  /** Keeps one id for a mark from first preview to final version. */
  #stableId(view: PageView): { id: string } {
    return { id: view.draft?.id ?? uid() };
  }

  #resized(view: PageView, drag: Extract<Drag, { kind: 'resize' }>, event: PointerEvent, p: Pt): Mark {
    const { mark, handle, start } = drag;
    if (mark.type === 'line' || mark.type === 'arrow') return { ...mark, [handle]: p };
    const box = view.el.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let left = start.x;
    let top = start.y;
    let right = start.x + start.w;
    let bottom = start.y + start.h;
    const least = 8;
    if (handle.includes('w')) left = Math.min(x, right - least);
    if (handle.includes('e')) right = Math.max(x, left + least);
    if (handle.includes('n')) top = Math.min(y, bottom - least);
    if (handle.includes('s')) bottom = Math.max(y, top + least);
    if (mark.type === 'image') {
      const ratio = start.w / start.h;
      const w = Math.max(right - left, (bottom - top) * ratio);
      const height = w / ratio;
      if (handle.includes('w')) left = right - w;
      else right = left + w;
      if (handle.includes('n')) top = bottom - height;
      else bottom = top + height;
    }
    const rect = rectToPage(view.view, { x: left, y: top, w: right - left, h: bottom - top });
    if (mark.type === 'text') return reflow({ ...mark, rect });
    if (mark.type === 'rect' || mark.type === 'ellipse') {
      const half = mark.width / 2;
      return { ...mark, rect: { x: rect.x + half, y: rect.y + half, w: Math.max(1, rect.w - mark.width), h: Math.max(1, rect.h - mark.width) } };
    }
    return mark.type === 'image' || mark.type === 'redact' ? { ...mark, rect } : mark;
  }

  #sign(view: PageView, type: 'check' | 'cross', at: Pt): Mark {
    const { color, width } = this.styles.ink;
    const { scale } = view.view;
    const middle = toScreen(view.view, at);
    const unit = (SIGN_SIZE / 6) * scale;
    const strokes = SIGNS[type].map((s) => s.map(([x, y]) => toPage(view.view, { x: middle.x + x * unit, y: middle.y + y * unit })));
    return { id: uid(), type: 'ink', color, width, strokes };
  }

  // ------------------------------------------------------------ marking selected text

  #markSelection(type: 'highlight' | 'underline' | 'strike'): void {
    const selection = getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const { color } = this.styles[type === 'highlight' ? 'highlight' : 'line'];
    let next = this.editor.pages;
    for (const view of this.viewer.views.values()) {
      if (!view.textDiv || !range.intersectsNode(view.textDiv)) continue;
      const { rects, text } = this.#textRects(view, range);
      if (rects.length === 0) continue;
      const mark: Mark = { id: uid(), type, color, rects, text, rot: view.rotation };
      next = next.map((p) => (p.id === view.entry.id ? { ...p, marks: [...p.marks, mark] } : p));
    }
    selection.removeAllRanges();
    this.editor.commit(next);
  }

  /** The selected words, and one box per line of them in page space. */
  #textRects(view: PageView, range: Range): { rects: Rect[]; text: string } {
    const origin = view.el.getBoundingClientRect();
    const boxes: Rect[] = [];
    const words: string[] = [];
    const walker = document.createTreeWalker(view.textDiv!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!range.intersectsNode(node)) continue;
      const part = document.createRange();
      part.selectNodeContents(node);
      if (node === range.startContainer) part.setStart(node, range.startOffset);
      if (node === range.endContainer) part.setEnd(node, range.endOffset);
      if (part.collapsed || !part.toString().trim()) continue;
      words.push(part.toString());
      for (const r of part.getClientRects()) {
        if (r.width > 0.5 && r.height > 0.5) boxes.push({ x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height });
      }
    }
    const lines: Rect[] = [];
    for (const box of boxes) {
      const last = lines.at(-1);
      const overlap = last ? Math.min(last.y + last.h, box.y + box.h) - Math.max(last.y, box.y) : 0;
      const gap = last ? Math.max(box.x - (last.x + last.w), last.x - (box.x + box.w)) : Infinity;
      if (last && overlap > Math.min(last.h, box.h) * 0.6 && gap < Math.max(last.h, box.h) * 1.5) {
        const right = Math.max(last.x + last.w, box.x + box.w);
        const bottom = Math.max(last.y + last.h, box.y + box.h);
        last.x = Math.min(last.x, box.x);
        last.y = Math.min(last.y, box.y);
        last.w = right - last.x;
        last.h = bottom - last.y;
      } else lines.push({ ...box });
    }
    return { rects: lines.map((r) => rectToPage(view.view, r)), text: words.join(' ').replace(/\s+/g, ' ').trim().slice(0, 300) };
  }

  // ------------------------------------------------------------ signatures

  #stampMark(view: PageView, center: Pt): Mark {
    const { src, ratio, width = 170 } = this.stamp!;
    const page = view.box as [number, number, number, number];
    const available = uprightSize({ x: 0, y: 0, w: page[2] - page[0], h: page[3] - page[1] }, view.rotation).w;
    let w = Math.min(width, available * 0.4);
    let h = w / ratio;
    if (h > available * 0.6) {
      h = available * 0.6;
      w = h * ratio;
    }
    const turned = view.rotation % 180 !== 0;
    const size = turned ? { w: h, h: w } : { w, h };
    return {
      id: 'ghost',
      type: 'image',
      color: '#000000',
      src,
      rot: view.rotation,
      rect: { x: center.x - size.w / 2, y: center.y - size.h / 2, ...size },
    };
  }

  placeStamp(view: PageView, at: Pt): void {
    if (!this.stamp) return;
    const mark = { ...this.#stampMark(view, at), id: uid() };
    this.editor.addMark(view.entry.id, mark);
    this.setTool('select');
    this.select({ pageId: view.entry.id, markId: mark.id });
    announce('Placed. Use the arrow keys to move it.');
  }

  // ------------------------------------------------------------ typing

  finishEditing(): void {
    const editing = this.#editing;
    this.#editing = null;
    editing?.finish();
  }

  #startText(view: PageView, from: Pt, to: Pt): void {
    const rot: Rotation = view.rotation;
    const { color, size } = this.styles.text;
    const a = toScreen(view.view, from);
    const b = toScreen(view.view, to);
    const { scale } = view.view;
    const dragged = Math.abs(b.x - a.x) > 30;
    const left = dragged ? Math.min(a.x, b.x) : a.x - TEXT_PADDING * scale;
    const top = dragged ? Math.min(a.y, b.y) : a.y - (size * LINE_HEIGHT * scale) / 2;
    const width = dragged ? Math.abs(b.x - a.x) : Math.min(240 * scale, Math.max(60 * scale, view.view.width - left - 8));
    const rect = rectToPage(view.view, { x: left, y: top, w: width, h: size * LINE_HEIGHT * scale });
    const mark: TextMark = { id: uid(), type: 'text', color, size, rot, text: '', lines: [''], rect };
    this.#editText(view, reflow(mark), true, !dragged);
  }

  #editText(view: PageView, mark: TextMark, isNew: boolean, hug = false): void {
    this.finishEditing();
    const pageId = view.entry.id;
    const area = h('textarea', {
      className: 'text-editor editing',
      value: mark.text,
      attrs: { 'aria-label': 'Text', placeholder: 'Type here' },
    });
    let current = mark;
    const place = (): void => {
      const { w, h: height } = uprightSize(current.rect, current.rot);
      Object.assign(area.style, {
        width: `${w}px`,
        height: `${height}px`,
        padding: `${TEXT_PADDING}px`,
        font: `${current.size}px/${LINE_HEIGHT} ${TEXT_FONT}`,
        color: current.color,
        transform: css(uprightToScreen(view.view, current.rect, current.rot)),
      });
    };
    area.addEventListener('input', () => {
      current = reflow({ ...current, text: area.value });
      place();
    });
    place();
    // Hide the stored copy while it is being retyped.
    if (!isNew) {
      view.draft = { ...mark, lines: [] };
      view.drawMarks();
    }
    this.selected = null;
    this.refresh();
    view.el.append(area);
    area.focus();
    area.select();
    const finish = (): void => {
      area.remove();
      view.draft = null;
      const text = area.value.replace(/\s+$/, '');
      const done = reflow({ ...current, text, color: mark.color }, hug);
      if (isNew) {
        if (text) this.editor.addMark(pageId, done);
      } else if (!text) this.editor.removeMark(pageId, mark.id);
      else if (text !== mark.text) this.editor.replaceMark(pageId, done);
      view.drawMarks();
      if (this.tool === 'text') this.setTool('select');
      if (text) this.select({ pageId, markId: mark.id });
      else this.onChange();
    };
    this.#editing = { finish };
    area.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        this.finishEditing();
        this.viewer.stage.focus();
      }
    });
    area.addEventListener('blur', () => {
      if (this.#editing?.finish === finish) this.finishEditing();
    });
  }

  #editNote(view: PageView, mark: NoteMark, isNew: boolean): void {
    this.finishEditing();
    const pageId = view.entry.id;
    const area = h('textarea', { value: mark.text, rows: 4, attrs: { 'aria-label': 'Comment', placeholder: 'Write a comment' } });
    const done = h('button', { type: 'button', className: 'primary', textContent: 'Done' });
    const remove = h('button', { type: 'button', textContent: isNew ? 'Discard' : 'Delete' });
    const card = h('div', { className: 'note-editor editing', attrs: { role: 'group', 'aria-label': 'Comment' } }, area, h('div', { className: 'row' }, remove, done));
    const at = toScreen(view.view, mark.at);
    const size = (NOTE_SIZE / 2) * view.view.scale;
    card.style.left = `${Math.max(4, Math.min(at.x + size + 6, view.view.width - 256))}px`;
    card.style.top = `${Math.max(4, Math.min(at.y - size, view.view.height - 170))}px`;
    if (isNew) {
      view.draft = mark;
      view.drawMarks();
    }
    view.el.append(card);
    area.focus();
    let discard = false;
    const finish = (): void => {
      card.remove();
      view.draft = null;
      const text = area.value.trim();
      if (isNew) {
        if (text && !discard) this.editor.addMark(pageId, { ...mark, text });
      } else if (discard) this.editor.removeMark(pageId, mark.id);
      else if (text !== mark.text) this.editor.replaceMark(pageId, { ...mark, text });
      view.drawMarks();
      if (this.tool === 'note') this.setTool('select');
      if (!discard && (text || !isNew)) this.select({ pageId, markId: mark.id });
      else this.select(null);
    };
    this.#editing = { finish };
    done.addEventListener('click', () => this.finishEditing());
    remove.addEventListener('click', () => {
      discard = true;
      this.finishEditing();
    });
    card.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        this.finishEditing();
        this.viewer.stage.focus();
      }
    });
  }
}
