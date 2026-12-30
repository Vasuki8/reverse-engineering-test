import { zipSync } from 'fflate';
import {
  ArrowUpRight, ChevronDown, ChevronUp, Circle, Copy, createElement, FilePlus2, FolderOpen, Highlighter, MessageSquare,
  Minus, MousePointer2, PanelLeft, Pencil, Plus, Redo2, RotateCw, Save, Search, ShieldCheck, Signature, Slash, Square,
  SquarePlus, Strikethrough, Trash2, Type, Underline, Undo2, X,
} from 'lucide';
import { addRotation, uid, type PageEntry, type TextMark } from '../engine/model';
import { askPassword, askSplit, confirmChoice, showShortcuts } from './dialogs';
import { $, announce, h, isEditable, toast } from './dom';
import { Editor, type Limits, type Source } from './editor';
import { embedded } from './embedded';
import { build, inspect } from './engine';
import { browser, explain, mayOverwrite, pickPdfs, readDropped, readHandle, saveAs, writeTo, type FileHandle, type LocalFile } from './files';
import { Find } from './find';
import { closePdf, openPdf, pdfjs } from './pdf';
import { printPdf } from './print';
import { supportRoving, upgradeTooltips } from './roving';
import { askSignature } from './signature';
import { needsRaster, rasterize } from './text-layout';
import { Thumbs } from './thumbs';
import { Tools, type StyleGroup, type Tool } from './tools';
import { Viewer } from './viewer';

const ICONS = {
  ArrowUpRight, ChevronDown, ChevronUp, Circle, Copy, FilePlus2, FolderOpen, Highlighter, MessageSquare, Minus,
  MousePointer2, PanelLeft, Pencil, Plus, Redo2, RotateCw, Save, Search, ShieldCheck, Signature, Slash, Square,
  SquarePlus, Strikethrough, Trash2, Type, Underline, Undo2, X,
};

const ALL_ALLOWED: Limits = { annotate: true, fill: true, assemble: true, print: true, copy: true };
const mac = /Mac/i.test(navigator.userAgent);

const editor = new Editor();

// ---------------------------------------------------------------- links inside documents

const goToDestination = async (dest: unknown): Promise<void> => {
  const source = editor.mainSource;
  if (!source) return;
  const target = typeof dest === 'string' ? await source.pdf.getDestination(dest) : dest;
  if (!Array.isArray(target)) return;
  const index = typeof target[0] === 'number' ? target[0] : await source.pdf.getPageIndex(target[0]).catch(() => -1);
  const entry = editor.pages.find((p) => p.source?.id === source.id && p.source.index === index);
  if (entry) viewer.scrollToPage(entry.id, true);
  else toast('That page is no longer in this document.');
};

const linkService = {
  externalLinkEnabled: true,
  eventBus: null,
  getDestinationHash: () => '#',
  getAnchorUrl: () => '#',
  goToDestination: (dest: unknown) => void goToDestination(dest),
  addLinkAttributes: (link: HTMLAnchorElement, url: string) => {
    if (!/^(https?|mailto):/i.test(url)) return;
    link.href = url;
    link.title = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer nofollow';
  },
  executeNamedAction: (action: string) => {
    const at = editor.pages.findIndex((p) => p.id === viewer.currentId);
    const to = { NextPage: at + 1, PrevPage: at - 1, FirstPage: 0, LastPage: editor.pages.length - 1 }[action];
    const entry = to === undefined ? undefined : editor.pages[to];
    if (entry) viewer.scrollToPage(entry.id, true);
  },
  executeSetOCGState: () => {},
};

const viewer = new Viewer(editor, $('stage'), $('column'), linkService);
const tools = new Tools(editor, viewer);
const thumbs = new Thumbs(editor, viewer, $<HTMLOListElement>('thumbs'));
const find = new Find(editor, viewer);

let file: { handle: FileHandle | null; modified: number } = { handle: null, modified: 0 };
let password: string | undefined;
let working = false;

const limits = (): Limits => editor.doc?.limits ?? ALL_ALLOWED;
tools.allowed = () => limits().annotate;
thumbs.allowed = () => limits().assemble;

// ---------------------------------------------------------------- progress and errors

const showBusy = (message: string | null): void => {
  $('busy').hidden = message === null;
  if (message !== null) $('busy-text').textContent = message;
};

/** Runs one long job at a time and reports what went wrong, if anything. */
const run = async (failure: string, job: () => Promise<void>): Promise<void> => {
  if (working) return;
  working = true;
  // Set from start to finish, unlike the message, which only shows for the slow part.
  document.body.dataset.working = '';
  try {
    await job();
  } catch (error) {
    console.error(error);
    toast(`${failure} ${explain(error)}`, 'error');
  } finally {
    working = false;
    delete document.body.dataset.working;
    showBusy(null);
  }
};

const notice = (message: string): void => {
  const close = h('button', { type: 'button', textContent: 'Got it' });
  const row = h('div', { className: 'notice' }, h('span', {}, message), close);
  close.addEventListener('click', () => row.remove());
  $('notices').append(row);
};

// ---------------------------------------------------------------- opening

interface Loaded {
  source: Source;
  entries: PageEntry[];
  limits: Limits;
  encrypted: boolean;
  signed: boolean;
  notices: string[];
}

const load = async (local: LocalFile): Promise<Loaded | null> => {
  let secret: string | undefined;
  let pdf;
  for (let attempt = 0; !pdf; attempt++) {
    try {
      pdf = await openPdf(local.bytes, secret);
    } catch (error) {
      if (!(error instanceof pdfjs.PasswordException)) {
        throw error instanceof pdfjs.InvalidPDFException ? new Error('The file is damaged and can’t be read.') : error;
      }
      showBusy(null);
      const answer = await askPassword(local.name, attempt > 0);
      if (answer === null) return null;
      secret = answer;
      showBusy(`Opening ${local.name}…`);
    }
  }

  const { info } = (await pdf.getMetadata()) as unknown as { info: Record<string, unknown> };
  const encrypted = !!info.EncryptFilterName;
  const flags = await pdf.getPermissions();
  const has = (flag: number): boolean => !flags || [...(flags as Iterable<number>)].includes(flag);
  const { PermissionFlag: P } = pdfjs;
  const modify = has(P.MODIFY_CONTENTS);
  let allowed: Limits = {
    annotate: has(P.MODIFY_ANNOTATIONS),
    fill: has(P.FILL_INTERACTIVE_FORMS) || has(P.MODIFY_ANNOTATIONS),
    assemble: modify,
    print: has(P.PRINT) || has(P.PRINT_HIGH_QUALITY),
    copy: has(P.COPY),
  };
  const notices: string[] = [];
  if (encrypted && !(allowed.annotate && allowed.fill && allowed.assemble)) {
    notices.push('The author has limited what can be changed in this PDF, so some tools are off.');
  }

  let marks: Record<number, PageEntry['marks']> = {};
  let bytes = local.bytes;
  let signed = !!info.IsSignaturesPresent;
  try {
    const result = await inspect(local.bytes, secret);
    if (result.pageCount !== pdf.numPages) throw new Error('The page counts disagree');
    signed ||= result.signed;
    if (Object.keys(result.marks).length) {
      // Show the file without this app's own marks, which are now editable.
      ({ bytes, marks } = result);
      await closePdf(pdf);
      pdf = await openPdf(bytes);
    }
  } catch (error) {
    console.warn('Opened for viewing only:', error);
    allowed = { ...allowed, annotate: false, fill: false, assemble: false };
    notices.push('This PDF is built in an unusual way. You can read and print it, but not change it here.');
  }
  if (signed) notices.push('This PDF is digitally signed. Saving changes will make that signature invalid.');
  if (info.IsXFAPresent) notices.push('This form uses an old format (XFA). Some fields may be missing or not save.');
  else if (await pdf.hasJSActions()) notices.push('This PDF contains scripts, which don’t run here. Automatic totals and checks in forms won’t update.');

  const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)));
  const source: Source = {
    id: uid(),
    name: local.name,
    bytes,
    pdf,
    pages,
    // Lifting marks also removes the encryption from the working copy.
    ...(bytes === local.bytes && secret !== undefined ? { password: secret } : {}),
  };
  const entries = pages.map((_, index): PageEntry => ({
    id: uid(),
    source: { id: source.id, index },
    rotation: 0,
    marks: marks[index] ?? [],
  }));
  lastSecret = secret;
  return { source, entries, limits: allowed, encrypted, signed, notices };
};
let lastSecret: string | undefined;

const openFile = (local: LocalFile): Promise<void> =>
  run(`Couldn’t open “${local.name}”.`, async () => {
    if (editor.dirty && !(await confirmChoice('Discard your changes?', `“${editor.doc?.name}” has changes you haven’t saved.`, 'Discard changes'))) return;
    showBusy(`Opening ${local.name}…`);
    const loaded = await load(local);
    if (!loaded) return;
    const old = [...editor.sources.values()];
    tools.setTool('select');
    find.reset();
    viewer.clear();
    thumbs.clear();
    $('notices').replaceChildren();
    editor.reset();
    password = lastSecret;
    file = { handle: local.handle, modified: local.modified };
    document.body.dataset.open = 'true';
    $('dock').hidden = false;
    $('stage').scrollTop = 0;
    editor.open(
      { name: local.name, original: local.bytes, limits: loaded.limits, encrypted: loaded.encrypted, signed: loaded.signed },
      loaded.source,
      loaded.entries,
    );
    viewer.zoomToFit();
    loaded.notices.forEach(notice);
    for (const source of old) await closePdf(source.pdf);
    $('stage').focus();
  });

const openPicker = async (): Promise<void> => {
  try {
    const [local] = await pickPdfs(false);
    if (local) await openFile(local);
  } catch (error) {
    toast(explain(error), 'error');
  }
};

// ---------------------------------------------------------------- saving

/** Produces the finished file for some pages, checked by reading it back. */
const produce = async (pages: PageEntry[]): Promise<Uint8Array> => {
  const doc = editor.doc!;
  const sources = [...editor.sources.values()];
  const main = sources[0]!;
  const filled = (source: Source): boolean => source.pdf.annotationStorage.size > 0;

  let bytes: Uint8Array;
  if (editor.isUntouched(pages) && !filled(main)) {
    return doc.original;
  } else if (editor.isUntouched(pages) && editor.hasNoMarks(pages)) {
    // Only form fields changed: append them and leave the rest of the file as it was.
    bytes = await main.pdf.saveDocument();
  } else {
    const wanted = new Set(pages.flatMap((p) => (p.source ? [p.source.id] : [])));
    const rasters: Record<string, string> = {};
    for (const mark of pages.flatMap((p) => p.marks)) {
      if (mark.type === 'text' && needsRaster(mark)) rasters[mark.id] = rasterize(mark as TextMark);
    }
    bytes = await build({
      sources: await Promise.all(
        sources
          .filter((s) => s === main || wanted.has(s.id))
          .map(async (s) => ({
            id: s.id,
            bytes: filled(s) ? await s.pdf.saveDocument() : s.bytes,
            ...(s.password === undefined ? {} : { password: s.password }),
          })),
      ),
      pages,
      rasters,
      ...(doc.encrypted ? { protect: { password: password ?? '', permissions: doc.limits } } : {}),
    });
  }
  // Never replace a good file with one that can't be read back.
  const check = await openPdf(bytes, password);
  const { numPages } = check;
  await closePdf(check);
  if (numPages !== pages.length) throw new Error('The new file failed its check, so nothing was saved.');
  return bytes;
};

const askForClick = async (): Promise<boolean> => {
  showBusy(null);
  return confirmChoice('Your PDF is ready', 'Choose where to save it.', 'Save…');
};

const save = (asNew: boolean): Promise<void> =>
  run('Couldn’t save.', async () => {
    if (!editor.doc) return;
    tools.finishEditing();
    commitFormField();
    const { handle } = file;
    let target = asNew ? null : handle;
    if (target) {
      if (!(await mayOverwrite(target))) target = null;
      else if ((await target.getFile()).lastModified !== file.modified) {
        const replace = await confirmChoice(
          'This file was changed by another app',
          'Saving now replaces that version with yours. To keep both, cancel and use Save As.',
          'Replace it',
        );
        if (!replace) return;
      }
    }
    showBusy('Saving…');
    const pages = editor.pages;
    const restore = editor.beginSaving();
    let done = false;
    try {
      const bytes = await produce(pages);
      if (target) {
        file.modified = await writeTo(target, bytes);
        done = true;
      } else {
        const saved = await saveAs(editor.doc.name, bytes, 'pdf', askForClick);
        if (saved) {
          editor.doc.name = saved.name;
          file = { handle: saved.handle, modified: saved.modified };
          done = true;
        }
      }
    } finally {
      if (!done) restore();
    }
    if (done) {
      editor.markSaved(pages);
      toast(file.handle ? `Saved ${editor.doc.name}` : `Downloaded ${editor.doc.name}`);
    }
  });

const stem = (): string => (editor.doc?.name ?? 'document').replace(/\.pdf$/i, '');

const extract = (): Promise<void> =>
  run('Couldn’t save those pages.', async () => {
    const ids = new Set(thumbs.targets());
    const pages = editor.pages.filter((p) => ids.has(p.id));
    if (!pages.length) return;
    commitFormField();
    showBusy('Preparing pages…');
    const numbers = editor.pages.flatMap((p, i) => (ids.has(p.id) ? [i + 1] : []));
    const label = numbers.length === 1 ? `page ${numbers[0]}` : numbers.length <= 4 ? `pages ${numbers.join(', ')}` : `${numbers.length} pages`;
    const saved = await saveAs(`${stem()} - ${label}.pdf`, await produce(pages), 'pdf', askForClick);
    if (saved) toast(`Saved ${saved.name}`);
  });

const split = async (): Promise<void> => {
  if (!editor.doc || editor.pages.length < 2) {
    toast('This document has only one page.');
    return;
  }
  const groups = await askSplit(editor.pages.length);
  if (!groups) return;
  await run('Couldn’t split the document.', async () => {
    commitFormField();
    const files: Record<string, Uint8Array> = {};
    const digits = String(groups.length).length;
    for (const [i, group] of groups.entries()) {
      showBusy(`Preparing file ${i + 1} of ${groups.length}…`);
      const pages = group.map((index) => editor.pages[index]!);
      const range = group.length === 1 ? `page ${group[0]! + 1}` : `pages ${group[0]! + 1}-${group.at(-1)! + 1}`;
      files[`${stem()} - ${String(i + 1).padStart(digits, '0')} (${range}).pdf`] = await produce(pages);
    }
    // PDFs are already compressed, so just pack them.
    const saved = await saveAs(`${stem()} - split.zip`, zipSync(files, { level: 0 }), 'zip', askForClick);
    if (saved) toast(`Saved ${groups.length} PDFs in ${saved.name}`);
  });
};

const print = (): Promise<void> =>
  run('Couldn’t print.', async () => {
    if (!editor.doc) return;
    if (!limits().print) {
      toast('The author doesn’t allow this PDF to be printed.');
      return;
    }
    tools.finishEditing();
    commitFormField();
    showBusy('Preparing to print…');
    await printPdf(await produce(editor.pages), password, (done, total) => showBusy(`Preparing page ${done} of ${total}…`));
  });

/** Form fields store their value on leaving, so leave the one being typed in. */
const commitFormField = (): void => {
  const { activeElement } = document;
  if (activeElement instanceof HTMLElement && activeElement.closest('.annotationLayer')) activeElement.blur();
};

// ---------------------------------------------------------------- page actions

const insertAfterSelection = (added: PageEntry[]): void => {
  const targets = thumbs.targets();
  const at = editor.pages.findIndex((p) => p.id === targets.at(-1)) + 1;
  editor.commit([...editor.pages.slice(0, at), ...added, ...editor.pages.slice(at)]);
  thumbs.setSelection(added.map((p) => p.id), added[0]!.id);
  viewer.scrollToPage(added[0]!.id);
};

const insertFiles = (files: LocalFile[]): Promise<void> =>
  run('Couldn’t add those pages.', async () => {
    const added: PageEntry[] = [];
    for (const local of files) {
      showBusy(`Adding ${local.name}…`);
      const loaded = await load(local);
      if (!loaded) continue;
      if (!loaded.limits.assemble) {
        await closePdf(loaded.source.pdf);
        toast(`“${local.name}” doesn’t allow its pages to be used in another PDF.`, 'error');
        continue;
      }
      editor.addSource(loaded.source);
      added.push(...loaded.entries);
    }
    if (!added.length) return;
    insertAfterSelection(added);
    announce(`${added.length} pages added`);
  });

const insertBlank = (): void => {
  const neighbour = viewer.views.get(thumbs.targets().at(-1) ?? '');
  const scale = neighbour?.view.scale ?? 1;
  const size = neighbour ? { w: neighbour.view.width / scale, h: neighbour.view.height / scale } : { w: 612, h: 792 };
  insertAfterSelection([{ id: uid(), source: null, size, rotation: 0, marks: [] }]);
};

const duplicate = (): void => {
  const ids = new Set(thumbs.targets());
  const copies = editor.pages
    .filter((p) => ids.has(p.id))
    .map((p) => ({ ...p, id: uid(), marks: p.marks.map((m) => ({ ...m, id: uid() })) }));
  if (copies.length) insertAfterSelection(copies);
};

const rotate = (by: 90 | -90): void => {
  editor.updatePages(thumbs.targets(), (p) => ({ ...p, rotation: addRotation(p.rotation, by) }));
};

const deletePages = (): void => {
  const ids = new Set(thumbs.targets());
  if (!ids.size) return;
  if (ids.size >= editor.pages.length) {
    toast('A PDF needs at least one page.');
    return;
  }
  const at = editor.pages.findIndex((p) => ids.has(p.id));
  const next = editor.pages.filter((p) => !ids.has(p.id));
  editor.commit(next);
  const neighbour = next[Math.min(at, next.length - 1)]!.id;
  thumbs.setSelection([neighbour], neighbour);
  toast(`${ids.size === 1 ? 'Page' : `${ids.size} pages`} deleted. Undo brings ${ids.size === 1 ? 'it' : 'them'} back.`);
};
thumbs.onMenuDelete = () => limits().assemble && deletePages();

// ---------------------------------------------------------------- commands

const chooseTool = async (tool: Tool): Promise<void> => {
  if (!editor.doc) return;
  if (tool !== 'select' && !limits().annotate) {
    toast('The author doesn’t allow this PDF to be marked up.');
    return;
  }
  if (tool === 'sign') {
    const signature = await askSignature();
    if (!signature) return;
    tools.signature = signature;
    toast('Click where your signature should go.');
  }
  tools.setTool(tool);
};

const commands: Record<string, () => unknown> = {
  open: openPicker,
  save: () => save(false),
  'save-as': () => save(true),
  print,
  extract,
  split,
  shortcuts: showShortcuts,
  licenses: () => {
    $('licenses-text').textContent = new TextDecoder().decode(embedded('LICENSES.txt'));
    $<HTMLDialogElement>('licenses-dialog').showModal();
  },
  undo: () => {
    tools.finishEditing();
    editor.undo();
  },
  redo: () => {
    tools.finishEditing();
    editor.redo();
  },
  find: () => find.open(),
  'zoom-in': () => viewer.step(1),
  'zoom-out': () => viewer.step(-1),
  'zoom-actual': () => {
    viewer.fit = false;
    viewer.applyZoom(1);
  },
  'zoom-fit': () => viewer.zoomToFit(),
  'toggle-pages': () => {
    const hidden = document.body.dataset.pages !== 'hidden';
    document.body.dataset.pages = hidden ? 'hidden' : 'shown';
    $('toggle-pages').setAttribute('aria-pressed', String(!hidden));
  },
  'insert-pdf': async () => insertFiles(await pickPdfs(true).catch((error) => (toast(explain(error), 'error'), []))),
  'insert-blank': insertBlank,
  duplicate,
  'rotate-right': () => rotate(90),
  'delete-pages': deletePages,
};

const NEEDS_ARRANGE = new Set(['insert-pdf', 'insert-blank', 'duplicate', 'rotate-right', 'delete-pages', 'extract', 'split']);
const ALWAYS = new Set(['open', 'shortcuts', 'licenses']);

const command = (name: string): void => {
  if (!editor.doc && !ALWAYS.has(name)) return;
  if (NEEDS_ARRANGE.has(name) && !limits().assemble) {
    toast('The author doesn’t allow this PDF’s pages to be changed.');
    return;
  }
  if (working && !['zoom-in', 'zoom-out', 'zoom-fit', 'zoom-actual', 'find', 'toggle-pages'].includes(name)) return;
  void commands[name]?.();
};

const SHORTCUTS: Record<string, string> = {
  o: 'open', s: 'save', 'shift+s': 'save-as', p: 'print', f: 'find', b: 'toggle-pages',
  '=': 'zoom-in', '+': 'zoom-in', 'shift++': 'zoom-in', '-': 'zoom-out', '0': 'zoom-actual', '9': 'zoom-fit',
};
const TOOL_KEYS: Record<string, Tool> = {
  v: 'select', h: 'highlight', u: 'underline', k: 'strike', d: 'draw', t: 'text', n: 'note',
  r: 'rect', o: 'ellipse', l: 'line', a: 'arrow', s: 'sign',
};

document.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog:modal')) return;
  const key = event.key.toLowerCase();
  const typing = isEditable(event.target);
  if (mac ? event.metaKey : event.ctrlKey) {
    if (event.altKey) return;
    const name = SHORTCUTS[(event.shiftKey ? 'shift+' : '') + key];
    if (name) {
      event.preventDefault();
      command(name);
    } else if (!typing && key === 'z') {
      event.preventDefault();
      command(event.shiftKey ? 'redo' : 'undo');
    } else if (!typing && key === 'y') {
      event.preventDefault();
      command('redo');
    } else if (!typing && key === 'a' && thumbs.list.contains(document.activeElement)) {
      event.preventDefault();
      thumbs.selectAll();
    }
    return;
  }
  if (typing || event.altKey || event.metaKey || event.ctrlKey || !editor.doc) return;
  if (key === 'escape') {
    tools.escape();
    return;
  }
  // The page list has handled its own keys by now, and may have removed the
  // focused page, so go by where the key press started.
  const elsewhere = event.composedPath().some(
    (el) => el instanceof Element && el.matches('header, #dock, #find-bar, #pages-panel, [popover], .annotationLayer'),
  );
  if (!elsewhere) {
    if ((key === 'delete' || key === 'backspace') && tools.deleteSelected()) event.preventDefault();
    else if (key === 'enter' && tools.tool === 'sign') placeAtCentre();
    else if (key === 'enter' && tools.editSelected()) event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    const move = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[key];
    if (move && tools.nudge(move[0]!, move[1]!)) event.preventDefault();
  }
  if (event.shiftKey || event.repeat) return;
  const tool = TOOL_KEYS[key];
  if (tool) {
    event.preventDefault();
    void chooseTool(tool);
  }
});

/** Keyboard route for placing a signature: the middle of the page being read. */
const placeAtCentre = (): void => {
  const view = viewer.currentId && viewer.views.get(viewer.currentId);
  if (!view) return;
  const [x1, y1, x2, y2] = view.box as [number, number, number, number];
  tools.placeSignature(view, { x: (x1 + x2) / 2, y: (y1 + y2) / 2 });
};

// ---------------------------------------------------------------- toolbar and appearance

const COLORS: Record<StyleGroup, [string, string][]> = {
  highlight: [['#ffd54a', 'Yellow'], ['#9be38f', 'Green'], ['#93ccff', 'Blue'], ['#ffaccb', 'Pink'], ['#ffbe7a', 'Orange']],
  line: [['#c8322b', 'Red'], ['#1f4fc4', 'Blue'], ['#14805f', 'Green'], ['#1c1f24', 'Black']],
  ink: [['#1c1f24', 'Black'], ['#1f4fc4', 'Blue'], ['#c8322b', 'Red'], ['#14805f', 'Green'], ['#d9730d', 'Orange'], ['#7a3fc0', 'Purple']],
  text: [['#1c1f24', 'Black'], ['#1f4fc4', 'Blue'], ['#c8322b', 'Red'], ['#14805f', 'Green'], ['#d9730d', 'Orange'], ['#7a3fc0', 'Purple']],
  note: [['#ffd54a', 'Yellow'], ['#9be38f', 'Green'], ['#93ccff', 'Blue'], ['#ffaccb', 'Pink']],
};
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 30, 36, 48, 64];
$('size').replaceChildren(...SIZES.map((s) => h('option', { value: String(s), textContent: String(s) })));

const refreshTools = (): void => {
  for (const button of document.querySelectorAll<HTMLButtonElement>('#tools [data-tool]')) {
    button.setAttribute('aria-pressed', String(button.dataset.tool === tools.tool));
  }
  const mark = tools.selectedMark;
  const { style } = tools;
  $('style-bar').hidden = !limits().annotate || (!style && !mark);
  $('delete-mark').hidden = !mark;
  $('edit-mark').hidden = mark?.type !== 'text' && mark?.type !== 'note';
  $('swatches').hidden = !style;
  $('width-field').hidden = style?.group !== 'ink';
  $('size-field').hidden = style?.group !== 'text';
  if (!style) return;
  $('swatches').replaceChildren(
    ...COLORS[style.group].map(([color, name]) => {
      const input = h('input', { type: 'radio', name: 'color', value: color, title: name, checked: color === style.value.color, attrs: { 'aria-label': name } });
      input.style.setProperty('--swatch', `linear-gradient(${color}, ${color})`);
      return input;
    }),
  );
  $<HTMLInputElement>('width').value = String(style.value.width);
  $<HTMLSelectElement>('size').value = String(style.value.size);
};
tools.onChange = refreshTools;

$('swatches').addEventListener('change', (e) => {
  const { value } = e.target as HTMLInputElement;
  tools.setStyle({ color: value });
  $('swatches').querySelector<HTMLInputElement>(`[value="${value}"]`)?.focus();
});
$('width').addEventListener('change', (e) => tools.setStyle({ width: Number((e.target as HTMLInputElement).value) }));
$('size').addEventListener('change', (e) => tools.setStyle({ size: Number((e.target as HTMLSelectElement).value) }));
// Keep the text selection when a markup tool is pressed.
$('tools').addEventListener('mousedown', (e) => e.preventDefault());
$('delete-mark').addEventListener('click', () => {
  tools.deleteSelected();
  $('stage').focus();
});
$('edit-mark').addEventListener('click', () => tools.editSelected());
$('toggle-pages').addEventListener('click', () => command('toggle-pages'));

document.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>('button[data-command], button[data-tool]');
  if (!button) return;
  button.closest<HTMLElement>('[popover="auto"]')?.hidePopover();
  if (button.dataset.tool) void chooseTool(button.dataset.tool as Tool);
  else command(button.dataset.command!);
});
$('file-menu').addEventListener('toggle', (event) => {
  const open = (event as ToggleEvent).newState === 'open';
  $('file-menu-button').setAttribute('aria-expanded', String(open));
  if (open) $('file-menu').querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
});

// ---------------------------------------------------------------- keeping the screen in step

const pageNumber = $<HTMLInputElement>('page-number');
const refreshPageNumber = (): void => {
  const at = editor.pages.findIndex((p) => p.id === viewer.currentId);
  if (document.activeElement !== pageNumber) pageNumber.value = at < 0 ? '' : String(at + 1);
  $('page-total').textContent = `of ${editor.pages.length}`;
};
pageNumber.addEventListener('focus', () => pageNumber.select());
pageNumber.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') pageNumber.blur();
  if (e.key !== 'Enter') return;
  const entry = editor.pages[Math.min(editor.pages.length, Math.max(1, Math.round(Number(pageNumber.value)))) - 1];
  pageNumber.blur();
  if (entry) viewer.scrollToPage(entry.id);
  refreshPageNumber();
});

viewer.onCurrent = () => {
  thumbs.markCurrent();
  refreshPageNumber();
};
viewer.onLayout = () => {
  $('zoom-level').textContent = `${Math.round(viewer.zoom * 100)}%`;
  tools.finishEditing();
  tools.refresh();
};
viewer.onTextReady = (view) => find.textReady(view);

thumbs.onSelection = () => {
  const count = thumbs.selected.size;
  $('selection-note').hidden = count < 2;
  $('selection-note').textContent = `${count} pages selected`;
};

let lastPages: PageEntry[] = [];
const refresh = (): void => {
  const { doc } = editor;
  viewer.sync();
  thumbs.sync();
  thumbs.markCurrent();
  thumbs.onSelection();
  tools.refresh();
  refreshTools();
  refreshPageNumber();
  const order = (pages: PageEntry[]): string => pages.map((p) => p.id).join();
  if (order(lastPages) !== order(editor.pages)) find.refresh();
  lastPages = editor.pages;
  $<HTMLButtonElement>('undo').disabled = !editor.canUndo;
  $<HTMLButtonElement>('redo').disabled = !editor.canRedo;
  $('doc-name').textContent = doc?.name ?? 'Pagewright';
  $('doc-state').textContent = editor.dirty ? '– Edited' : '';
  document.title = doc ? `${editor.dirty ? '• ' : ''}${doc.name} – Pagewright` : 'Pagewright';
  for (const el of document.querySelectorAll<HTMLButtonElement>('[data-needs-doc]')) el.disabled = !doc;
  for (const el of document.querySelectorAll<HTMLButtonElement>('[data-needs-arrange]')) el.disabled = !doc || !limits().assemble;
};
editor.onChange(refresh);

$('column').addEventListener('copy', (event) => {
  if (limits().copy || isEditable(event.target)) return;
  event.preventDefault();
  toast('The author doesn’t allow text to be copied from this PDF.');
});

// A filled field should show in the page list too.
$('column').addEventListener('change', (event) => {
  const target = event.target as Element;
  const id = target.closest<HTMLElement>('.annotationLayer') && target.closest<HTMLElement>('.page')?.dataset.page;
  if (id) thumbs.refresh(id);
});

// ---------------------------------------------------------------- dropping files

const carriesFiles = (event: DragEvent): boolean => !!event.dataTransfer?.types.includes('Files');
const overPageList = (event: DragEvent): boolean => !!editor.doc && limits().assemble && !!(event.target as Element).closest?.('#pages-panel');
let hideDrop = 0;
document.addEventListener('dragover', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  document.body.dataset.dropping = overPageList(event) ? 'insert' : 'open';
  clearTimeout(hideDrop);
  hideDrop = window.setTimeout(() => delete document.body.dataset.dropping, 200);
});
document.addEventListener('drop', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  delete document.body.dataset.dropping;
  if (document.querySelector('dialog:modal')) return;
  const insert = overPageList(event);
  void readDropped(event.dataTransfer!).then(
    (files) => {
      if (!files.length) return;
      if (insert) void insertFiles(files);
      else {
        void openFile(files[0]!);
        if (files.length > 1) toast('Opened the first file. To combine PDFs, drop them on the page list.');
      }
    },
    (error) => toast(explain(error), 'error'),
  );
});

// ---------------------------------------------------------------- start

window.addEventListener('beforeunload', (event) => {
  if (editor.dirty) event.preventDefault();
});
browser.launchQueue?.setConsumer(({ files }) => {
  if (files?.[0]) void readHandle(files[0]).then(openFile, (error) => toast(explain(error), 'error'));
});

for (const el of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  const icon = createElement(ICONS[el.dataset.icon as keyof typeof ICONS]);
  icon.setAttribute('aria-hidden', 'true');
  el.prepend(icon);
}
if (mac) {
  for (const el of document.querySelectorAll<HTMLElement>('[title*="Ctrl"]')) el.title = el.title.replace('Ctrl+', '⌘').replace('Shift+', '⇧');
  for (const el of document.querySelectorAll('kbd')) el.textContent = el.textContent!.replace('Ctrl+', '⌘').replace('Shift+', '⇧').replace('Alt+', '⌥');
}
document.fonts.add(new FontFace('Caveat', embedded('caveat.woff2').buffer as ArrayBuffer, { weight: '400' }));
supportRoving();
upgradeTooltips();
refresh();
