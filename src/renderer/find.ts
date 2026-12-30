import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { $ } from './dom';
import type { Editor } from './editor';
import type { PageView } from './page-view';
import type { Viewer } from './viewer';

interface PageIndex {
  text: string;
  /** Start of each text item within `text` */
  starts: number[];
  lengths: number[];
}

interface Match {
  pageId: string;
  start: number;
  end: number;
}

/** Firefox before version 140 can't color matches, so there the current one is selected instead. */
const canPaint = 'highlights' in CSS;
const clearPaint = (): void => {
  if (canPaint) CSS.highlights.clear();
  else getSelection()?.removeAllRanges();
};

/** Search across all pages, highlighting matches without altering the page. */
export class Find {
  readonly #bar = $('find-bar');
  readonly #input = $<HTMLInputElement>('find-input');
  readonly #count = $('find-count');
  readonly #cache = new Map<string, Promise<PageIndex>>();
  #matches: Match[] = [];
  #current = -1;
  #run = 0;
  #timer = 0;

  constructor(
    private readonly editor: Editor,
    private readonly viewer: Viewer,
  ) {
    this.#input.addEventListener('input', () => {
      clearTimeout(this.#timer);
      this.#timer = window.setTimeout(() => void this.#search(true), 150);
    });
    this.#bar.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.go(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        this.close();
      }
    });
    $('find-next').addEventListener('click', () => this.go(1));
    $('find-previous').addEventListener('click', () => this.go(-1));
    $('find-close').addEventListener('click', () => this.close());
  }

  open(): void {
    this.#bar.hidden = false;
    const picked = getSelection()?.toString().trim();
    if (picked && picked.length < 80 && !picked.includes('\n')) this.#input.value = picked;
    this.#input.focus();
    this.#input.select();
    void this.#search(true);
  }

  close(): void {
    this.#run++;
    this.#bar.hidden = true;
    this.#matches = [];
    this.#current = -1;
    clearPaint();
    this.viewer.stage.focus();
  }

  /** Pages changed: search again without moving the reader. */
  refresh(): void {
    if (!this.#bar.hidden) void this.#search(false);
  }

  reset(): void {
    this.#cache.clear();
    this.#input.value = '';
    if (!this.#bar.hidden) this.close();
  }

  #index(sourceId: string, index: number): Promise<PageIndex> {
    const key = `${sourceId}:${index}`;
    let entry = this.#cache.get(key);
    if (!entry) {
      entry = (async () => {
        const page = this.editor.sources.get(sourceId)!.pages[index]!;
        const { items } = await page.getTextContent({ includeMarkedContent: false });
        const starts: number[] = [];
        const lengths: number[] = [];
        let text = '';
        for (const item of items as TextItem[]) {
          starts.push(text.length);
          lengths.push(item.str.length);
          text += item.str;
          if (item.hasEOL) text += ' ';
        }
        return { text: text.toLowerCase(), starts, lengths };
      })();
      this.#cache.set(key, entry);
    }
    return entry;
  }

  async #search(jump: boolean): Promise<void> {
    const run = ++this.#run;
    const query = this.#input.value.toLowerCase().replace(/\s+/g, ' ');
    if (!query.trim()) {
      this.#matches = [];
      this.#current = -1;
      this.#count.textContent = '';
      this.#paint();
      return;
    }
    const found: Match[] = [];
    for (const { id, source } of this.editor.pages) {
      if (!source) continue;
      const { text } = await this.#index(source.id, source.index);
      if (run !== this.#run) return;
      for (let at = text.indexOf(query); at >= 0; at = text.indexOf(query, at + query.length)) {
        found.push({ pageId: id, start: at, end: at + query.length });
      }
    }
    this.#matches = found;
    if (jump) {
      // Start from the page being read rather than the top of the document.
      const order = this.editor.pages.map((p) => p.id);
      const here = this.viewer.currentId ? order.indexOf(this.viewer.currentId) : 0;
      const next = found.findIndex((m) => order.indexOf(m.pageId) >= here);
      this.#current = found.length ? Math.max(0, next) : -1;
      this.#show();
    } else this.#current = Math.min(this.#current, found.length - 1);
    this.#status();
    this.#paint();
  }

  #status(): void {
    this.#count.textContent = this.#matches.length
      ? `${this.#current + 1} of ${this.#matches.length}`
      : 'No matches';
  }

  go(step: 1 | -1): void {
    const total = this.#matches.length;
    if (!total) return;
    this.#current = (this.#current + step + total) % total;
    this.#status();
    this.#show();
    this.#paint();
  }

  #show(): void {
    const match = this.#matches[this.#current];
    if (!match) return;
    const view = this.viewer.views.get(match.pageId);
    if (!view) return;
    if (view.textDiv) this.#reveal(view, match);
    else this.viewer.scrollToPage(match.pageId);
  }

  async #reveal(view: PageView, match: Match): Promise<void> {
    const range = await this.#range(view, match);
    if (!range) return;
    const r = range.getBoundingClientRect();
    this.viewer.reveal(view, { x: 0, y: r.top - view.el.getBoundingClientRect().top });
  }

  /** A page finished drawing, so its matches can be shown now. */
  textReady(view: PageView): void {
    if (this.#bar.hidden || !this.#matches.length) return;
    this.#paint();
    const match = this.#matches[this.#current];
    if (match?.pageId === view.entry.id) void this.#reveal(view, match);
  }

  async #range(view: PageView, { start, end }: Match): Promise<Range | null> {
    const { source } = view.entry;
    const layer = view.textLayer;
    if (!source || !layer) return null;
    const { starts, lengths } = await this.#index(source.id, source.index);
    const locate = (offset: number, isEnd: boolean): [Node, number] | null => {
      let item = starts.findLastIndex((s, i) => (isEnd ? s < offset : s <= offset) && lengths[i]! > 0);
      if (item < 0) return null;
      let within = offset - starts[item]!;
      if (!isEnd && within >= lengths[item]!) {
        item = lengths.findIndex((l, i) => i > item && l > 0);
        within = 0;
      }
      const node = layer.textDivs[item]?.firstChild;
      return node ? [node, Math.min(within, node.textContent!.length)] : null;
    };
    const from = locate(start, false);
    const to = locate(end, true);
    if (!from || !to) return null;
    const range = new Range();
    range.setStart(...from);
    range.setEnd(...to);
    return range;
  }

  #paint(): void {
    const run = this.#run;
    const current = this.#matches[this.#current];
    void Promise.all(
      this.#matches.map(async (match) => {
        const view = this.viewer.views.get(match.pageId);
        const range = view?.textDiv ? await this.#range(view, match) : null;
        return range && { range, active: match === current };
      }),
    ).then((list) => {
      if (run !== this.#run) return;
      const shown = list.filter((x) => x !== null);
      clearPaint();
      if (!canPaint) {
        const found = shown.find((x) => x.active)?.range;
        if (found) getSelection()?.setBaseAndExtent(found.startContainer, found.startOffset, found.endContainer, found.endOffset);
        return;
      }
      const all = new Highlight(...shown.filter((x) => !x.active).map((x) => x.range));
      const active = new Highlight(...shown.filter((x) => x.active).map((x) => x.range));
      active.priority = 1;
      CSS.highlights.set('find', all);
      CSS.highlights.set('find-current', active);
    });
  }
}
