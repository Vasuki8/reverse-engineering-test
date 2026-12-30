import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFPageLeaf,
  PDFPageTree,
  PDFRef,
  type PDFDocument,
} from '@cantoo/pdf-lib';
import { annotationFor } from './draw';
import { flattenForms } from './flatten';
import { uprightMatrix, uprightSize } from './geometry';
import { loadPdf } from './inspect';
import type { BuildInput, ImageMark, PageEntry } from './model';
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

const pngBytes = (dataUrl: string): Uint8Array => {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) throw new Error('Expected a PNG image');
  return Uint8Array.from(atob(dataUrl.slice(prefix.length)), (c) => c.charCodeAt(0));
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

const drawImages = async (doc: PDFDocument, node: PDFPageLeaf, marks: ImageMark[]): Promise<void> => {
  const xobjects: Record<string, PDFRef> = {};
  const ops: string[] = [];
  const names = new Map<string, string>();
  for (const mark of marks) {
    let name = names.get(mark.png);
    if (!name) {
      name = `PwImage${names.size}`;
      names.set(mark.png, name);
      xobjects[name] = (await doc.embedPng(pngBytes(mark.png))).ref;
    }
    const { w, h } = uprightSize(mark.rect, mark.rot);
    const m = uprightMatrix(mark.rect, mark.rot);
    ops.push(`q ${m.map((v) => v.toFixed(4)).join(' ')} cm ${w.toFixed(4)} 0 0 ${h.toFixed(4)} 0 0 cm /${name} Do Q`);
  }
  if (ops.length) drawOnPage(doc.context, node, xobjects, ops.join('\n'));
};

export const buildPdf = async (input: BuildInput): Promise<Uint8Array> => {
  const { sources, pages, rasters, protect } = input;
  const base = sources[0];
  if (!base) throw new Error('Nothing to save');
  if (pages.length === 0) throw new Error('A PDF needs at least one page');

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
    );
    const refs = annotations(node).map((a) => a.ref);
    for (const mark of entry.marks) {
      if (mark.type === 'image') continue;
      const raster = rasters[mark.id];
      const picture = raster ? (await doc.embedPng(pngBytes(raster))).ref : undefined;
      refs.push(annotationFor(context, mark, ref, picture));
    }
    setAnnotations(context, node, refs);
  }

  await doc.flush();
  if (!sameOrder) sweep(context);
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
