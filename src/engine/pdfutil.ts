import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFPageLeaf,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from '@cantoo/pdf-lib';
import type { Rect } from './model';

export const N = (name: string): PDFName => PDFName.of(name);

export const dictAt = (dict: PDFDict, key: string): PDFDict | undefined => {
  const value = dict.lookup(N(key));
  return value instanceof PDFDict ? value : undefined;
};

export const arrayAt = (dict: PDFDict, key: string): PDFArray | undefined => {
  const value = dict.lookup(N(key));
  return value instanceof PDFArray ? value : undefined;
};

export const nameAt = (dict: PDFDict, key: string): string | undefined => {
  const value = dict.lookup(N(key));
  return value instanceof PDFName ? value.decodeText() : undefined;
};

export const numberAt = (dict: PDFDict, key: string): number | undefined => {
  const value = dict.lookup(N(key));
  return value instanceof PDFNumber ? value.asNumber() : undefined;
};

export const numbers = (array: PDFArray | undefined): number[] =>
  array
    ? array.asArray().map((_, i) => {
        const v = array.lookup(i);
        return v instanceof PDFNumber ? v.asNumber() : NaN;
      })
    : [];

/** A rectangle array with its corners put in order, or undefined if malformed. */
export const rectAt = (dict: PDFDict, key: string): Rect | undefined => {
  const [a, b, c, d] = numbers(arrayAt(dict, key));
  if (![a, b, c, d].every((v) => Number.isFinite(v))) return undefined;
  return {
    x: Math.min(a!, c!),
    y: Math.min(b!, d!),
    w: Math.abs(c! - a!),
    h: Math.abs(d! - b!),
  };
};

export interface PageNode {
  ref: PDFRef;
  node: PDFPageLeaf;
}

export const pageNodes = (doc: PDFDocument): PageNode[] =>
  doc.getPages().map((p) => ({ ref: p.ref, node: p.node }));

/** Copies inherited settings onto the page itself, so it can leave its parent. */
export const detachFromParent = (node: PDFPageLeaf): void => {
  for (const key of PDFPageLeaf.InheritableEntries) {
    if (node.get(N(key))) continue;
    const value = node.getInheritableAttribute(N(key));
    if (value) node.set(N(key), value);
  }
};

export const annotations = (node: PDFPageLeaf): { ref: PDFObject; dict: PDFDict }[] => {
  const array = arrayAt(node, 'Annots');
  if (!array) return [];
  return array.asArray().flatMap((ref, i) => {
    const dict = array.lookup(i);
    return dict instanceof PDFDict ? [{ ref, dict }] : [];
  });
};

/** Replaces the page's annotation list without touching an array other pages may share. */
export const setAnnotations = (context: PDFContext, node: PDFPageLeaf, refs: PDFObject[]): void => {
  if (refs.length === 0) {
    node.delete(N('Annots'));
    return;
  }
  const array = PDFArray.withContext(context);
  for (const ref of refs) array.push(ref);
  node.set(N('Annots'), array);
};

export const copyDict = (context: PDFContext, source: PDFDict | undefined): PDFDict => {
  const copy = PDFDict.withContext(context);
  for (const [key, value] of source?.entries() ?? []) copy.set(key, value);
  return copy;
};

/** Draws on top of a page. The page's own content cannot disturb the new drawing. */
export const drawOnPage = (
  context: PDFContext,
  node: PDFPageLeaf,
  xobjects: Record<string, PDFRef>,
  ops: string,
): void => {
  const contents = node.get(N('Contents'));
  const resolved = context.lookup(contents);
  const originals: PDFObject[] =
    resolved instanceof PDFArray
      ? resolved.asArray().slice()
      : resolved instanceof PDFStream && contents
        ? [contents]
        : [];

  const list = PDFArray.withContext(context);
  if (originals.length) {
    list.push(context.register(context.stream('q\n')));
    for (const ref of originals) list.push(ref);
    list.push(context.register(context.stream('\nQ\n')));
  }
  list.push(context.register(context.flateStream(`q\n${ops}\nQ`)));
  node.set(N('Contents'), list);

  // Resources are often shared between pages, so add to a copy.
  const resources = copyDict(context, node.Resources());
  const xobject = copyDict(context, dictAt(resources, 'XObject'));
  for (const [name, ref] of Object.entries(xobjects)) xobject.set(N(name), ref);
  resources.set(N('XObject'), xobject);
  node.set(N('Resources'), resources);
};

/** Removes every object the document no longer uses. */
export const sweep = (context: PDFContext): void => {
  const live = new Set<PDFRef>();
  const stack: PDFObject[] = Object.values(context.trailerInfo).filter(
    (v): v is PDFObject => v !== undefined,
  );
  while (stack.length) {
    const object = stack.pop()!;
    if (object instanceof PDFRef) {
      if (live.has(object)) continue;
      live.add(object);
      const target = context.lookup(object);
      if (target) stack.push(target);
    } else if (object instanceof PDFDict) {
      for (const value of object.values()) stack.push(value);
    } else if (object instanceof PDFArray) {
      for (const value of object.asArray()) stack.push(value);
    } else if (object instanceof PDFStream) {
      stack.push(object.dict);
    }
  }
  for (const [ref] of context.enumerateIndirectObjects()) {
    if (!live.has(ref)) context.delete(ref);
  }
};
