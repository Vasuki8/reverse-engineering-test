import type { PDFPageProxy, RenderTask } from 'pdfjs-dist';
import { addRotation, type Mark, type PageEntry, type Rotation } from '../engine/model';
import { h } from './dom';
import type { Limits, Source } from './editor';
import { drawMarks, svg } from './marks-view';
import { pdfjs } from './pdf';
import { viewFor, type View } from './view-geometry';

/** Phones and tablets have less memory for pictures, and show nothing at all when it runs out. */
const MAX_PIXELS = matchMedia('(pointer: coarse)').matches ? 12_000_000 : 32_000_000;

// PDF.js adds a file name to this address for each kind of comment icon. After
// the "#" the name has no effect, so every comment gets this one picture.
const NOTE_ICON = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M2 2h16v12h-9l-4 4v-4h-3z" fill="#ffd54a" stroke="#5c4a00" stroke-linejoin="round"/></svg>',
)}#`;

export interface PageHost {
  source(id: string): Source | undefined;
  limits(): Limits;
  linkService: object;
  /** Called once a page's text can be selected and searched. */
  textReady(view: PageView): void;
}

/** One page on screen: picture, selectable text, form fields and marks. */
export class PageView {
  readonly el: HTMLElement;
  readonly under = svg('svg', { class: 'marks under', 'aria-hidden': 'true' });
  readonly over = svg('svg', { class: 'marks over', 'aria-hidden': 'true' });
  view!: View;
  /** A mark being drawn or dragged, shown in place of the stored one. */
  draft: Mark | null = null;
  textLayer: InstanceType<typeof pdfjs.TextLayer> | null = null;
  textDiv: HTMLElement | null = null;

  readonly #page: PDFPageProxy | null;
  readonly #source: Source | undefined;
  #canvas: HTMLCanvasElement | null = null;
  #formDiv: HTMLElement | null = null;
  #task: RenderTask | null = null;
  #generation = 0;
  #rendered = false;
  /** Text and form fields are built once per rotation, then scaled by CSS. */
  #layers: { rotation: Rotation } | null = null;

  constructor(
    private readonly host: PageHost,
    public entry: PageEntry,
  ) {
    this.#source = entry.source ? host.source(entry.source.id) : undefined;
    this.#page = entry.source ? (this.#source?.pages[entry.source.index] ?? null) : null;
    this.el = h('div', { className: 'page', data: { page: entry.id }, attrs: { role: 'group' } });
    this.el.append(this.under, this.over);
  }

  get box(): number[] {
    return this.#page?.view ?? [0, 0, this.entry.size?.w ?? 612, this.entry.size?.h ?? 792];
  }

  get rotation(): Rotation {
    return addRotation(this.#page?.rotate ?? 0, this.entry.rotation);
  }

  get userUnit(): number {
    return this.#page?.userUnit ?? 1;
  }

  /** Size in CSS pixels at 100% */
  get naturalSize(): { width: number; height: number } {
    return viewFor(this.box, this.rotation, (96 / 72) * this.userUnit);
  }

  get rendered(): boolean {
    return this.#rendered;
  }

  layout(zoom: number): void {
    const scale = zoom * (96 / 72);
    this.view = viewFor(this.box, this.rotation, scale * this.userUnit);
    const { style } = this.el;
    style.width = `${this.view.width}px`;
    style.height = `${this.view.height}px`;
    style.setProperty('--scale-factor', String(scale));
    style.setProperty('--user-unit', String(this.userUnit));
    this.drawMarks();
  }

  drawMarks(): void {
    const { draft } = this;
    let { marks } = this.entry;
    if (draft) {
      marks = marks.some((m) => m.id === draft.id)
        ? marks.map((m) => (m.id === draft.id ? draft : m))
        : [...marks, draft];
    }
    drawMarks(this.under, this.over, marks, this.view);
  }

  /**
   * Draws the picture at the current size, then adds text and form fields if
   * they aren't there yet. Fields must survive a redraw: replacing one that
   * someone is about to type in would lose what they type.
   */
  async render(): Promise<void> {
    this.#rendered = true;
    const generation = ++this.#generation;
    this.#task?.cancel();
    const page = this.#page;
    if (!page) {
      this.host.textReady(this);
      return;
    }
    const { rotation } = this;
    const scale = this.view.scale / this.userUnit;
    const pixels = this.view.width * this.view.height * devicePixelRatio ** 2;
    const density = devicePixelRatio * Math.min(1, Math.sqrt(MAX_PIXELS / pixels));

    const canvas = h('canvas', { attrs: { 'aria-hidden': 'true' } });
    const sharp = page.getViewport({ scale: scale * density, rotation });
    canvas.width = Math.max(1, Math.round(sharp.width));
    canvas.height = Math.max(1, Math.round(sharp.height));
    const task = (this.#task = page.render({
      canvas,
      viewport: sharp,
      annotationMode: pdfjs.AnnotationMode.ENABLE_FORMS,
    }));
    try {
      await task.promise;
    } catch (error) {
      if (generation !== this.#generation || error instanceof pdfjs.RenderingCancelledException) return;
      throw error;
    }
    if (generation !== this.#generation) return;
    this.#canvas?.remove();
    this.#canvas = canvas;
    this.el.prepend(canvas);

    if (this.#layers?.rotation === rotation) this.textLayer?.update({ viewport: page.getViewport({ scale, rotation }) });
    else await this.#buildLayers(page, rotation, scale);
  }

  async #buildLayers(page: PDFPageProxy, rotation: Rotation, scale: number): Promise<void> {
    const layers = (this.#layers = { rotation });
    const stale = (): boolean => layers !== this.#layers;
    const viewport = page.getViewport({ scale, rotation });
    const textDiv = h('div', { className: 'textLayer' });
    const layer = new pdfjs.TextLayer({
      textContentSource: await page.getTextContent({ includeMarkedContent: false }),
      container: textDiv,
      viewport,
    } as ConstructorParameters<typeof pdfjs.TextLayer>[0]);
    if (stale()) return;
    this.textDiv?.remove();
    this.under.after(textDiv);
    this.textDiv = textDiv;
    this.textLayer = layer;
    await layer.render();
    if (stale()) return;

    const annotations = await page.getAnnotations({ intent: 'display' });
    if (stale()) return;
    this.#formDiv?.remove();
    this.#formDiv = null;
    if (annotations.length) {
      const div = h('div', { className: 'annotationLayer' });
      const options = {
        div,
        page,
        viewport: viewport.clone({ dontFlip: true }),
        annotations,
        annotationStorage: this.#source!.pdf.annotationStorage,
        linkService: this.host.linkService,
        renderForms: true,
        enableAnnotationEditing: false,
        enableScripting: false,
        imageResourcesPath: NOTE_ICON,
        accessibilityManager: null,
        annotationCanvasMap: null,
        annotationEditorUIManager: null,
        structTreeLayer: null,
        commentManager: null,
      };
      this.#formDiv = div;
      textDiv.after(div);
      await new pdfjs.AnnotationLayer(options as never).render(options as never);
      if (stale()) return;
      if (!this.host.limits().fill) {
        for (const control of div.querySelectorAll<HTMLInputElement>('input, textarea, select, button')) {
          control.disabled = true;
        }
      }
    }
    // Lets a selection drag continue past the last word on a line. Added last,
    // so it also shows that the page is complete.
    textDiv.append(h('div', { className: 'endOfContent' }));
    this.host.textReady(this);
  }

  /** Frees the page's picture and text once it is far off screen. */
  release(): void {
    if (!this.#rendered) return;
    this.#rendered = false;
    this.#generation++;
    this.#layers = null;
    this.#task?.cancel();
    this.#task = null;
    this.#canvas?.remove();
    this.#canvas = null;
    this.textLayer?.cancel();
    this.textDiv?.remove();
    this.#formDiv?.remove();
    this.textLayer = this.textDiv = this.#formDiv = null;
    this.#page?.cleanup();
  }

  /** True while someone is typing in one of this page's form fields. */
  get inUse(): boolean {
    return this.el.contains(document.activeElement);
  }
}
