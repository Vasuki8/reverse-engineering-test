/** The side panel: pages, the document's own contents list, and everything added to it. */
import type { Mark } from '../engine/model';
import { $, h } from './dom';
import type { Editor } from './editor';
import { isAutomatic } from './stamp';

export type SideTab = 'pages' | 'contents' | 'comments';

interface OutlineItem {
  title: string;
  dest: string | unknown[] | null;
  url: string | null;
  count?: number | undefined;
  items: OutlineItem[];
}

const NAMES: Record<Mark['type'], string> = {
  highlight: 'Highlight', underline: 'Underline', strike: 'Strikethrough', ink: 'Drawing', rect: 'Rectangle', ellipse: 'Ellipse',
  line: 'Line', arrow: 'Arrow', text: 'Text', note: 'Comment', image: 'Signature or picture', redact: 'Blacked-out area',
};

export class Sidebar {
  onDestination: (dest: unknown) => void = () => {};
  onMark: (pageId: string, markId: string) => void = () => {};

  readonly #tabs = [...document.querySelectorAll<HTMLButtonElement>('#side-tabs [data-tab]')];
  #tab: SideTab = 'pages';
  #listed: unknown = null;

  constructor(private readonly editor: Editor) {
    for (const button of this.#tabs) {
      const choose = (): void => this.show(button.dataset.tab as SideTab);
      button.addEventListener('click', choose);
      // Arrow keys move the focus, and the panel follows.
      button.addEventListener('focus', choose);
    }
  }

  get tab(): SideTab {
    return this.#tab;
  }

  show(tab: SideTab): void {
    this.#tab = tab;
    for (const button of this.#tabs) {
      const on = button.dataset.tab === tab;
      button.setAttribute('aria-selected', String(on));
      button.toggleAttribute('focusgroupstart', on);
      $(`${button.dataset.tab}-panel`).hidden = !on;
    }
    this.syncComments();
    this.#reachable();
  }

  /** A panel with nothing to focus in it must take the focus itself, or the keyboard can't scroll it. */
  #reachable(): void {
    for (const name of ['contents', 'comments']) {
      const panel = $(`${name}-panel`);
      if (panel.querySelector('button')) panel.removeAttribute('tabindex');
      else panel.tabIndex = 0;
    }
  }

  // ------------------------------------------------------------ contents

  async loadContents(): Promise<void> {
    const list = $('contents');
    list.replaceChildren();
    $('contents-empty').hidden = true;
    const source = this.editor.mainSource;
    const outline = ((await source?.pdf.getOutline().catch(() => null)) ?? []) as OutlineItem[];
    if (source !== this.editor.mainSource) return;
    list.replaceChildren(...outline.map((item) => this.#row(item)));
    $('contents-empty').hidden = outline.length > 0;
    this.#reachable();
  }

  #row(item: OutlineItem): HTMLLIElement {
    const title = item.title.trim() || 'Untitled';
    const link = h('button', { type: 'button', className: 'entry', textContent: title });
    if (item.dest) link.addEventListener('click', () => this.onDestination(item.dest));
    else link.disabled = true;
    const row = h('li', {}, link);
    if (!item.items.length) return row;
    const inner = h('ul', {}, ...item.items.map((child) => this.#row(child)));
    const toggle = h('button', { type: 'button', className: 'twist', attrs: { 'aria-label': `Sections in ${title}` } });
    const open = (on: boolean): void => {
      toggle.setAttribute('aria-expanded', String(on));
      inner.hidden = !on;
    };
    // A negative count means the author wanted this part folded away.
    open((item.count ?? 1) > 0);
    toggle.addEventListener('click', () => open(!!inner.hidden));
    row.prepend(toggle);
    row.append(inner);
    return row;
  }

  // ------------------------------------------------------------ comments

  /** Lists what has been added. Skips the work while the panel is out of sight. */
  syncComments(): void {
    const { pages } = this.editor;
    const groups = pages.map((page, i) => ({ page, number: i + 1, marks: page.marks.filter((m) => !isAutomatic(m)) })).filter((g) => g.marks.length);
    const total = groups.reduce((sum, g) => sum + g.marks.length, 0);
    $('comments-count').textContent = total ? String(total) : '';
    if (this.#tab !== 'comments' || this.#listed === pages) return;
    this.#listed = pages;
    $('comments-empty').hidden = total > 0;
    $('comments').replaceChildren(
      ...groups.map(({ page, number, marks }) =>
        h('section', { attrs: { 'aria-label': `Page ${number}` } },
          h('h3', { textContent: `Page ${number}` }),
          h('ul', {}, ...marks.map((mark) => {
            const words = 'text' in mark && mark.text ? mark.text.replace(/\s+/g, ' ').slice(0, 140) : '';
            const dot = h('i', { attrs: { 'aria-hidden': 'true' } });
            dot.style.background = mark.color;
            const button = h('button', { type: 'button', className: 'entry' }, dot, h('span', {}, h('b', { textContent: NAMES[mark.type] }), ...(words ? [h('span', { className: 'words', textContent: words })] : [])));
            button.addEventListener('click', () => this.onMark(page.id, mark.id));
            return h('li', {}, button);
          })),
        ),
      ),
    );
    this.#reachable();
  }

  clear(): void {
    this.#listed = null;
    $('contents').replaceChildren();
    $('comments').replaceChildren();
    this.show('pages');
  }
}
