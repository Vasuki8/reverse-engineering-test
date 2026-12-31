import type { PageEntry, Pt } from '../engine/model';
import type { Editor, Limits } from './editor';
import { PageView, type PageHost } from './page-view';

const GAP = 20;
const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

/** The scrolling column of pages. Only pages near the window are drawn. */
export class Viewer {
  readonly views = new Map<string, PageView>();
  zoom = 1;
  /** What the zoom follows when the window changes size */
  fit: 'width' | 'page' | null = 'width';
  currentId: string | null = null;
  onCurrent: () => void = () => {};
  onLayout: () => void = () => {};
  onTextReady: (view: PageView) => void = () => {};

  #observer: IntersectionObserver;
  #rerender = 0;

  constructor(
    private readonly editor: Editor,
    readonly stage: HTMLElement,
    readonly column: HTMLElement,
    private readonly linkService: object,
  ) {
    this.#observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          const view = this.views.get((target as HTMLElement).dataset.page!);
          if (!view) continue;
          if (isIntersecting) {
            if (!view.rendered) void view.render().catch(console.error);
          } else if (!view.inUse) view.release();
        }
      },
      { root: stage, rootMargin: '100% 0px' },
    );
    stage.addEventListener('scroll', () => this.#updateCurrent(), { passive: true });
    new ResizeObserver(() => {
      if (this.fit) this.applyZoom(this.#fitZoom(), true);
    }).observe(stage);
    stage.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        this.fit = null;
        this.applyZoom(this.zoom * Math.exp(-event.deltaY / 300), false, { x: event.clientX, y: event.clientY });
      },
      { passive: false },
    );
  }

  get #host(): PageHost {
    return {
      source: (id) => this.editor.sources.get(id),
      limits: () => this.editor.doc?.limits as Limits,
      linkService: this.linkService,
      textReady: (view) => this.onTextReady(view),
    };
  }

  /** Brings the screen in line with the document's page list. */
  sync(): void {
    const wanted = new Set(this.editor.pages.map((p) => p.id));
    for (const [id, view] of this.views) {
      if (wanted.has(id)) continue;
      this.#observer.unobserve(view.el);
      view.release();
      view.el.remove();
      this.views.delete(id);
    }
    let previous: Element | null = null;
    this.editor.pages.forEach((entry, index) => {
      let view = this.views.get(entry.id);
      const fresh = !view;
      if (!view) {
        view = new PageView(this.#host, entry);
        this.views.set(entry.id, view);
      }
      const before: PageEntry = view.entry;
      view.entry = entry;
      if (fresh || before.rotation !== entry.rotation) {
        view.layout(this.zoom);
        if (view.rendered) void view.render().catch(console.error);
      } else if (before.marks !== entry.marks) {
        view.drawMarks();
      }
      view.el.setAttribute('aria-label', `Page ${index + 1} of ${this.editor.pages.length}`);
      const next: Element | null = previous ? previous.nextElementSibling : this.column.firstElementChild;
      if (next !== view.el) this.column.insertBefore(view.el, next);
      if (fresh) this.#observer.observe(view.el);
      previous = view.el;
    });
    if (this.fit) this.applyZoom(this.#fitZoom(), true);
    this.#updateCurrent();
  }

  #fitZoom(): number {
    const sizes = [...this.views.values()].map((v) => v.naturalSize);
    if (!sizes.length) return 1;
    // Narrow screens have a smaller margin.
    const gap = parseFloat(getComputedStyle(this.column).paddingInlineStart);
    const across = (this.stage.clientWidth - 2 * gap) / Math.max(...sizes.map((s) => s.width));
    const down = (this.stage.clientHeight - 2 * GAP) / Math.max(...sizes.map((s) => s.height));
    return Math.min(2, Math.max(0.1, this.fit === 'page' ? Math.min(across, down) : across));
  }

  zoomToFit(fit: 'width' | 'page' = 'width'): void {
    const page = this.currentId;
    this.fit = fit;
    this.applyZoom(this.#fitZoom(), true);
    if (fit === 'page' && page) this.scrollToPage(page);
  }

  zoomTo(value: number): void {
    this.fit = null;
    this.applyZoom(value);
  }

  step(direction: 1 | -1): void {
    this.fit = null;
    const next =
      direction > 0 ? STEPS.find((s) => s > this.zoom + 0.005) : STEPS.findLast((s) => s < this.zoom - 0.005);
    if (next) this.applyZoom(next);
  }

  /** Changes size while keeping the point under `anchor` (or the top of the view) still. */
  applyZoom(value: number, keepTop = false, anchor?: { x: number; y: number }): void {
    const zoom = Math.min(5, Math.max(0.1, value));
    if (Math.abs(zoom - this.zoom) < 1e-4) return;
    const box = this.stage.getBoundingClientRect();
    const at = anchor ?? { x: box.left + box.width / 2, y: keepTop ? box.top + 1 : box.top + box.height / 2 };
    const view = this.viewAt(at.y) ?? null;
    const before = view?.el.getBoundingClientRect();
    const fraction = before && { x: (at.x - before.left) / before.width, y: (at.y - before.top) / before.height };
    this.zoom = zoom;
    for (const v of this.views.values()) v.layout(zoom);
    if (view && fraction) {
      const after = view.el.getBoundingClientRect();
      this.stage.scrollTop += after.top + fraction.y * after.height - at.y;
      this.stage.scrollLeft += after.left + fraction.x * after.width - at.x;
    }
    // The old picture is stretched until zooming settles, then redrawn sharp.
    clearTimeout(this.#rerender);
    this.#rerender = window.setTimeout(() => {
      for (const v of this.views.values()) if (v.rendered) void v.render().catch(console.error);
    }, 160);
    this.onLayout();
  }

  /** The page at a height on screen, or the nearest one. */
  viewAt(clientY: number): PageView | undefined {
    let best: PageView | undefined;
    let distance = Infinity;
    // Pages are stacked in order, so a binary search would do; page counts are small enough.
    for (const { id } of this.editor.pages) {
      const view = this.views.get(id);
      if (!view) continue;
      const r = view.el.getBoundingClientRect();
      const d = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
      if (d < distance) {
        best = view;
        distance = d;
      }
      if (d === 0 || r.top > clientY + distance) break;
    }
    return best;
  }

  #updateCurrent(): void {
    const box = this.stage.getBoundingClientRect();
    const id = this.viewAt(box.top + box.height * 0.35)?.entry.id ?? null;
    if (id === this.currentId) return;
    this.currentId = id;
    this.onCurrent();
  }

  /** `down` is how far below the page's top edge to go, as a fraction of its height. */
  scrollToPage(id: string, smooth = false, down = 0): void {
    const view = this.views.get(id);
    if (!view) return;
    const box = view.el.getBoundingClientRect();
    const top = this.stage.scrollTop + box.top + down * box.height - this.stage.getBoundingClientRect().top - GAP / 2;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.stage.scrollTo({ top, behavior: smooth && !calm ? 'smooth' : 'instant' });
  }

  /** Where the reader is, so that they can be brought back. */
  get place(): { id: string; down: number } | null {
    const top = this.stage.getBoundingClientRect().top + GAP / 2;
    const view = this.viewAt(top);
    if (!view) return null;
    const box = view.el.getBoundingClientRect();
    return { id: view.entry.id, down: (top - box.top) / box.height };
  }

  /** Scrolls so that a point on a page is comfortably visible. */
  reveal(view: PageView, point: Pt): void {
    const box = this.stage.getBoundingClientRect();
    const r = view.el.getBoundingClientRect();
    const y = r.top + point.y;
    if (y > box.top + 60 && y < box.bottom - 120) return;
    this.stage.scrollTop += y - (box.top + box.height / 3);
  }

  clear(): void {
    for (const view of this.views.values()) {
      this.#observer.unobserve(view.el);
      view.release();
    }
    this.views.clear();
    this.column.replaceChildren();
    this.currentId = null;
  }
}
