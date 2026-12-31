/**
 * Clears out what a file could still say about pages that were taken out of it.
 * Used when something was blacked out, where a leftover would give it away.
 */
import {
  decodePDFRawStream,
  PDFArray,
  PDFContext,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFObject,
  PDFRawStream,
  PDFStream,
} from '@cantoo/pdf-lib';
import { annotations, copyDict, dictAt, N, nameAt, setAnnotations, sweep, type PageNode } from './pdfutil';
import { destinationResolver, namedDestinations } from './prune';

/** What the document as a whole may keep. Anything unknown goes. */
const KEPT = new Set([
  'Type', 'Version', 'Extensions', 'Pages', 'PageLabels', 'PageMode', 'PageLayout', 'ViewerPreferences', 'Lang',
  'Outlines', 'Dests', 'Names', 'AcroForm', 'StructTreeRoot', 'MarkInfo', 'OCProperties', 'OutputIntents',
]);
/** Data that apps attach to pages and pictures, sometimes a whole second copy of them */
const PRIVATE = ['PieceInfo', 'Metadata', 'AF'];
/** Lists of things a page can use, often shared by every page in a file */
const RESOURCES = ['XObject', 'Font', 'Pattern', 'Shading', 'Properties', 'ExtGState'];

const latin1 = (bytes: Uint8Array): string => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return text;
};

const contentOf = (stream: PDFObject | undefined): string => {
  if (stream instanceof PDFRawStream) return latin1(decodePDFRawStream(stream).decode());
  if (stream instanceof PDFStream && 'getUnencodedContents' in stream) {
    return latin1((stream as { getUnencodedContents(): Uint8Array }).getUnencodedContents());
  }
  return '';
};

/** Every /Name written in some drawing instructions */
const namesIn = (content: string): Set<string> =>
  new Set(
    Array.from(content.matchAll(/\/([^\s<>[\]{}()/%]+)/g), ([, name]) =>
      name!.replace(/#([0-9a-f]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16))),
    ),
  );

/** Gives `owner` its own list of resources, holding only those its instructions name. */
const trimResources = (context: PDFContext, owner: PDFDict, resources: PDFDict, content: string): void => {
  const used = namesIn(content);
  const trimmed = copyDict(context, resources);
  for (const kind of RESOURCES) {
    const all = dictAt(resources, kind);
    if (!all) continue;
    const kept = PDFDict.withContext(context);
    for (const [name, value] of all.entries()) if (used.has(latin1(name.asBytes()))) kept.set(name, value);
    trimmed.set(N(kind), kept);
  }
  owner.set(N('Resources'), trimmed);
};

const isType3 = (dict: PDFDict): boolean => nameAt(dict, 'Subtype') === 'Type3';

/** Drops named places on removed pages, and links to them. */
const scrubDestinations = (doc: PDFDocument, pages: PageNode[], removed: Set<PDFObject>): void => {
  const { context, catalog } = doc;
  const pageOf = destinationResolver(doc);
  const gone = (dest: PDFObject | undefined): boolean => {
    const page = pageOf(dest);
    return !!page && removed.has(page);
  };
  for (const { node } of pages) {
    const all = annotations(node);
    const kept = all.filter(({ dict }) => {
      const action = dictAt(dict, 'A');
      return !gone(dict.get(N('Dest'))) && !(action && nameAt(action, 'S') === 'GoTo' && gone(action.get(N('D'))));
    });
    if (kept.length < all.length) setAnnotations(context, node, kept.map((a) => a.ref));
  }
  const old = dictAt(catalog, 'Dests');
  for (const [key, value] of old?.entries() ?? []) if (gone(value)) old!.delete(key);
  const named = namedDestinations(doc).filter(({ key, value }) => !(key instanceof PDFName) && !gone(value));
  const names = PDFDict.withContext(context);
  if (named.length) {
    const list = PDFArray.withContext(context);
    for (const { key, value } of named) {
      list.push(key);
      list.push(value);
    }
    names.set(N('Dests'), context.obj({ Names: list }));
  }
  catalog.set(N('Names'), names);
};

/** `pages` is what the document now consists of, and `removed` what it lost. (The library's own list may be out of date.) */
export const scrubDocument = (doc: PDFDocument, pages: PageNode[], removed: Set<PDFObject>): void => {
  const { context, catalog } = doc;
  scrubDestinations(doc, pages, removed);
  delete context.trailerInfo.Info;
  for (const key of [...catalog.keys()]) if (!KEPT.has(key.decodeText())) catalog.delete(key);
  dictAt(catalog, 'AcroForm')?.delete(N('XFA'));

  for (const { node } of pages) {
    const resources = node.Resources();
    if (!resources) continue;
    // Old files let these borrow the page's resources. Make that explicit, so they are trimmed too.
    for (const kind of ['XObject', 'Font']) {
      for (const value of dictAt(resources, kind)?.values() ?? []) {
        const target = context.lookup(value);
        const dict = target instanceof PDFStream ? target.dict : target;
        if (!(dict instanceof PDFDict) || dict.has(N('Resources'))) continue;
        if (nameAt(dict, 'Subtype') === 'Form' || isType3(dict)) dict.set(N('Resources'), resources);
      }
    }
    const contents = node.Contents();
    const parts = contents instanceof PDFArray ? contents.asArray().map((_, i) => contents.lookup(i)) : [contents];
    trimResources(context, node, resources, parts.map(contentOf).join('\n'));
  }
  sweep(context);

  for (const [, object] of context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFStream ? object.dict : object;
    if (!(dict instanceof PDFDict)) continue;
    for (const key of PRIVATE) dict.delete(N(key));
    const resources = dictAt(dict, 'Resources');
    if (!resources) continue;
    if (object instanceof PDFStream) trimResources(context, dict, resources, contentOf(object));
    else if (isType3(dict)) {
      const glyphs = dictAt(dict, 'CharProcs')?.values() ?? [];
      trimResources(context, dict, resources, glyphs.map((g) => contentOf(context.lookup(g))).join('\n'));
    }
  }
  // Finally, whatever nothing points at any more.
  sweep(context);
};

