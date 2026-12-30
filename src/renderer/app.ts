import { zipSync } from 'fflate';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronUp, Circle, CirclePlus, CircleQuestionMark, Combine, Copy,
  createElement, EyeOff, FileImage, FilePlus2, FolderOpen, Hash, Highlighter, Image, Images, Lock, MessageSquare, Minus,
  MousePointer2, PanelLeft, Pencil, Plus, Redo2, RotateCw, Save, Scissors, Search, Shapes, ShieldCheck, Signature, Slash,
  Square, SquarePlus, Strikethrough, Trash2, Type, Underline, Undo2, X,
} from 'lucide';
import { markBounds } from '../engine/geometry';
import { addRotation, uid, type PageEntry, type TextMark } from '../engine/model';
import { askNewPassword, askNumbers, askPassword, askPictures, askSplit, askWatermark, confirmChoice, showShortcuts } from './dialogs';
import { $, announce, h, isEditable, toast } from './dom';
import { Editor, type Limits, type Source } from './editor';
import { embedded } from './embedded';
import { build, inspect, picturesToPdf } from './engine';
import {
  browser, explain, mayOverwrite, pickFiles, readDropped, readHandle, saveAs, writeTo, type FileHandle, type LocalFile, type Wanted,
} from './files';
import { Find } from './find';
import { closePdf, openPdf, pdfjs } from './pdf';
import { canvasBlob, drawPage, readPicture } from './pictures';
import { printPdf } from './print';
import { applyRedactions, checkRedactions, hasRedactions } from './redact';
import { supportMenus, supportRoving, upgradeTooltips } from './roving';
import { Sidebar } from './sidebar';
import { askSignature } from './signature';
import { addNumbers, addWatermark, hasNumbers, hasWatermark, removeNumbers, removeWatermark, type PageShape } from './stamp';
import { needsRaster, rasterize } from './text-layout';
import { Thumbs } from './thumbs';
import { Tools, type StyleGroup, type Tool } from './tools';
import { toScreen } from './view-geometry';
import { Viewer } from './viewer';

const ICONS = {
  ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronUp, Circle, CirclePlus, CircleQuestionMark, Combine, Copy,
  EyeOff, FileImage, FilePlus2, FolderOpen, Hash, Highlighter, Image, Images, Lock, MessageSquare, Minus, MousePointer2,
  PanelLeft, Pencil, Plus, Redo2, RotateCw, Save, Scissors, Search, Shapes, ShieldCheck, Signature, Slash, Square, SquarePlus,
  Strikethrough, Trash2, Type, Underline, Undo2, X,
};

const ALL_ALLOWED: Limits = { annotate: true, fill: true, assemble: true, print: true, copy: true };
const mac = /Mac/i.test(navigator.userAgent);

const editor = new Editor();

// ---------------------------------------------------------------- moving around

type Place = NonNullable<Viewer['place']>;
const trail: { back: Place[]; ahead: Place[] } = { back: [], ahead: [] };

const refreshTrail = (): void => {
  $<HTMLButtonElement>('go-back').disabled = !trail.back.length;
  $<HTMLButtonElement>('go-forward').disabled = !trail.ahead.length;
};

/** Goes to a page and remembers where the reader was, for the Back button. */
const jump = (id: string, down = 0): void => {
  const from = viewer.place;
  if (from) {
    trail.back = [...trail.back.slice(-49), from];
    trail.ahead = [];
  }
  viewer.scrollToPage(id, true, down);
  refreshTrail();
};

const retrace = (from: 'back' | 'ahead', to: 'back' | 'ahead'): void => {
  let place = trail[from].pop();
  // Skip pages that have been deleted since.
  while (place && !viewer.views.has(place.id)) place = trail[from].pop();
  const here = viewer.place;
  if (place && here) {
    trail[to].push(here);
    viewer.scrollToPage(place.id, false, place.down);
  }
  refreshTrail();
};

const step = (by: 1 | -1): void => {
  const at = editor.pages.findIndex((p) => p.id === viewer.currentId);
  const entry = editor.pages[at + by];
  if (entry) viewer.scrollToPage(entry.id, true);
};

/** How far down a page a link points, from 0 to 1. */
const depthOf = (id: string, dest: unknown[]): number => {
  const view = viewer.views.get(id);
  const kind = (dest[1] as { name?: string } | undefined)?.name;
  const top = kind === 'XYZ' ? dest[3] : kind === 'FitH' || kind === 'FitBH' ? dest[2] : kind === 'FitR' ? dest[5] : null;
  if (!view || typeof top !== 'number') return 0;
  const x = typeof dest[2] === 'number' && kind !== 'FitH' && kind !== 'FitBH' ? dest[2] : view.box[0]!;
  return Math.min(0.98, Math.max(0, toScreen(view.view, { x, y: top }).y / view.view.height));
};

const goToDestination = async (dest: unknown): Promise<void> => {
  const source = editor.mainSource;
  if (!source) return;
  const target = typeof dest === 'string' ? await source.pdf.getDestination(dest) : dest;
  if (!Array.isArray(target)) return;
  const index = typeof target[0] === 'number' ? target[0] : await source.pdf.getPageIndex(target[0]).catch(() => -1);
  const entry = editor.pages.find((p) => p.source?.id === source.id && p.source.index === index);
  if (entry) jump(entry.id, depthOf(entry.id, target));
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
    if (entry) jump(entry.id);
  },
  executeSetOCGState: () => {},
};

const viewer = new Viewer(editor, $('stage'), $('column'), linkService);
const tools = new Tools(editor, viewer);
const thumbs = new Thumbs(editor, viewer, $<HTMLOListElement>('thumbs'));
const find = new Find(editor, viewer);
const sidebar = new Sidebar(editor);
/** On a phone the side panel covers the page, so it closes once it has been used. */
const narrow = matchMedia('(max-width: 720px)');

let file: { handle: FileHandle | null; modified: number } = { handle: null, modified: 0 };
let password: string | undefined;
/** Set once the password has been changed here, so the file is always written anew. */
let resecured = false;
let redactionsExplained = false;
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
  secret: string | undefined;
  /** The file as it was read, before any marks were lifted out of it */
  original: Uint8Array;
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
  return { source, entries, limits: allowed, encrypted, signed, notices, secret, original: local.bytes };
};

/** Turns pictures into PDFs, one for each run of pictures. */
const asPdfs = async (files: LocalFile[]): Promise<LocalFile[]> => {
  const out: LocalFile[] = [];
  for (let i = 0; i < files.length; ) {
    const first = files[i]!;
    if (first.kind === 'pdf') {
      out.push(first);
      i++;
      continue;
    }
    const pictures = [];
    for (; files[i]?.kind === 'picture'; i++) {
      const { name, bytes, type } = files[i]!;
      showBusy(`Reading ${name}…`);
      pictures.push(await readPicture(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }), name));
    }
    out.push({ ...first, name: first.name.replace(/\.\w+$/, '') + '.pdf', bytes: await picturesToPdf(pictures), kind: 'pdf', handle: null, modified: 0 });
  }
  return out;
};

/** Opens one file, or combines several into a new document. Resolves with whether it worked. */
const openFiles = async (files: LocalFile[]): Promise<boolean> => {
  let opened = false;
  const [only] = files;
  if (!only) return false;
  const combining = files.length > 1;
  await run(combining ? 'Couldn’t open those files.' : `Couldn’t open “${only.name}”.`, async () => {
    if (editor.dirty && !(await confirmChoice('Discard your changes?', `“${editor.doc?.name}” has changes you haven’t saved.`, 'Discard changes'))) return;
    const loaded: Loaded[] = [];
    let locals: LocalFile[];
    try {
      locals = await asPdfs(files);
      for (const local of locals) {
        showBusy(`Opening ${local.name}…`);
        const result = await load(local);
        if (!result) {
          if (combining) continue;
          return;
        }
        if (combining && !result.limits.assemble) {
          await closePdf(result.source.pdf);
          toast(`“${local.name}” doesn’t allow its pages to be used in another PDF, so it was left out.`, 'error');
          continue;
        }
        loaded.push(result);
      }
    } catch (error) {
      for (const { source } of loaded) await closePdf(source.pdf);
      throw error;
    }
    const [main, ...extra] = loaded;
    if (!main) return;
    // A new document has nowhere to be saved yet, so it must never overwrite its first part.
    const isNew = combining || only.kind === 'picture';
    const local = isNew ? null : locals[0]!;
    const old = [...editor.sources.values()];
    tools.setTool('select');
    find.reset();
    viewer.clear();
    thumbs.clear();
    sidebar.clear();
    $('notices').replaceChildren();
    editor.reset();
    trail.back = [];
    trail.ahead = [];
    refreshTrail();
    password = main.secret;
    resecured = redactionsExplained = false;
    file = { handle: local?.handle ?? null, modified: local?.modified ?? 0 };
    document.body.dataset.open = 'true';
    showSidebar(!narrow.matches && document.body.dataset.pages !== 'hidden');
    $('dock').hidden = false;
    $('stage').scrollTop = 0;
    editor.open(
      {
        name: combining ? 'Combined.pdf' : main.source.name,
        original: main.original,
        limits: main.limits,
        encrypted: main.encrypted,
        signed: main.signed,
      },
      main.source,
      main.entries,
      extra.map(({ source, entries }) => ({ source, pages: entries })),
      isNew,
    );
    viewer.zoomToFit();
    for (const message of new Set(loaded.flatMap((l) => l.notices))) notice(message);
    if (combining && main.encrypted) notice(`The combined file will be protected in the same way as “${main.source.name}”.`);
    for (const source of old) await closePdf(source.pdf);
    void sidebar.loadContents();
    $('stage').focus();
    if (combining) toast(`Combined ${files.length} files. Drag pages in the list to change their order.`);
    opened = true;
  });
  return opened;
};

// ---------------------------------------------------------------- jobs on the start screen

interface Task {
  title: string;
  detail: string;
  button: string;
  wanted: Wanted;
  after?: () => unknown;
}

const TASKS: Record<string, Task> = {
  '': { title: 'Drop a PDF here', detail: 'Mark it up, fill it in, sign it, or rearrange its pages.', button: 'Choose a PDF', wanted: 'both' },
  sign: { title: 'Sign a PDF', detail: 'Draw, type or photograph your signature, then place it on the page.', button: 'Choose a PDF', wanted: 'pdf', after: () => chooseTool('sign') },
  'fill-in': { title: 'Fill in a form', detail: 'Type straight into the form’s fields. For forms without fields, add text and ticks anywhere.', button: 'Choose a PDF', wanted: 'pdf' },
  'mark-up': { title: 'Mark up a PDF', detail: 'Highlight, comment, draw and add text.', button: 'Choose a PDF', wanted: 'pdf', after: () => chooseTool('highlight') },
  merge: { title: 'Combine files', detail: 'Choose two or more PDFs or pictures at once. They become one new PDF.', button: 'Choose files', wanted: 'both' },
  split: { title: 'Split a PDF', detail: 'Cut it into equal parts, or choose which pages go together.', button: 'Choose a PDF', wanted: 'pdf', after: () => command('split') },
  arrange: { title: 'Rearrange pages', detail: 'Move, turn, copy and delete pages.', button: 'Choose a PDF', wanted: 'pdf', after: () => showSidebar(true) },
  'pictures-to-pdf': { title: 'Turn pictures into a PDF', detail: 'Choose PNG, JPEG or WebP pictures. Each becomes a page.', button: 'Choose pictures', wanted: 'picture' },
  'pdf-to-pictures': { title: 'Turn a PDF into pictures', detail: 'Save every page, or only some, as PNG or JPEG.', button: 'Choose a PDF', wanted: 'pdf', after: () => command('export-pictures') },
  'black-out': { title: 'Black out text for good', detail: 'Cover names or numbers, and they are removed from the saved file, not just hidden.', button: 'Choose a PDF', wanted: 'both', after: () => chooseTool('redact') },
  'page-numbers': { title: 'Add page numbers', detail: 'Choose where they go and where they start.', button: 'Choose a PDF', wanted: 'both', after: () => command('page-numbers') },
  watermark: { title: 'Add a watermark', detail: 'Put a word such as DRAFT across every page.', button: 'Choose a PDF', wanted: 'both', after: () => command('watermark') },
  protect: { title: 'Add a password', detail: 'The saved file can only be opened with the password you choose.', button: 'Choose a PDF', wanted: 'pdf', after: () => command('protect') },
};

/** The job named in the address, as in editor/#merge, so that a guide can link straight to it. */
const taskInAddress = (): string => {
  const name = location.hash.slice(1);
  return Object.hasOwn(TASKS, name) ? name : '';
};

const showTask = (): void => {
  const { title, detail, button } = TASKS[taskInAddress()]!;
  $('task-title').textContent = title;
  $('task-detail').textContent = detail;
  $('task-start').textContent = button;
};

const openThen = async (files: LocalFile[], task: Task): Promise<void> => {
  if (await openFiles(files)) await task.after?.();
};

const startTask = async (name: string): Promise<void> => {
  const task = TASKS[name]!;
  try {
    const files = await pickFiles(true, task.wanted);
    await openThen(files, task);
    if (name === 'merge' && files.length === 1) toast('Now add more with Insert, then Pages from other files.');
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

  const untouched = !resecured && editor.isUntouched(pages);
  let bytes: Uint8Array;
  if (untouched && !filled(main)) {
    return doc.original;
  } else if (untouched && editor.hasNoMarks(pages)) {
    // Only form fields changed: append them and leave the rest of the file as it was.
    bytes = await main.pdf.saveDocument();
  } else {
    const wanted = new Set(pages.flatMap((p) => (p.source ? [p.source.id] : [])));
    const parts = await Promise.all(
      sources
        .filter((s) => s === main || wanted.has(s.id))
        .map(async (s) => ({
          id: s.id,
          bytes: filled(s) ? await s.pdf.saveDocument() : s.bytes,
          ...(s.password === undefined ? {} : { password: s.password }),
        })),
    );
    const rasters: Record<string, string> = {};
    for (const mark of pages.flatMap((p) => p.marks)) {
      if (mark.type === 'text' && needsRaster(mark)) rasters[mark.id] = rasterize(mark as TextMark);
    }
    const final = await applyRedactions(
      pages,
      (some) => build({ sources: parts, pages: some, rasters }),
      (done, total) => showBusy(`Blacking out page ${done} of ${total}…`),
    );
    bytes = await build({
      sources: parts,
      pages: final,
      rasters,
      scrub: final !== pages,
      ...(doc.encrypted ? { protect: { password: password ?? '', permissions: doc.limits } } : {}),
    });
  }
  // Never replace a good file with one that can't be read back.
  const check = await openPdf(bytes, doc.encrypted ? password : undefined);
  try {
    if (check.numPages !== pages.length) throw new Error('The new file failed its check, so nothing was saved.');
    await checkRedactions(check, pages);
  } finally {
    await closePdf(check);
  }
  return bytes;
};

/** Explains, once per document, what blacking out does to the file. */
const agreeToRedactions = async (pages: PageEntry[]): Promise<boolean> => {
  const count = pages.filter(hasRedactions).length;
  if (!count || redactionsExplained) return true;
  redactionsExplained = await confirmChoice(
    'Black out for good?',
    `${count === 1 ? 'One page' : `${count} pages`} will be saved as a picture, so nothing under the black areas can be recovered from the new file. Text on ${count === 1 ? 'that page' : 'those pages'} can’t be selected or searched any more. The file’s properties and attached files are removed too. To keep the original as well, cancel and use Save as.`,
    'Black out and save',
  );
  return redactionsExplained;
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
    if (!(await agreeToRedactions(editor.pages))) return;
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
    if (!pages.length || !(await agreeToRedactions(pages))) return;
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
    if (!(await agreeToRedactions(editor.pages))) return;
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

const exportPictures = async (): Promise<void> => {
  if (!limits().copy) {
    toast('The author doesn’t allow this PDF to be copied, so its pages can’t be saved as pictures.');
    return;
  }
  const chosen = new Set(thumbs.selected);
  const options = await askPictures(chosen.size, editor.pages.length);
  if (!options) return;
  await run('Couldn’t save the pictures.', async () => {
    tools.finishEditing();
    commitFormField();
    showBusy('Preparing pictures…');
    const { type, dpi, selectedOnly } = options;
    const pages = selectedOnly ? editor.pages.filter((p) => chosen.has(p.id)) : editor.pages;
    const numbers = pages.map((p) => editor.pages.indexOf(p) + 1);
    const digits = String(editor.pages.length).length;
    const pdf = await openPdf(await produce(pages), editor.doc!.encrypted ? password : undefined);
    const files: Record<string, Uint8Array> = {};
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        showBusy(`Drawing page ${i} of ${pdf.numPages}…`);
        const page = await pdf.getPage(i);
        const { canvas } = await drawPage(page, dpi, 'display');
        const blob = await canvasBlob(canvas, type === 'png' ? 'image/png' : 'image/jpeg');
        canvas.width = 0;
        page.cleanup();
        files[`${stem()} - page ${String(numbers[i - 1]).padStart(digits, '0')}.${type}`] = new Uint8Array(await blob.arrayBuffer());
      }
    } finally {
      await closePdf(pdf);
    }
    const [first, ...rest] = Object.entries(files);
    const saved = rest.length
      ? await saveAs(`${stem()} - pictures.zip`, zipSync(files, { level: 0 }), 'zip', askForClick)
      : await saveAs(first![0], first![1], type, askForClick);
    if (saved) toast(rest.length ? `Saved ${pages.length} pictures in ${saved.name}` : `Saved ${saved.name}`);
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
    await printPdf(await produce(editor.pages), editor.doc.encrypted ? password : undefined, (done, total) => showBusy(`Preparing page ${done} of ${total}…`));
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
    for (const local of await asPdfs(files)) {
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

// ---------------------------------------------------------------- the whole document

const shapeOf = (page: PageEntry): PageShape => {
  const { box, rotation } = viewer.views.get(page.id)!;
  const [x1, y1, x2, y2] = box as [number, number, number, number];
  return { box: { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, rot: rotation };
};

const mayMarkUp = (): boolean => {
  if (!limits().annotate) toast('The author doesn’t allow this PDF to be marked up.');
  return limits().annotate;
};

const numberPages = async (): Promise<void> => {
  if (!mayMarkUp()) return;
  const options = await askNumbers(hasNumbers(editor.pages));
  if (options) editor.commit('remove' in options ? removeNumbers(editor.pages) : addNumbers(editor.pages, shapeOf, options));
};

const watermark = async (): Promise<void> => {
  if (!mayMarkUp()) return;
  const options = await askWatermark(hasWatermark(editor.pages));
  if (options) editor.commit('remove' in options ? removeWatermark(editor.pages) : addWatermark(editor.pages, shapeOf, options));
};

const protect = async (): Promise<void> => {
  const { doc } = editor;
  if (!doc) return;
  if (!Object.values(limits()).every(Boolean)) {
    toast('The author has limited what can be changed in this PDF, so its password can’t be changed here.');
    return;
  }
  const options = await askNewPassword(doc.encrypted);
  if (!options) return;
  const removing = 'remove' in options;
  password = removing ? undefined : options.password;
  doc.encrypted = !removing;
  resecured = true;
  editor.touch();
  toast(removing ? 'The password will be gone once you save.' : 'The password takes effect when you save.');
};

const placePicture = async (picture: Blob, name: string): Promise<void> => {
  const { src, w, h: height } = await readPicture(picture, name);
  tools.stamp = { src, ratio: w / height, width: Math.min(300, w * 0.75) };
  tools.setTool('image');
};

// ---------------------------------------------------------------- commands

const chooseTool = async (tool: Tool): Promise<void> => {
  if (!editor.doc) return;
  if (tool !== 'select' && !mayMarkUp()) return;
  if (tool === 'sign') {
    const signature = await askSignature();
    if (!signature) return;
    tools.stamp = signature;
    toast('Click where your signature should go.');
  }
  if (tool === 'image') {
    try {
      const [local] = await pickFiles(false, 'picture');
      if (!local) return;
      await placePicture(new Blob([local.bytes as Uint8Array<ArrayBuffer>], { type: local.type }), local.name);
      toast('Click where the picture should go.');
    } catch (error) {
      toast(explain(error), 'error');
    }
    return;
  }
  tools.setTool(tool);
};

const commands: Record<string, () => unknown> = {
  open: () => startTask(''),
  save: () => save(false),
  'save-as': () => save(true),
  print,
  extract,
  split,
  'export-pictures': exportPictures,
  protect,
  'page-numbers': numberPages,
  watermark,
  'go-back': () => retrace('back', 'ahead'),
  'go-forward': () => retrace('ahead', 'back'),
  'previous-page': () => step(-1),
  'next-page': () => step(1),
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
  'zoom-actual': () => viewer.zoomTo(1),
  'zoom-fit': () => viewer.zoomToFit(),
  'zoom-page': () => viewer.zoomToFit('page'),
  'toggle-pages': () => showSidebar(document.body.dataset.pages === 'hidden'),
  'insert-pdf': async () => insertFiles(await pickFiles(true, 'both').catch((error) => (toast(explain(error), 'error'), []))),
  'insert-blank': insertBlank,
  duplicate,
  'rotate-right': () => rotate(90),
  'delete-pages': deletePages,
};

const NEEDS_ARRANGE = new Set(['insert-pdf', 'insert-blank', 'duplicate', 'rotate-right', 'delete-pages', 'extract', 'split']);
const ALWAYS = new Set(['open', 'shortcuts', 'licenses']);

/** Things that are safe to do while a file is being prepared. */
const LOOKING = new Set([
  'zoom-in', 'zoom-out', 'zoom-fit', 'zoom-page', 'zoom-actual', 'find', 'toggle-pages', 'go-back', 'go-forward', 'previous-page', 'next-page',
]);

const showSidebar = (on: boolean): void => {
  document.body.dataset.pages = on ? 'shown' : 'hidden';
  $('toggle-pages').setAttribute('aria-pressed', String(on));
};

const command = (name: string): void => {
  if (!editor.doc && !ALWAYS.has(name)) return;
  if (NEEDS_ARRANGE.has(name) && !limits().assemble) {
    toast('The author doesn’t allow this PDF’s pages to be changed.');
    return;
  }
  if (working && !LOOKING.has(name)) return;
  void commands[name]?.();
};

const SHORTCUTS: Record<string, string> = {
  o: 'open', s: 'save', 'shift+s': 'save-as', p: 'print', f: 'find', b: 'toggle-pages',
  '=': 'zoom-in', '+': 'zoom-in', 'shift++': 'zoom-in', '-': 'zoom-out', '0': 'zoom-actual', '9': 'zoom-fit',
};
const TOOL_KEYS: Record<string, Tool> = {
  v: 'select', h: 'highlight', u: 'underline', k: 'strike', d: 'draw', t: 'text', n: 'note',
  r: 'rect', o: 'ellipse', l: 'line', a: 'arrow', c: 'check', x: 'cross', i: 'image', b: 'redact', s: 'sign',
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
  // Taken over from the browser, where these keys would leave the page.
  if (event.altKey && editor.doc && (key === 'arrowleft' || key === 'arrowright')) {
    event.preventDefault();
    command(key === 'arrowleft' ? 'go-back' : 'go-forward');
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
    (el) => el instanceof Element && el.matches('header, #dock, #find-bar, #sidebar, [popover], .annotationLayer'),
  );
  if (!elsewhere) {
    if ((key === 'delete' || key === 'backspace') && tools.deleteSelected()) event.preventDefault();
    else if (key === 'enter' && (tools.tool === 'sign' || tools.tool === 'image')) placeAtCentre();
    else if (key === 'enter' && tools.editSelected()) event.preventDefault();
    const by = event.shiftKey ? 10 : 1;
    const move = { arrowleft: [-by, 0], arrowright: [by, 0], arrowup: [0, -by], arrowdown: [0, by] }[key];
    if (move && tools.nudge(move[0]!, move[1]!)) event.preventDefault();
  }
  if (event.shiftKey || event.repeat) return;
  const tool = TOOL_KEYS[key];
  if (tool) {
    event.preventDefault();
    void chooseTool(tool);
  }
});

/** Keyboard route for placing a signature or picture: the middle of the page being read. */
const placeAtCentre = (): void => {
  const view = viewer.currentId && viewer.views.get(viewer.currentId);
  if (!view) return;
  const [x1, y1, x2, y2] = view.box as [number, number, number, number];
  tools.placeStamp(view, { x: (x1 + x2) / 2, y: (y1 + y2) / 2 });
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

const SHAPES: Partial<Record<Tool, string>> = { rect: 'rectangle', ellipse: 'ellipse', line: 'line', arrow: 'arrow' };
const HINTS: Partial<Record<Tool, string>> = {
  check: 'Click to add a tick',
  cross: 'Click to add a cross',
  image: 'Click where the picture should go',
  sign: 'Click where your signature should go',
  redact: 'Drag over what to remove. It’s gone for good once you save.',
};

const refreshTools = (): void => {
  for (const button of document.querySelectorAll<HTMLButtonElement>('#tools [data-tool]')) {
    button.setAttribute('aria-pressed', String(button.dataset.tool === tools.tool));
  }
  const mark = tools.selectedMark;
  const { style } = tools;
  const shape = SHAPES[tools.tool];
  $('shapes-button').classList.toggle('on', !!shape);
  $('shapes-button').setAttribute('aria-label', shape ? `Shapes and lines, ${shape} chosen` : 'Shapes and lines');
  const hint = mark ? '' : (HINTS[tools.tool] ?? '');
  $('tool-hint').textContent = hint;
  $('tool-hint').hidden = !hint;
  $('style-bar').hidden = !limits().annotate || (!style && !mark && !hint);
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
  const button = (event.target as Element).closest<HTMLButtonElement>('button:is([data-command], [data-tool], [data-task], [data-zoom])');
  if (!button) return;
  button.closest<HTMLElement>('[popover="auto"]')?.hidePopover();
  const { tool, task, zoom } = button.dataset;
  if (tool) void chooseTool(tool as Tool);
  else if (task !== undefined) void startTask(task);
  else if (zoom) viewer.zoomTo(Number(zoom));
  else command(button.dataset.command!);
});
for (const button of document.querySelectorAll<HTMLButtonElement>('button[command="toggle-popover"]')) {
  const menu = $(button.getAttribute('commandfor')!);
  menu.addEventListener('toggle', (event) => {
    const open = (event as ToggleEvent).newState === 'open';
    button.setAttribute('aria-expanded', String(open));
    if (open) menu.querySelector<HTMLElement>('button:not(:disabled), a')?.focus();
  });
}
$('task-start').addEventListener('click', () => void startTask(taskInAddress()));
window.addEventListener('hashchange', showTask);

// ---------------------------------------------------------------- keeping the screen in step

const pageNumber = $<HTMLInputElement>('page-number');
const refreshPageNumber = (): void => {
  const at = editor.pages.findIndex((p) => p.id === viewer.currentId);
  if (document.activeElement !== pageNumber) pageNumber.value = at < 0 ? '' : String(at + 1);
  $('page-total').textContent = `of ${editor.pages.length}`;
  $<HTMLButtonElement>('previous-page').disabled = at <= 0;
  $<HTMLButtonElement>('next-page').disabled = at < 0 || at >= editor.pages.length - 1;
};
pageNumber.addEventListener('focus', () => pageNumber.select());
pageNumber.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') pageNumber.blur();
  if (e.key !== 'Enter') return;
  const entry = editor.pages[Math.min(editor.pages.length, Math.max(1, Math.round(Number(pageNumber.value)))) - 1];
  pageNumber.blur();
  if (entry) jump(entry.id);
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

const closeIfNarrow = (): void => {
  if (narrow.matches) showSidebar(false);
};
sidebar.onDestination = (dest) => void goToDestination(dest).then(closeIfNarrow);
sidebar.onMark = (pageId, markId) => {
  const view = viewer.views.get(pageId);
  const mark = view?.entry.marks.find((m) => m.id === markId);
  if (!view || !mark) return;
  const { x, y, h: height } = markBounds(mark);
  // Leave some of the page showing above it.
  const top = toScreen(view.view, { x, y: y + height }).y - 90;
  jump(pageId, Math.max(0, top / view.view.height));
  tools.setTool('select');
  tools.select({ pageId, markId });
  closeIfNarrow();
};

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
  sidebar.syncComments();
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
      else void openThen(files, TASKS[editor.doc ? '' : taskInAddress()]!);
    },
    (error) => toast(explain(error), 'error'),
  );
});

document.addEventListener('paste', (event) => {
  const picture = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
  if (!picture || !editor.doc || working || isEditable(event.target) || document.querySelector('dialog:modal') || !mayMarkUp()) return;
  event.preventDefault();
  void placePicture(picture, 'The pasted picture').then(placeAtCentre, (error) => toast(explain(error), 'error'));
});

// ---------------------------------------------------------------- start

window.addEventListener('beforeunload', (event) => {
  if (editor.dirty) event.preventDefault();
});
browser.launchQueue?.setConsumer(({ files }) => {
  if (files?.[0]) void readHandle(files[0]).then((local) => openFiles([local]), (error) => toast(explain(error), 'error'));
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
supportMenus();
upgradeTooltips();
showTask();
refresh();
