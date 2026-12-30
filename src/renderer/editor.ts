import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { Mark, PageEntry, Permissions } from '../engine/model';

export interface Source {
  id: string;
  name: string;
  /** What the engine edits */
  bytes: Uint8Array;
  password?: string;
  pdf: PDFDocumentProxy;
  pages: PDFPageProxy[];
}

export interface Limits extends Permissions {
  print: boolean;
  copy: boolean;
}

export interface MainDocument {
  name: string;
  /** Exactly what was on disk, for saving without changes */
  original: Uint8Array;
  limits: Limits;
  encrypted: boolean;
  signed: boolean;
}

/** The open document: its pages, undo history and unsaved state. */
export class Editor {
  doc: MainDocument | null = null;
  sources = new Map<string, Source>();
  pages: PageEntry[] = [];

  #initial: PageEntry[] = [];
  #saved: PageEntry[] = [];
  #undo: PageEntry[][] = [];
  #redo: PageEntry[][] = [];
  /** Changes that aren't in the page list: form fields and the password */
  #otherChanges = false;
  #listeners = new Set<() => void>();

  onChange(listener: () => void): void {
    this.#listeners.add(listener);
  }

  #emit(): void {
    for (const listener of this.#listeners) listener();
  }

  /** `extra` holds pages from other files, which make this a new, unsaved document. */
  open(doc: MainDocument, source: Source, pages: PageEntry[], extra: { source: Source; pages: PageEntry[] }[] = [], unsaved = false): void {
    this.doc = doc;
    this.pages = this.#initial = this.#saved = pages;
    this.addSource(source);
    for (const more of extra) this.addSource(more.source);
    if (extra.length) this.pages = [...pages, ...extra.flatMap((e) => e.pages)];
    if (unsaved) this.#saved = [];
    this.#emit();
  }

  /** Notes a change that undo doesn't cover. */
  touch(): void {
    this.#otherChanges = true;
    this.#emit();
  }

  /** Forgets everything, ready for another document. */
  reset(): void {
    for (const source of this.sources.values()) source.pdf.annotationStorage.onSetModified = null;
    this.doc = null;
    this.sources.clear();
    this.pages = this.#initial = this.#saved = [];
    this.#undo = [];
    this.#redo = [];
    this.#otherChanges = false;
  }

  addSource(source: Source): void {
    this.sources.set(source.id, source);
    (source.pdf.annotationStorage as { onSetModified: (() => void) | null }).onSetModified = () => {
      if (this.#otherChanges) return;
      this.#otherChanges = true;
      this.#emit();
    };
  }

  get mainSource(): Source | undefined {
    return this.sources.values().next().value;
  }

  get dirty(): boolean {
    return !!this.doc && (this.#otherChanges || this.pages !== this.#saved);
  }

  get canUndo(): boolean {
    return this.#undo.length > 0;
  }

  get canRedo(): boolean {
    return this.#redo.length > 0;
  }

  /** Applies a change to the page list as one undo step. */
  commit(next: PageEntry[]): void {
    if (next === this.pages) return;
    this.#undo.push(this.pages);
    if (this.#undo.length > 300) this.#undo.shift();
    this.#redo = [];
    this.pages = next;
    this.#emit();
  }

  undo(): void {
    const previous = this.#undo.pop();
    if (!previous) return;
    this.#redo.push(this.pages);
    this.pages = previous;
    this.#emit();
  }

  redo(): void {
    const next = this.#redo.pop();
    if (!next) return;
    this.#undo.push(this.pages);
    this.pages = next;
    this.#emit();
  }

  page(id: string): PageEntry | undefined {
    return this.pages.find((p) => p.id === id);
  }

  updatePages(ids: Iterable<string>, change: (page: PageEntry) => PageEntry): void {
    const set = new Set(ids);
    this.commit(this.pages.map((p) => (set.has(p.id) ? change(p) : p)));
  }

  addMark(pageId: string, mark: Mark): void {
    this.updatePages([pageId], (p) => ({ ...p, marks: [...p.marks, mark] }));
  }

  replaceMark(pageId: string, mark: Mark): void {
    this.updatePages([pageId], (p) => ({ ...p, marks: p.marks.map((m) => (m.id === mark.id ? mark : m)) }));
  }

  removeMark(pageId: string, markId: string): void {
    this.updatePages([pageId], (p) => ({ ...p, marks: p.marks.filter((m) => m.id !== markId) }));
  }

  /** Marks the state that was just written to disk. Later edits stay unsaved. */
  markSaved(pages: PageEntry[]): void {
    this.#saved = pages;
    this.#emit();
  }

  /** Before writing: edits to form fields made from here on count as new. */
  beginSaving(): () => void {
    const was = this.#otherChanges;
    this.#otherChanges = false;
    return () => {
      this.#otherChanges = this.#otherChanges || was;
      this.#emit();
    };
  }

  /** True when `pages` is the file exactly as it was opened. */
  isUntouched(pages: PageEntry[]): boolean {
    return pages.length === this.#initial.length && pages.every((p, i) => p === this.#initial[i]);
  }

  /** True when only form fields could differ from the file as opened. */
  hasNoMarks(pages: PageEntry[]): boolean {
    return pages.every((p) => p.marks.length === 0);
  }
}
