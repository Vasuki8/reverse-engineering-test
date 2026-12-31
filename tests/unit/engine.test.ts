import { PDFDocument, PDFName, PDFString, type PDFRef } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { buildPdf, picturesToPdf } from '../../src/engine/build';
import { MARK_KEY } from '../../src/engine/draw';
import { inspectPdf, parseMark } from '../../src/engine/inspect';
import { chunkPages, parseRanges } from '../../src/engine/ranges';
import { encodeWinAnsi } from '../../src/engine/winansi';
import { addOutline, decompress, input, makePdf, oneOfEach, open, page, qpdfCheck, RED_PNG, texts } from './helpers';

describe('pages', () => {
  it('reorders, deletes, duplicates and adds blank pages', async () => {
    const bytes = await (await makePdf('A', 4)).save();
    const out = await buildPdf(
      input(bytes, [
        page('main', 3),
        page('main', 0),
        { id: 'blank', source: null, size: { w: 300, h: 200 }, rotation: 0, marks: [] },
        page('main', 0),
      ]),
    );
    qpdfCheck(out);
    expect(await texts(out)).toEqual(['A page 4', 'A page 1', '', 'A page 1']);
    const pdf = await open(out);
    expect((await pdf.getPage(1)).view).toEqual([0, 0, 404, 500]);
    expect((await pdf.getPage(3)).view).toEqual([0, 0, 300, 200]);
  });

  it('merges another file at any position', async () => {
    const a = await (await makePdf('A', 2)).save();
    const b = await (await makePdf('B', 3)).save();
    const out = await buildPdf({
      sources: [{ id: 'main', bytes: a }, { id: 'b', bytes: b }],
      pages: [page('main', 0), page('b', 2), page('b', 0), page('main', 1)],
      rasters: {},
    });
    qpdfCheck(out);
    expect(await texts(out)).toEqual(['A page 1', 'B page 3', 'B page 1', 'A page 2']);
  });

  it('adds rotation on top of the page’s own', async () => {
    const doc = await makePdf('A', 2);
    doc.getPage(0).node.set(PDFName.of('Rotate'), doc.context.obj(270));
    const out = await buildPdf(input(await doc.save(), [page('main', 0, { rotation: 180 }), page('main', 1, { rotation: 90 })]));
    const pdf = await open(out);
    expect((await pdf.getPage(1)).rotate).toBe(90);
    expect((await pdf.getPage(2)).rotate).toBe(90);
  });

  it('keeps settings that pages inherit from their parent', async () => {
    const doc = await makePdf('A', 2);
    const tree = doc.catalog.Pages();
    for (const p of doc.getPages()) p.node.delete(PDFName.of('MediaBox'));
    tree.set(PDFName.of('MediaBox'), doc.context.obj([0, 0, 321, 654]));
    tree.set(PDFName.of('Rotate'), doc.context.obj(90));
    const out = await buildPdf(input(await doc.save(), [page('main', 1), page('main', 0)]));
    const first = await (await open(out)).getPage(1);
    expect(first.view).toEqual([0, 0, 321, 654]);
    expect(first.rotate).toBe(90);
  });

  it('does not leave deleted pages or their bookmarks in the file', async () => {
    const doc = await makePdf('Secret', 3);
    addOutline(doc, [
      { title: 'Keep one', page: 0 },
      { title: 'Hidden chapter', page: 1 },
      { title: 'Keep three', page: 2 },
    ]);
    const before = await doc.save();
    expect(decompress(before)).toContain('Secret page 2');

    const out = await buildPdf(input(before, [page('main', 0), page('main', 2)]));
    qpdfCheck(out);
    expect(decompress(out)).not.toContain('Secret page 2');
    expect(decompress(out)).toContain('Secret page 3');
    const outline = await (await open(out)).getOutline();
    expect(outline.map((o) => o.title)).toEqual(['Keep one', 'Keep three']);
  });
});

const formPdf = async (): Promise<Uint8Array> => {
  const doc = await makePdf('Form', 2);
  const form = doc.getForm();
  const name = form.createTextField('person.name');
  name.setText('Asha');
  name.addToPage(doc.getPage(0), { x: 50, y: 300, width: 150, height: 24 });
  const city = form.createTextField('person.city');
  city.setText('Surat');
  city.addToPage(doc.getPage(1), { x: 50, y: 300, width: 150, height: 24 });
  const agree = form.createCheckBox('agree');
  agree.addToPage(doc.getPage(1), { x: 50, y: 250, width: 16, height: 16 });
  agree.check();
  return doc.save();
};

describe('forms', () => {
  it('keeps fields on kept pages and removes those on deleted ones', async () => {
    const out = await buildPdf(input(await formPdf(), [page('main', 1)]));
    qpdfCheck(out);
    const fields = (await PDFDocument.load(out)).getForm().getFields().map((f) => f.getName());
    expect(fields).toEqual(['person.city', 'agree']);
    expect(decompress(out)).not.toMatch(/Asha|41736861|0041007300680061/i);
  });

  it('bakes field values into merged and duplicated pages', async () => {
    const main = await (await makePdf('A', 1)).save();
    const out = await buildPdf({
      sources: [{ id: 'main', bytes: main }, { id: 'form', bytes: await formPdf() }],
      pages: [page('main', 0), page('form', 1)],
      rasters: {},
    });
    qpdfCheck(out);
    expect((await texts(out))[1]).toContain('Surat');
    expect(await (await (await open(out)).getPage(2)).getAnnotations()).toEqual([]);
  });

  it('leaves the original fillable when a form page is duplicated', async () => {
    const out = await buildPdf(input(await formPdf(), [page('main', 0), page('main', 0), page('main', 1)]));
    qpdfCheck(out);
    const pdf = await open(out);
    expect(await (await pdf.getPage(1)).getAnnotations()).toHaveLength(1);
    expect(await (await pdf.getPage(2)).getAnnotations()).toHaveLength(0);
    expect((await texts(out))[1]).toContain('Asha');
  });
});

describe('marks', () => {
  it('writes standard annotations other apps understand', async () => {
    const bytes = await (await makePdf('A', 1)).save();
    const out = await buildPdf(input(bytes, [page('main', 0, { marks: oneOfEach })]));
    qpdfCheck(out);
    const list = await (await (await open(out)).getPage(1)).getAnnotations();
    expect(list.map((a) => a.subtype)).toEqual([
      'Highlight', 'Underline', 'StrikeOut', 'Ink', 'Square', 'Circle', 'Line', 'Line', 'FreeText', 'Text',
    ]);
    expect(list.every((a) => a.hasAppearance)).toBe(true);
    expect(list.at(-1).contentsObj.str).toBe('Check this ✓ हिन्दी');
  });

  it('reopens its own marks as editable, without leaving a copy behind', async () => {
    const bytes = await (await makePdf('A', 1)).save();
    const saved = await buildPdf(input(bytes, [page('main', 0, { marks: oneOfEach })]));
    const { marks, bytes: stripped } = await inspectPdf(saved);
    const plain = (m: object) => ({ ...m, id: '' });
    expect(marks[0]!.map(plain)).toEqual(oneOfEach.map(plain));
    expect(await (await (await open(stripped)).getPage(1)).getAnnotations()).toEqual([]);

    const again = await buildPdf(input(stripped, [page('main', 0, { marks: marks[0]! })]));
    expect(await (await (await open(again)).getPage(1)).getAnnotations()).toHaveLength(oneOfEach.length);
  });

  it('leaves a mark alone if another app has since changed it', async () => {
    const bytes = await (await makePdf('A', 1)).save();
    const saved = await buildPdf(input(bytes, [page('main', 0, { marks: [oneOfEach[4]!] })]));
    const doc = await PDFDocument.load(saved);
    const annot = doc.getPage(0).node.Annots()!.lookup(0) as unknown as { set(k: PDFName, v: unknown): void };
    annot.set(PDFName.of('Rect'), doc.context.obj([10, 10, 50, 50]));
    const edited = await doc.save();
    const result = await inspectPdf(edited);
    expect(result.marks).toEqual({});
    expect(result.bytes).toBe(edited);
  });

  it('bakes signatures into the page', async () => {
    const bytes = await (await makePdf('A', 1)).save();
    const out = await buildPdf(
      input(bytes, [
        page('main', 0, {
          marks: [{ id: 's', type: 'image', color: '#000000', src: RED_PNG, rot: 90, rect: { x: 50, y: 50, w: 40, h: 120 } }],
        }),
      ]),
    );
    qpdfCheck(out);
    expect(await (await (await open(out)).getPage(1)).getAnnotations()).toEqual([]);
    expect(decompress(out)).toMatch(/\/Subtype \/Image/);
    expect(await texts(out)).toEqual(['A page 1']);
  });

  it('stores a picture once, however many pages use it', async () => {
    const bytes = await (await makePdf('A', 3)).save();
    const mark = { id: 'w', type: 'image', color: '#000000', src: RED_PNG, rot: 0, rect: { x: 0, y: 0, w: 400, h: 500 }, watermark: true } as const;
    const out = await buildPdf(input(bytes, [0, 1, 2].map((i) => page('main', i, { marks: [mark] }))));
    qpdfCheck(out);
    expect(decompress(out).match(/\/Subtype \/Image/g)).toHaveLength(1);
  });

  it('refuses to save an area that was only covered, not removed', async () => {
    const bytes = await (await makePdf('A', 1)).save();
    const marks = [{ id: 'r', type: 'redact', color: '#000000', rect: { x: 40, y: 390, w: 200, h: 40 } }] as const;
    await expect(buildPdf(input(bytes, [page('main', 0, { marks: [...marks] })]))).rejects.toThrow(/not applied/);
  });

  it('leaves no trace of a page that was replaced by a picture', async () => {
    const doc = await makePdf('Hush', 3);
    doc.setTitle('Hush page 2');
    await doc.attach(new TextEncoder().encode('Hush page 2'), 'hush.txt', { mimeType: 'text/plain' });
    addOutline(doc, [{ title: 'Open one', page: 0 }, { title: 'Hush title', page: 1 }]);
    const field = doc.getForm().createTextField('hush-field');
    field.setText('hush-value');
    field.addToPage(doc.getPage(1), { x: 50, y: 300, width: 200, height: 24 });
    const secrets = ['Hush page 2', 'Hush title', 'hush-value', 'hush-field', 'hush.txt'];
    const hex = (text: string, digits: number): string =>
      [...text].map((c) => c.charCodeAt(0).toString(16).padStart(digits, '0')).join('');
    const found = (raw: string): string[] => {
      const lower = raw.toLowerCase();
      return secrets.filter((s) => [s.toLowerCase(), hex(s, 2), hex(s, 4)].some((form) => lower.includes(form)));
    };
    // First show that the search would find every one of them.
    expect(found(decompress(await doc.save()))).toEqual(secrets);

    const picture = { id: 'p', type: 'image', color: '#000000', src: RED_PNG, rot: 0, rect: { x: 0, y: 0, w: 402, h: 500 } } as const;
    const out = await buildPdf(
      input(
        await doc.save(),
        [page('main', 0), { id: 'x', source: null, size: { w: 402, h: 500 }, rotation: 0, marks: [picture] }, page('main', 2)],
        { scrub: true },
      ),
    );
    qpdfCheck(out);
    expect(await texts(out)).toEqual(['Hush page 1', '', 'Hush page 3']);
    const raw = decompress(out);
    expect(found(raw)).toEqual([]);
    expect(raw).not.toMatch(/EmbeddedFile|\/Info /);
    expect(raw.toLowerCase()).toContain(hex('Open one', 4));
  });

  it('leaves no trace in the less obvious places', async () => {
    const doc = await makePdf('Shown', 3);
    const { context, catalog } = doc;
    const N = PDFName.of;
    const text = (value: string): PDFString => PDFString.of(value);
    const [one, two, three] = doc.getPages().map((p) => p.ref);
    // One list of resources for every page, as scanners and some print drivers write it.
    const shared = context.nextRef();
    const form = (content: string, extra = {}): PDFRef =>
      context.register(context.stream(content, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 50, 50], Resources: shared, ...extra }));
    const metadata = context.register(context.stream('leak-metadata', { Type: 'Metadata', Subtype: 'XML' }));
    context.assign(
      shared,
      context.obj({
        Font: { F1: { Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' } },
        XObject: { Logo: form('0 0 5 5 re f /Inner#31 Do', { Metadata: metadata }), Inner1: form('1 1 2 2 re f % fine-inner'), Scan: form('(leak-scan) Tj') },
      }),
    );
    doc.getPages().forEach((p, i) => {
      p.node.set(N('Resources'), shared);
      p.node.set(N('Contents'), context.register(context.stream(`BT /F1 12 Tf 50 400 Td (${i === 1 ? 'leak-text' : `fine-${i}`}) Tj ET ${i === 1 ? '/Scan Do' : '/Logo Do'}`)));
    });
    doc.getPage(0).node.set(N('PieceInfo'), context.obj({ App: { Private: text('leak-private') } }));
    // A tagged paragraph that runs from page 1 to page 2, and one that is only on page 3
    const words = (page: unknown, id: number) => ({ Type: 'MCR', Pg: page, MCID: id });
    const element = (value: object): PDFRef => context.register(context.obj(value as never));
    const crossing = element({ Type: 'StructElem', S: 'P', ActualText: text('leak-actual'), K: [words(one, 0), words(two, 0)] });
    const section = element({ Type: 'StructElem', S: 'Sect', Alt: text('leak-alt'), K: [crossing] });
    const other = element({ Type: 'StructElem', S: 'P', ActualText: text('fine-actual'), K: [words(three, 0)] });
    const loose = element({ Type: 'StructElem', S: 'Figure', Alt: text('leak-loose') });
    catalog.set(N('StructTreeRoot'), element({ Type: 'StructTreeRoot', K: [section, other, loose] }));
    const link = (dest: string) => ({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], Dest: text(dest) });
    doc.getPage(0).node.set(N('Annots'), context.obj([link('fine-dest'), link('leak-dest')] as never));
    catalog.set(N('Names'), context.obj({ Dests: { Names: [text('fine-dest'), [three, 'Fit'], text('leak-dest'), [two, 'Fit']] } } as never));
    catalog.set(N('OpenAction'), context.obj({ S: 'JavaScript', JS: text('leak-script') }));
    catalog.set(N('Threads'), context.obj([{ I: { Title: text('leak-thread') } }] as never));
    const bytes = await doc.save();
    const found = (raw: string): string[] => [...new Set(raw.match(/(?:leak|fine)-\w+/g))].sort();
    const before = found(decompress(bytes));
    expect(before.filter((s) => s.startsWith('leak'))).toEqual(
      ['actual', 'alt', 'dest', 'loose', 'metadata', 'private', 'scan', 'script', 'text', 'thread'].map((s) => `leak-${s}`),
    );
    const picture = { id: 'p', type: 'image', color: '#000000', src: RED_PNG, rot: 0, rect: { x: 0, y: 0, w: 402, h: 500 } } as const;
    const covered = { id: 'x', source: null, size: { w: 402, h: 500 }, rotation: 0, marks: [picture] } as const;
    const out = await buildPdf(input(bytes, [page('main', 0), { ...covered, marks: [...covered.marks] }, page('main', 2)], { scrub: true }));
    qpdfCheck(out);
    expect(found(decompress(out))).toEqual(before.filter((s) => s.startsWith('fine')));
    expect(await texts(out)).toEqual(['fine-0', '', 'fine-2']);
    // The same when the page comes from another file.
    const merged = await buildPdf({
      sources: [{ id: 'main', bytes: await (await makePdf('A', 1)).save() }, { id: 'b', bytes }],
      pages: [page('main', 0), page('b', 0), { ...covered, marks: [...covered.marks] }],
      rasters: {},
      scrub: true,
    });
    expect(found(decompress(merged)).filter((s) => s.startsWith('leak'))).toEqual([]);
    expect(await texts(merged)).toEqual(['A page 1', 'fine-0', '']);
  });

  it('keeps the fonts of an added page when a picture is placed on it', async () => {
    const doc = await makePdf('B', 2);
    const { context } = doc;
    // A list of resources kept apart from the page, as most apps write it
    const fonts = context.register(context.obj({ Font: { F9: { Type: 'Font', Subtype: 'Type1', BaseFont: 'Courier' } } }));
    const added = doc.getPage(1).node;
    added.set(PDFName.of('Resources'), fonts);
    added.set(PDFName.of('Contents'), context.register(context.stream('BT /F9 12 Tf 50 400 Td (Still here) Tj ET')));
    const picture = { id: 'p', type: 'image', color: '#000000', src: RED_PNG, rot: 0, rect: { x: 0, y: 0, w: 40, h: 40 } } as const;
    const out = await buildPdf({
      sources: [{ id: 'main', bytes: await (await makePdf('A', 5)).save() }, { id: 'b', bytes: await doc.save() }],
      pages: [page('main', 0), page('b', 1, { marks: [picture] })],
      rasters: {},
    });
    qpdfCheck(out);
    const resources = (await PDFDocument.load(out)).getPage(1).node.Resources()!;
    expect(resources.lookup(PDFName.of('Font'))!.toString()).toContain('Courier');
    expect(resources.lookup(PDFName.of('XObject'))).toBeDefined();
  });

  it('turns pictures into pages', async () => {
    const out = await picturesToPdf([{ src: RED_PNG, w: 400, h: 200 }, { src: RED_PNG, w: 3000, h: 4000 }]);
    qpdfCheck(out);
    const doc = await PDFDocument.load(out);
    expect(doc.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())])).toEqual([[300, 150], [632, 842]]);
    await expect(picturesToPdf([{ src: 'data:image/svg+xml;base64,PHN2Zy8+', w: 1, h: 1 }])).rejects.toThrow(/PNG or JPEG/);
  });

  it('rejects malformed marks from untrusted files', () => {
    const ok = { type: 'rect', color: '#112233', width: 2, rect: { x: 1, y: 1, w: 5, h: 5 } };
    expect(parseMark(JSON.stringify(ok))).toMatchObject(ok);
    for (const bad of [
      '{',
      'null',
      '[]',
      JSON.stringify({ ...ok, color: 'red;background:url(x)' }),
      JSON.stringify({ ...ok, width: 1e9 }),
      JSON.stringify({ ...ok, rect: { x: 1, y: 1, w: null, h: 5 } }),
      JSON.stringify({ ...ok, type: 'image', png: 'data:image/png;base64,AAAA', rot: 0 }),
      JSON.stringify({ ...ok, type: 'ink', strokes: [[{ x: 'a', y: 1 }]] }),
    ]) {
      expect(parseMark(bad)).toBeNull();
    }
    expect(MARK_KEY).toBe('PagewrightMark');
  });
});

describe('protected files', () => {
  const all = { annotate: true, fill: true, assemble: true, print: true, copy: true };
  const protectedPdf = async (userPassword: string, permissions = {}): Promise<Uint8Array> => {
    const doc = await makePdf('Locked', 2);
    doc.encrypt({ userPassword, ownerPassword: 'owner-secret', permissions });
    return doc.save();
  };

  it('keeps the password on the saved copy', async () => {
    const bytes = await protectedPdf('letmein');
    const out = await buildPdf({
      sources: [{ id: 'main', bytes, password: 'letmein' }],
      pages: [page('main', 1, { marks: [oneOfEach[4]!] })],
      rasters: {},
      protect: { password: 'letmein', permissions: all },
    });
    qpdfCheck(out, 'letmein');
    await expect(open(out)).rejects.toThrow(/password/i);
    expect(await texts(out, 'letmein')).toEqual(['Locked page 2']);
  });

  it('keeps the author’s limits on a file that opens without a password', async () => {
    const bytes = await protectedPdf('', { annotating: true });
    const out = await buildPdf({
      ...input(bytes, [page('main', 0, { marks: [oneOfEach[4]!] }), page('main', 1)]),
      protect: { password: '', permissions: { ...all, assemble: false, copy: false, fill: false, print: false } },
    });
    qpdfCheck(out);
    const limits = await (await open(out)).getPermissions();
    expect(limits).toContain(32); // annotate
    expect(limits).not.toContain(8); // modify
    expect(limits).not.toContain(16); // copy
  });
});

describe('text helpers', () => {
  it('encodes Western text and declines the rest', () => {
    expect(encodeWinAnsi('€5 – “ok”')).toEqual(Uint8Array.from([0x80, 0x35, 0x20, 0x96, 0x20, 0x93, 0x6f, 0x6b, 0x94]));
    expect(encodeWinAnsi('नमस्ते')).toBeNull();
    expect(encodeWinAnsi('→')).toBeNull();
  });

  it('parses page ranges', () => {
    expect(parseRanges('1-3, 5', 6)).toEqual([[0, 1, 2], [4]]);
    expect(parseRanges('4-', 6)).toEqual([[3, 4, 5]]);
    for (const bad of ['', '0', '7', '3-1', 'x', '-', '2-9']) expect(() => parseRanges(bad, 6)).toThrow();
    expect(chunkPages(5, 2)).toEqual([[0, 1], [2, 3], [4]]);
    expect(() => chunkPages(5, 0)).toThrow();
  });
});

