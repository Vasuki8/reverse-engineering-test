import type { PageEntry } from '../engine/model';
import { announce, h } from './dom';
import type { Editor } from './editor';
import { drawMarks, svg } from './marks-view';
import { pdfjs } from './pdf';
import { viewFor } from './view-geometry';
import type { Viewer } from './viewer';

const WIDTH = 132;

interface Item {
  el: HTMLLIElement;
  frame: HTMLElement;
  number: HTMLElement;
  entry: PageEntry | null;
  drawn: PageEntry | null;
  visible: boolean;
}

/** The page list: pick, reorder and act on whole pages. */
export class Thumbs {
  selected = new Set<string>();
  onSelection: () => void = () => {};
  allowed: () => boolean = () => true;
  onMenuDelete: () => void = () => {};

  readonly #items = new Map<string, Item>();
  #anchor: string | null = null;
  #observer: IntersectionObserver;
  #queue: Promise<void> = Promise.resolve();
  #drag: { pointer: number; startX: number; startY: number; id: string; active: boolean; before: number | null; chip: HTMLElement | null; frame: number; y: number } | null = null;

  constructor(
    private readonly editor: Editor,
    private readonly viewer: Viewer,
    readonly list: HTMLOListElement,
  ) {
    this.#observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          const item = this.#items.get((target as HTMLElement).dataset.page!);
          if (!item) continue;
          item.visible = isIntersecting;
          if (isIntersecting) this.#draw(item);
        }
      },
      { root: list, rootMargin: '300px 0px' },
    );
    list.addEventListener('keydown', (e) => this.#key(e));
    list.addEventListener('pointerdown', (e) => this.#down(e));
    list.addEventListener('pointermove', (e) => this.#move(e));
    list.addEventListener('pointerup', (e) => this.#up(e));
    list.addEventListener('pointercancel', () => this.#endDrag());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.#drag?.active) {
        e.stopImmediatePropagation();
        this.#endDrag();
        announce('Move cancelled');
      }
    }, true);
  }

  /** Selected pages in document order, or the page being viewed. */
  targets(): string[] {
    const ids = this.editor.pages.filter((p) => this.selected.has(p.id)).map((p) => p.id);
    return ids.length ? ids : this.viewer.currentId ? [this.viewer.currentId] : [];
  }

  sync(): void {
    const { pages } = this.editor;
    const wanted = new Set(pages.map((p) => p.id));
    for (const [id, item] of this.#items) {
      if (wanted.has(id)) continue;
      this.#observer.unobserve(item.el);
      item.el.remove();
      this.#items.delete(id);
    }
    for (const id of this.selected) if (!wanted.has(id)) this.selected.delete(id);
    pages.forEach((entry, i) => {
      let item = this.#items.get(entry.id);
      if (!item) {
        const frame = h('span', { className: 'thumb-page' });
        const number = h('span', { className: 'thumb-number' });
        const el = h('li', { data: { page: entry.id }, attrs: { role: 'option' }, tabIndex: -1 }, frame, number);
        item = { el, frame, number, entry: null, drawn: null, visible: false };
        this.#items.set(entry.id, item);
        this.#observer.observe(el);
      }
      if (item.entry !== entry) {
        item.entry = entry;
        this.#size(item);
        if (item.visible) this.#draw(item);
      }
      item.number.textContent = String(i + 1);
      item.el.setAttribute('aria-label', `Page ${i + 1}${entry.marks.length ? ', has annotations' : ''}`);
      if (this.list.children[i] !== item.el) this.list.insertBefore(item.el, this.list.children[i] ?? null);
    });
    this.#paintSelection();
  }

  /** Form values are not part of the page list, so redraw those thumbnails on request. */
  refresh(id: string): void {
    const item = this.#items.get(id);
    if (!item) return;
    item.drawn = null;
    if (item.visible) this.#draw(item);
  }

  markCurrent(): void {
    for (const [id, { el }] of this.#items) {
      if (id === this.viewer.currentId) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    }
    const current = this.viewer.currentId && this.#items.get(this.viewer.currentId);
    if (current && !this.list.contains(document.activeElement)) current.el.scrollIntoView({ block: 'nearest' });
    this.#paintSelection();
  }

  #size(item: Item): void {
    const view = this.viewer.views.get(item.entry!.id);
    if (!view) return;
    const ratio = view.view.height / view.view.width;
    const width = ratio > 1.6 ? (WIDTH * 1.6) / ratio : WIDTH;
    item.frame.style.width = `${width}px`;
    item.frame.style.height = `${width * ratio}px`;
  }

  #draw(item: Item): void {
    if (item.drawn === item.entry) return;
    const entry = (item.drawn = item.entry!);
    // One at a time, so thumbnails never compete with the page being read.
    this.#queue = this.#queue.then(async () => {
      if (item.drawn !== entry || !item.visible) {
        if (item.drawn === entry) item.drawn = null;
        return;
      }
      const page = entry.source && this.editor.sources.get(entry.source.id)?.pages[entry.source.index];
      const shown = this.viewer.views.get(entry.id);
      if (!shown) return;
      const width = item.frame.clientWidth || WIDTH;
      const scale = width / viewFor(shown.box, shown.rotation, 1).width;
      const nodes: Node[] = [];
      if (page) {
        const viewport = page.getViewport({ scale: (scale / (page.userUnit || 1)) * devicePixelRatio, rotation: shown.rotation });
        const canvas = h('canvas', { width: Math.max(1, Math.round(viewport.width)), height: Math.max(1, Math.round(viewport.height)) });
        await page.render({ canvas, viewport, annotationMode: pdfjs.AnnotationMode.ENABLE_STORAGE }).promise;
        nodes.push(canvas);
      }
      const under = svg('svg', { class: 'marks under' });
      const over = svg('svg', { class: 'marks over' });
      drawMarks(under, over, entry.marks, viewFor(shown.box, shown.rotation, scale));
      item.frame.replaceChildren(...nodes, under, over);
    }).catch(console.error);
  }

  // ------------------------------------------------------------ selection

  #paintSelection(): void {
    const active = this.#anchor && this.#items.has(this.#anchor) ? this.#anchor : (this.viewer.currentId ?? this.editor.pages[0]?.id);
    for (const [id, { el }] of this.#items) {
      el.setAttribute('aria-selected', String(this.selected.has(id)));
      el.tabIndex = id === active ? 0 : -1;
    }
  }

  setSelection(ids: Iterable<string>, anchor?: string): void {
    this.selected = new Set(ids);
    if (anchor) this.#anchor = anchor;
    this.#paintSelection();
    this.onSelection();
  }

  selectAll(): void {
    this.setSelection(this.editor.pages.map((p) => p.id));
    announce(`${this.editor.pages.length} pages selected`);
  }

  #range(from: string, to: string): string[] {
    const ids = this.editor.pages.map((p) => p.id);
    const a = ids.indexOf(from);
    const b = ids.indexOf(to);
    return ids.slice(Math.min(a, b), Math.max(a, b) + 1);
  }

  #click(id: string, event: MouseEvent): void {
    if (event.shiftKey && this.#anchor) this.setSelection(this.#range(this.#anchor, id));
    else if (event.ctrlKey || event.metaKey) {
      const next = new Set(this.selected);
      if (!next.delete(id)) next.add(id);
      this.setSelection(next, id);
    } else {
      this.setSelection([id], id);
      this.viewer.scrollToPage(id);
    }
    this.#items.get(id)?.el.focus({ preventScroll: true });
  }

  #key(event: KeyboardEvent): void {
    const id = (event.target as HTMLElement).closest<HTMLElement>('li')?.dataset.page;
    if (!id) return;
    const ids = this.editor.pages.map((p) => p.id);
    const index = ids.indexOf(id);
    const step = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      if (event.altKey && Number.isFinite(step)) {
        this.moveBy(step as 1 | -1);
        return;
      }
      const next = ids[Math.max(0, Math.min(ids.length - 1, index + step))]!;
      if (event.shiftKey) this.setSelection(this.#range((this.#anchor ??= id), next));
      else {
        this.setSelection([next], next);
        this.viewer.scrollToPage(next);
      }
      const { el } = this.#items.get(next)!;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      if (!this.selected.has(id)) this.setSelection([id], id);
      this.onMenuDelete();
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      this.setSelection([id], id);
      this.viewer.scrollToPage(id);
    }
  }

  /** Moves the selected pages one place up or down. */
  moveBy(step: 1 | -1): void {
    if (!this.allowed()) return;
    const ids = new Set(this.targets());
    const { pages } = this.editor;
    const indexes = pages.flatMap((p, i) => (ids.has(p.id) ? [i] : []));
    const edge = step < 0 ? indexes[0]! - 1 : indexes.at(-1)! + 2;
    if (edge < 0 || edge > pages.length) return;
    this.#moveTo(ids, edge);
  }

  /** Puts pages before position `before` in the current order. */
  #moveTo(ids: Set<string>, before: number): void {
    const { pages } = this.editor;
    const moving = pages.filter((p) => ids.has(p.id));
    const rest = pages.filter((p) => !ids.has(p.id));
    const at = pages.slice(0, before).filter((p) => !ids.has(p.id)).length;
    const next = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
    if (next.every((p, i) => p === pages[i])) return;
    const focused = this.list.contains(document.activeElement) ? moving[0]!.id : null;
    this.editor.commit(next);
    if (focused) {
      const { el } = this.#items.get(focused)!;
      el.scrollIntoView({ block: 'nearest' });
      el.focus({ preventScroll: true });
    }
    announce(`${moving.length === 1 ? 'Page' : `${moving.length} pages`} moved to position ${at + 1}`);
  }

  // ------------------------------------------------------------ drag to reorder

  #down(event: PointerEvent): void {
    const id = (event.target as HTMLElement).closest<HTMLElement>('li')?.dataset.page;
    if (!id || event.button !== 0 || this.#drag) return;
    event.preventDefault();
    this.#drag = {
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      id,
      active: false,
      before: null,
      chip: null,
      frame: 0,
      y: event.clientY,
    };
    this.list.setPointerCapture(event.pointerId);
  }

  #move(event: PointerEvent): void {
    const drag = this.#drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    drag.y = event.clientY;
    if (!drag.active) {
      if (!this.allowed() || Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
      drag.active = true;
      if (!this.selected.has(drag.id)) this.setSelection([drag.id], drag.id);
      const count = this.selected.size;
      drag.chip = h('div', { className: 'drag-chip', textContent: count === 1 ? '1 page' : `${count} pages`, attrs: { 'aria-hidden': 'true' } });
      document.body.append(drag.chip);
      document.documentElement.classList.add('dragging-pages');
      for (const id of this.selected) this.#items.get(id)?.el.classList.add('lifted');
      const tick = (): void => {
        if (!this.#drag?.active) return;
        this.#autoScroll();
        this.#placeMarker();
        this.#drag.frame = requestAnimationFrame(tick);
      };
      tick();
    }
    drag.chip!.style.translate = `${event.clientX + 14}px ${event.clientY + 10}px`;
  }

  #autoScroll(): void {
    const { y } = this.#drag!;
    const box = this.list.getBoundingClientRect();
    const zone = 60;
    const over = y < box.top + zone ? y - box.top - zone : y > box.bottom - zone ? y - box.bottom + zone : 0;
    if (over) this.list.scrollTop += Math.max(-zone, Math.min(zone, over)) / 5;
  }

  #placeMarker(): void {
    const drag = this.#drag!;
    const items = [...this.list.children] as HTMLElement[];
    const rects = items.map((el) => el.getBoundingClientRect());
    let before = rects.findIndex((r) => drag.y < r.top + r.height / 2);
    if (before < 0) before = items.length;
    const { pages } = this.editor;
    // Dropping a lone block next to itself changes nothing, so show no marker.
    const indexes = pages.flatMap((p, i) => (this.selected.has(p.id) ? [i] : []));
    const first = indexes[0]!;
    const last = indexes.at(-1)!;
    const solid = last - first + 1 === indexes.length;
    if (solid && before >= first && before <= last + 1) {
      drag.before = null;
      delete this.list.dataset.drop;
      return;
    }
    drag.before = before;
    const above = rects[before - 1];
    const below = rects[before];
    const y = above && below ? (above.bottom + below.top) / 2 : below ? below.top - 4 : above!.bottom + 4;
    const box = this.list.getBoundingClientRect();
    this.list.dataset.drop = '';
    this.list.style.setProperty('--drop-x', `${box.left + 14}px`);
    this.list.style.setProperty('--drop-y', `${Math.max(box.top, Math.min(box.bottom, y))}px`);
    this.list.style.setProperty('--drop-w', `${this.list.clientWidth - 28}px`);
  }

  #up(event: PointerEvent): void {
    const drag = this.#drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    if (drag.active) {
      // The marker only follows once per frame, so it can still be at an earlier spot.
      drag.y = event.clientY;
      this.#placeMarker();
    }
    const { active, before, id } = drag;
    this.#endDrag();
    if (!active) this.#click(id, event);
    else if (before !== null) this.#moveTo(new Set(this.selected), before);
  }

  #endDrag(): void {
    const drag = this.#drag;
    if (!drag) return;
    this.#drag = null;
    cancelAnimationFrame(drag.frame);
    drag.chip?.remove();
    document.documentElement.classList.remove('dragging-pages');
    delete this.list.dataset.drop;
    for (const { el } of this.#items.values()) el.classList.remove('lifted');
  }

  clear(): void {
    for (const { el } of this.#items.values()) this.#observer.unobserve(el);
    this.#items.clear();
    this.selected.clear();
    this.#anchor = null;
    this.list.replaceChildren();
  }
}
