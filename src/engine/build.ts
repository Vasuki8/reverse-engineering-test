import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFPageLeaf,
  PDFPageTree,
  PDFRef,
  PDFDocument,
} from '@cantoo/pdf-lib';
import { annotationFor } from './draw';
import { flattenForms } from './flatten';
import { uprightMatrix, uprightSize } from './geometry';
import { loadPdf } from './inspect';
import type { BuildInput, ImageMark, PageEntry, PagePicture } from './model';
import { addRotation } from './model';
import { pruneDroppedPages } from './prune';
import {
  annotations,
  detachFromParent,
  dictAt,
  drawOnPage,
  N,
  nameAt,
  pageNodes,
  setAnnotations,
  sweep,
  type PageNode,
} from './pdfutil';

/** Adds a picture to the document, once however often it is used. */
const pictureStore = (doc: PDFDocument): ((src: string) => Promise<PDFRef>) => {
  const stored = new Map<string, Promise<PDFRef>>();
  const embed = async (src: string): Promise<PDFRef> => {
    const [, type, data] = /^data:image\/(png|jpeg);base64,(.+)$/s.exec(src) ?? [];
    if (!data) throw new Error('Expected a PNG or JPEG picture');
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    return (type === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes)).ref;
  };
  return (src) => {
    const ref = stored.get(src) ?? embed(src);
    stored.set(src, ref);
    return ref;
  };
};

/** Prepares a second copy of a document so single pages can be copied out of it. */
const donor = async (bytes: Uint8Array, password?: string): Promise<PDFDocument> => {
  const doc = await loadPdf(bytes, password);
  flattenForms(doc);
  for (const { node } of pageNodes(doc)) {
    for (const key of ['StructParents', 'B', 'AA', 'Thumb']) node.delete(N(key));
    // Internal links would drag the pages they point at into the new file.
    const kept = annotations(node).filter(({ dict }) => {
      dict.delete(N('P'));
      if (nameAt(dict, 'Subtype') !== 'Link') return true;
      const action = dictAt(dict, 'A');
      return !!action && nameAt(action, 'S') === 'URI';
    });
    setAnnotations(
      doc.context,
      node,
      kept.map((a) => a.ref),
    );
  }
  return doc;
};

const rebuildPageTree = (doc: PDFDocument, pages: PageNode[]): void => {
  const { context, catalog } = doc;
  const tree = PDFPageTree.withContext(context);
  const ref = context.register(tree);
  const kids = PDFArray.withContext(context);
  for (const page of pages) {
    page.node.set(PDFName.Parent, ref);
    kids.push(page.ref);
  }
  tree.set(N('Kids'), kids);
  tree.set(N('Count'), PDFNumber.of(pages.length));
  catalog.set(N('Pages'), ref);
};

const blankPage = (doc: PDFDocument, entry: PageEntry): PageNode => {
  const node = PDFPageLeaf.withContextAndParent(doc.context, PDFRef.of(0));
  const { w, h } = entry.size ?? { w: 612, h: 792 };
  node.set(N('MediaBox'), doc.context.obj([0, 0, w, h]));
  return { ref: doc.context.register(node), node };
};

const drawImages = async (
  doc: PDFDocument,
  node: PDFPageLeaf,
  marks: ImageMark[],
  picture: (src: string) => Promise<PDFRef>,
): Promise<void> => {
  const xobjects: Record<string, PDFRef> = {};
  const ops: string[] = [];
  for (const [i, mark] of marks.entries()) {
    const name = `PwImage${i}`;
    xobjects[name] = await picture(mark.src);
    const { w, h } = uprightSize(mark.rect, mark.rot);
    const m = uprightMatrix(mark.rect, mark.rot);
    ops.push(`q ${m.map((v) => v.toFixed(4)).join(' ')} cm ${w.toFixed(4)} 0 0 ${h.toFixed(4)} 0 0 cm /${name} Do Q`);
  }
  if (ops.length) drawOnPage(doc.context, node, xobjects, ops.join('\n'));
};

/** Removes document properties, attached files and app data, which can repeat what a page says. */
const scrubDocument = (doc: PDFDocument): void => {
  const { context, catalog } = doc;
  delete context.trailerInfo.Info;
  for (const key of ['Metadata', 'PieceInfo', 'AF', 'Collection']) catalog.delete(N(key));
  const names = dictAt(catalog, 'Names');
  for (const key of ['EmbeddedFiles', 'JavaScript']) names?.delete(N(key));
  const form = dictAt(catalog, 'AcroForm');
  form?.delete(N('XFA'));
};

/** Makes a new document with one picture on each page. */
export const picturesToPdf = async (pictures: PagePicture[]): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const picture = pictureStore(doc);
  for (const { src, w, h } of pictures) {
    // At most as long as an A4 sheet; small pictures keep their size on screen.
    const scale = Math.min(0.75, 842 / Math.max(w, h));
    const page = doc.addPage([w * scale, h * scale]);
    drawOnPage(doc.context, page.node, { PwImage0: await picture(src) }, `${w * scale} 0 0 ${h * scale} 0 0 cm /PwImage0 Do`);
  }
  return doc.save({ addDefaultPage: false });
};

export const buildPdf = async (input: BuildInput): Promise<Uint8Array> => {
  const { sources, pages, rasters, protect, scrub } = input;
  const base = sources[0];
  if (!base) throw new Error('Nothing to save');
  if (pages.length === 0) throw new Error('A PDF needs at least one page');
  // Drawing a box over text would only hide it, so refuse rather than pretend.
  if (pages.some((p) => p.marks.some((m) => m.type === 'redact'))) throw new Error('Blacked-out areas were not applied');

  const doc = await loadPdf(base.bytes, base.password);
  const { context } = doc;
  const originals = pageNodes(doc);
  for (const { node } of originals) detachFromParent(node);

  // The first use of each page of the main document stays in place. Everything
  // else (other files, duplicates) is copied in from a form-free version.
  const result: (PageNode | undefined)[] = [];
  const used = new Set<number>();
  const toCopy = new Map<string, { slot: number; index: number }[]>();
  pages.forEach((entry, slot) => {
    if (!entry.source) {
      result[slot] = blankPage(doc, entry);
      return;
    }
    const { id, index } = entry.source;
    if (id === base.id && !used.has(index)) {
      const page = originals[index];
      if (!page) throw new Error(`Page ${index + 1} is missing from the original file`);
      used.add(index);
      result[slot] = page;
      return;
    }
    const wanted = toCopy.get(id) ?? [];
    wanted.push({ slot, index });
    toCopy.set(id, wanted);
  });
  for (const [id, wanted] of toCopy) {
    const source = sources.find((s) => s.id === id);
    if (!source) throw new Error('A merged file is no longer available');
    const copies = await doc.copyPages(
      await donor(source.bytes, source.password),
      wanted.map((w) => w.index),
    );
    wanted.forEach(({ slot }, i) => {
      const copy = copies[i]!;
      result[slot] = { ref: copy.ref, node: copy.node };
    });
  }
  const final = result.map((page) => {
    if (!page) throw new Error('A page could not be prepared');
    return page;
  });

  const dropped = originals.filter((_, i) => !used.has(i));
  const sameOrder = final.length === originals.length && final.every((p, i) => p.ref === originals[i]!.ref);
  if (!sameOrder) rebuildPageTree(doc, final);
  if (dropped.length) pruneDroppedPages(doc, dropped);

  const picture = pictureStore(doc);
  for (const [i, entry] of pages.entries()) {
    const { node, ref } = final[i]!;
    if (entry.rotation) {
      node.set(N('Rotate'), PDFNumber.of(addRotation(node.Rotate()?.asNumber() ?? 0, entry.rotation)));
    }
    if (entry.marks.length === 0) continue;
    await drawImages(
      doc,
      node,
      entry.marks.filter((m): m is ImageMark => m.type === 'image'),
      picture,
    );
    const refs = annotations(node).map((a) => a.ref);
    for (const mark of entry.marks) {
      if (mark.type === 'image' || mark.type === 'redact') continue;
      const raster = rasters[mark.id];
      refs.push(annotationFor(context, mark, ref, raster ? await picture(raster) : undefined));
    }
    setAnnotations(context, node, refs);
  }

  if (scrub) scrubDocument(doc);
  await doc.flush();
  if (!sameOrder || scrub) sweep(context);
  if (context.lookup(context.trailerInfo.Info) instanceof PDFDict) doc.setModificationDate(new Date());

  if (protect) {
    const { password, permissions } = protect;
    const open = Object.values(permissions).every(Boolean);
    doc.encrypt({
      userPassword: password,
      ownerPassword: password && open ? password : crypto.randomUUID(),
      permissions: {
        printing: permissions.print ? 'highResolution' : undefined,
        copying: permissions.copy,
        modifying: permissions.assemble,
        annotating: permissions.annotate,
        fillingForms: permissions.fill,
        documentAssembly: permissions.assemble,
        contentAccessibility: true,
      },
    });
  }
  return doc.save({ updateFieldAppearances: false, addDefaultPage: false });
};
