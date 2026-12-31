/**
 * Removes what is left of deleted pages elsewhere in the file: form values,
 * bookmarks and accessibility text. Without this, "deleted" content could still
 * be recovered from the saved file.
 */
import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFString,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from '@cantoo/pdf-lib';
import { annotations, arrayAt, dictAt, N, nameAt, numberAt, type PageNode } from './pdfutil';

const pruneFields = (doc: PDFDocument, dropped: PageNode[]): void => {
  const { context } = doc;
  const form = dictAt(doc.catalog, 'AcroForm');
  const removeFrom = (array: PDFArray | undefined, ref: PDFObject): boolean => {
    const index = array?.asArray().indexOf(ref) ?? -1;
    if (index >= 0) array!.remove(index);
    return index >= 0;
  };
  for (const page of dropped) {
    for (const { ref, dict } of annotations(page.node)) {
      if (nameAt(dict, 'Subtype') === 'Widget') {
        // Walk up: a field with no widgets left goes too, and so on.
        let child: PDFObject = ref;
        let node: PDFDict | undefined = dict;
        while (node) {
          const parentRef: PDFObject | undefined = node.get(N('Parent'));
          const parent: PDFDict | undefined = dictAt(node, 'Parent');
          if (!parent || !parentRef) {
            if (form) removeFrom(arrayAt(form, 'Fields'), child);
          } else {
            const kids = arrayAt(parent, 'Kids');
            removeFrom(kids, child);
            if (kids && kids.size() > 0) {
              if (child instanceof PDFRef) context.delete(child);
              break;
            }
          }
          if (child instanceof PDFRef) context.delete(child);
          if (!parent || !parentRef) break;
          child = parentRef;
          node = parent;
        }
      }
      if (ref instanceof PDFRef) context.delete(ref);
    }
  }
};

const textKey = (value: PDFObject | undefined): string | undefined =>
  value instanceof PDFString || value instanceof PDFHexString
    ? value.decodeText()
    : value instanceof PDFName
      ? value.decodeText()
      : undefined;

/** Places in the document that have a name, in the order the file lists them */
export const namedDestinations = ({ catalog }: PDFDocument): { key: PDFObject; name: string; value: PDFObject }[] => {
  const found = [...(dictAt(catalog, 'Dests')?.entries() ?? [])].map(([key, value]) => ({ key: key as PDFObject, name: key.decodeText(), value }));
  const names = dictAt(catalog, 'Names');
  const root = names && dictAt(names, 'Dests');
  const stack = root ? [root] : [];
  const seen = new Set<PDFDict>();
  while (stack.length) {
    const node = stack.pop()!;
    if (seen.has(node)) continue;
    seen.add(node);
    const kids = arrayAt(node, 'Kids');
    const below = (kids?.asArray() ?? []).map((_, i) => kids!.lookup(i)).filter((kid) => kid instanceof PDFDict);
    stack.push(...below.reverse());
    const pairs = arrayAt(node, 'Names');
    for (let i = 0; pairs && i + 1 < pairs.size(); i += 2) {
      const key = pairs.lookup(i);
      const name = textKey(key);
      if (key && name !== undefined) found.push({ key, name, value: pairs.get(i + 1) });
    }
  }
  return found;
};

/** Finds the page a bookmark points at, following named destinations. */
export const destinationResolver = (doc: PDFDocument): ((dest: PDFObject | undefined) => PDFObject | undefined) => {
  const { context } = doc;
  let named: Map<string, PDFObject> | undefined;
  return (dest) => {
    let value = context.lookup(dest);
    const key = textKey(value);
    if (key !== undefined) {
      named ??= new Map(namedDestinations(doc).map(({ name, value }) => [name, value]));
      value = context.lookup(named.get(key));
    }
    if (value instanceof PDFDict) value = value.lookup(N('D'));
    return value instanceof PDFArray && value.size() > 0 ? value.get(0) : undefined;
  };
};

const pruneOutline = (doc: PDFDocument, dropped: Set<PDFObject>): void => {
  const { context, catalog } = doc;
  const root = dictAt(catalog, 'Outlines');
  if (!root) return;
  const pageOf = destinationResolver(doc);
  const seen = new Set<PDFObject>();

  /** Relinks the children worth keeping and returns how many rows are visible. */
  const visit = (parent: PDFDict, parentRef: PDFObject): { kept: PDFRef[]; visible: number } => {
    const kept: PDFRef[] = [];
    let visible = 0;
    let next = parent.get(N('First'));
    while (next instanceof PDFRef && !seen.has(next)) {
      seen.add(next);
      const ref = next;
      const item = context.lookup(ref);
      if (!(item instanceof PDFDict)) break;
      next = item.get(N('Next'));
      const open = (numberAt(item, 'Count') ?? 0) > 0;
      const children = visit(item, ref);
      const action = dictAt(item, 'A');
      const target =
        item.get(N('Dest')) ??
        (action && nameAt(action, 'S') === 'GoTo' ? action.get(N('D')) : undefined);
      const page = target && pageOf(target);
      if (page && dropped.has(page)) {
        if (children.kept.length === 0) {
          context.delete(ref);
          continue;
        }
        item.delete(N('Dest'));
        item.delete(N('A'));
      }
      if (children.kept.length) {
        item.set(N('Count'), PDFNumber.of(open ? children.visible : -children.visible));
      }
      kept.push(ref);
      visible += 1 + (open ? children.visible : 0);
    }
    kept.forEach((ref, i) => {
      const item = context.lookup(ref, PDFDict);
      item.set(N('Parent'), parentRef);
      const before = kept[i - 1];
      const after = kept[i + 1];
      if (before) item.set(N('Prev'), before);
      else item.delete(N('Prev'));
      if (after) item.set(N('Next'), after);
      else item.delete(N('Next'));
    });
    const first = kept[0];
    if (first) {
      parent.set(N('First'), first);
      parent.set(N('Last'), kept[kept.length - 1]!);
    } else {
      for (const key of ['First', 'Last', 'Count']) parent.delete(N(key));
    }
    return { kept, visible };
  };

  const { kept, visible } = visit(root, catalog.get(N('Outlines'))!);
  if (kept.length) root.set(N('Count'), PDFNumber.of(visible));
  else catalog.delete(N('Outlines'));
};

const pruneStructure = (context: PDFContext, root: PDFDict, dropped: Set<PDFObject>): void => {
  const seen = new Set<PDFDict>();
  /** Elements that lost something below them */
  const cut = new Set<PDFObject | undefined>();
  /** Their spoken text, descriptions and titles may quote what is gone. */
  const forget = (dict: PDFDict): void => {
    cut.add(dict);
    for (const key of ['ActualText', 'Alt', 'E', 'T', 'A']) dict.delete(N(key));
  };

  const keep = (value: PDFObject, inherited: PDFObject | undefined): boolean => {
    const target = context.lookup(value);
    if (target instanceof PDFNumber) return !(inherited && dropped.has(inherited));
    if (!(target instanceof PDFDict)) return false;
    if (seen.has(target)) return true;
    seen.add(target);
    const page = target.get(N('Pg')) ?? inherited;
    const type = nameAt(target, 'Type');
    if (type === 'MCR' || type === 'OBJR') return !(page && dropped.has(page));
    const survived = filterKids(target, page);
    if (survived === undefined && !page) forget(target);
    const alive = survived === undefined ? !(page && dropped.has(page)) : survived;
    if (!alive && value instanceof PDFRef) context.delete(value);
    return alive;
  };

  /** true/false: some/no children survived. undefined: there were none to begin with. */
  const filterKids = (dict: PDFDict, page: PDFObject | undefined): boolean | undefined => {
    const raw = dict.get(N('K'));
    if (!raw) return undefined;
    const list = context.lookup(raw);
    if (!(list instanceof PDFArray)) {
      const alive = keep(raw, page);
      if (!alive) dict.delete(N('K'));
      if (!alive || cut.has(list)) forget(dict);
      return alive;
    }
    const items = list.asArray();
    if (items.length === 0) return undefined;
    const alive = items.filter((item) => keep(item, page));
    const replacement = PDFArray.withContext(context);
    for (const item of alive) replacement.push(item);
    dict.set(N('K'), replacement);
    if (alive.length < items.length || alive.some((item) => cut.has(context.lookup(item)))) forget(dict);
    return alive.length > 0;
  };

  filterKids(root, undefined);
};

export const pruneDroppedPages = (doc: PDFDocument, dropped: PageNode[]): void => {
  const { context, catalog } = doc;
  const refs = new Set<PDFObject>(dropped.map((p) => p.ref));
  pruneFields(doc, dropped);
  pruneOutline(doc, refs);
  const structure = dictAt(catalog, 'StructTreeRoot');
  if (structure) {
    try {
      pruneStructure(context, structure, refs);
    } catch {
      // Damaged tags could still hold text from deleted pages, so drop them all.
      catalog.delete(N('StructTreeRoot'));
      catalog.delete(N('MarkInfo'));
    }
  }
  for (const { ref } of dropped) context.delete(ref);
};
