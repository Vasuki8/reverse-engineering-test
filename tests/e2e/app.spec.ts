import { PDFDocument, PDFName, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';
import { makePdf, open, qpdfCheck, texts } from '../unit/helpers';
import { expect, test } from './app';

/** A 16x16 red square */
const JP2 =
  'AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAEAAAABAAAwcHAAAAAAAPY29scgEAAAAAABAAAACtanAyY/9P/1EALwAAAAAAEAAAABAAAAAAAAAAAAAAABAAAAAQAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAAQEBAAB/1wAEEBASEhQSEhQSEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAAKQAB/5PPtAgET8+0CAifz7QIBcmAgICAgICAgICAgID/2Q==';

const simple = async (label: string, count: number): Promise<Uint8Array> => (await makePdf(label, count)).save();

const form = async (): Promise<Uint8Array> => {
  const doc = await makePdf('Form', 2);
  const fields = doc.getForm();
  const page = doc.getPage(0);
  fields.createTextField('name').addToPage(page, { x: 50, y: 300, width: 200, height: 24 });
  fields.createCheckBox('agree').addToPage(page, { x: 50, y: 260, width: 18, height: 18 });
  const color = fields.createDropdown('color');
  color.setOptions(['Red', 'Green', 'Blue']);
  color.addToPage(page, { x: 50, y: 210, width: 120, height: 24 });
  const size = fields.createRadioGroup('size');
  size.addOptionToPage('small', page, { x: 50, y: 170, width: 16, height: 16 });
  size.addOptionToPage('large', page, { x: 90, y: 170, width: 16, height: 16 });
  return doc.save();
};

const protect = async (options: Parameters<PDFDocument['encrypt']>[0]): Promise<Uint8Array> => {
  const doc = await makePdf('Secret', 2);
  doc.encrypt(options);
  return doc.save();
};

const subtypes = async (bytes: Uint8Array, page = 1): Promise<string[]> => {
  const pdf = await open(bytes);
  return (await (await pdf.getPage(page)).getAnnotations()).map((a: { subtype: string }) => a.subtype);
};

test('opens a document and shows its pages', async ({ app, page }) => {
  await expect(page.getByText('Nothing is uploaded')).toBeVisible();
  await app.open('three.pdf', await simple('A', 3));
  await expect(page.locator('#thumbs li')).toHaveCount(3);
  await expect(page.locator('#page-total')).toHaveText('of 3');
  await expect(app.sheet(1).locator('.textLayer')).toContainText('A page 1');
  await page.locator('#page-number').fill('3');
  await page.keyboard.press('Enter');
  await expect(app.thumb(3)).toHaveAttribute('aria-current');
  await expect(page).toHaveTitle('three.pdf – YouKeepPDF');
});

test('the page is not allowed to contact anything', async ({ app, page }) => {
  const outcome = await page.evaluate(async () => {
    const tries = {
      fetch: () => fetch('https://example.com/').then(() => 'sent'),
      beacon: async () => (navigator.sendBeacon('https://example.com/', 'x') ? 'queued' : 'refused'),
      socket: () => new Promise((ok, no) => Object.assign(new WebSocket('wss://example.com/'), { onopen: () => ok('sent'), onerror: no })),
      image: () => new Promise((ok, no) => Object.assign(new Image(), { onload: () => ok('sent'), onerror: no, src: 'https://example.com/x.png' })),
    };
    const blocked: string[] = [];
    document.addEventListener('securitypolicyviolation', (e) => blocked.push(e.effectiveDirective));
    const results: Record<string, unknown> = {};
    for (const [name, attempt] of Object.entries(tries)) results[name] = await attempt().catch(() => 'blocked');
    await new Promise((r) => setTimeout(r, 100));
    return { results, blocked };
  });
  // The page and the web server each block these, so a browser may report them twice.
  expect([...new Set(outcome.blocked)].sort()).toEqual(['connect-src', 'img-src']);
  expect(outcome.results).toMatchObject({ fetch: 'blocked', socket: 'blocked', image: 'blocked' });
  // The refusals above are logged as errors, and the picture as an attempt.
  app.problems.length = 0;
  app.requests.length = 0;
});

test('marks up text and reopens the marks for editing', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 2));
  await app.tool('Highlight').click();
  const word = (await app.sheet(1).locator('.textLayer span').first().boundingBox())!;
  await page.mouse.move(word.x + 2, word.y + word.height / 2);
  await page.mouse.down();
  await page.mouse.move(word.x + word.width - 2, word.y + word.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(app.sheet(1).locator('.marks.under > *')).toHaveCount(1);
  await expect(page.locator('#doc-state')).toContainText('Edited');

  await app.press('Control+z');
  await expect(app.sheet(1).locator('.marks.under > *')).toHaveCount(0);
  await expect(page.locator('#doc-state')).toBeEmpty();
  await app.press('Control+y');
  await expect(app.sheet(1).locator('.marks.under > *')).toHaveCount(1);

  await app.save();
  const saved = await app.read('a.pdf');
  qpdfCheck(saved);
  expect(await subtypes(saved)).toEqual(['Highlight']);

  await app.choose('a.pdf');
  await app.press('Control+o');
  await app.ready();
  await expect(app.sheet(1).locator('.marks.under > *')).toHaveCount(1);
  await page.keyboard.press('v');
  await page.mouse.click(word.x + 10, word.y + word.height / 2);
  await page.keyboard.press('Delete');
  await expect(app.sheet(1).locator('.marks.under > *')).toHaveCount(0);
  await app.save();
  expect(await subtypes(await app.read('a.pdf'))).toEqual([]);
});

test('draws shapes, lines, ink, text and comments', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 1));
  await app.shape('Rectangle');
  await app.drag(1, [0.1, 0.3], [0.3, 0.4]);
  await page.keyboard.press('Escape');
  await app.shape('Ellipse');
  await app.drag(1, [0.4, 0.3], [0.6, 0.4]);
  await page.keyboard.press('Escape');
  await app.shape('Arrow');
  await app.drag(1, [0.7, 0.3], [0.9, 0.4]);
  await page.keyboard.press('Escape');
  await app.tool('Draw').click();
  await app.drag(1, [0.1, 0.45], [0.3, 0.5]);
  await app.tool('Add text').click();
  await app.click(1, [0.4, 0.45]);
  await page.keyboard.type('Paid in full – नमस्ते');
  await page.keyboard.press('Escape');
  await app.tool('Comment').click();
  await app.click(1, [0.85, 0.1]);
  await page.keyboard.type('Please check');
  await page.locator('.note-editor').getByRole('button', { name: /done|save|close/i }).click();
  await app.save();
  const saved = await app.read('a.pdf');
  qpdfCheck(saved);
  expect((await subtypes(saved)).sort()).toEqual(['Circle', 'FreeText', 'Ink', 'Line', 'Popup', 'Square', 'Text'].filter((t) => t !== 'Popup'));
  const notes = await (await (await open(saved)).getPage(1)).getAnnotations();
  expect(notes.find((a: { subtype: string }) => a.subtype === 'Text').contentsObj.str).toBe('Please check');
});

test('moves and resizes an annotation', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 1));
  await app.shape('Rectangle');
  await app.drag(1, [0.2, 0.3], [0.4, 0.4]);
  await page.keyboard.press('v');
  const shape = app.sheet(1).locator('.marks.over > *').first();
  const before = (await shape.boundingBox())!;
  await app.drag(1, [0.2, 0.35], [0.3, 0.45]);
  await expect.poll(async () => (await shape.boundingBox())!.x).toBeGreaterThan(before.x + 40);
  const moved = (await shape.boundingBox())!;
  expect(moved.width).toBeCloseTo(before.width, 0);
  const corner = (await page.locator('.handle[data-handle="se"]').boundingBox())!;
  await page.mouse.move(corner.x + 5, corner.y + 5);
  await page.mouse.down();
  await page.mouse.move(corner.x + 65, corner.y + 45, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await shape.boundingBox())!.width).toBeGreaterThan(moved.width + 40);
});

test('fills a form without rewriting the rest of the file', async ({ app, page }) => {
  const original = await form();
  await app.open('form.pdf', original);
  await expect(page.locator('#doc-state')).toBeEmpty();
  await app.sheet(1).locator('input[type=text]').fill('Ada Lovelace');
  await app.sheet(1).locator('input[type=checkbox]').check();
  await app.sheet(1).locator('select').selectOption('Green');
  await app.sheet(1).locator('input[type=radio]').nth(1).check();
  await expect(page.locator('#doc-state')).toContainText('Edited');
  await app.save();
  const saved = await app.read('form.pdf');
  qpdfCheck(saved);
  expect(Buffer.from(saved.subarray(0, original.length)).equals(Buffer.from(original))).toBe(true);
  const fields = (await PDFDocument.load(saved)).getForm();
  expect(fields.getTextField('name').getText()).toBe('Ada Lovelace');
  expect(fields.getCheckBox('agree').isChecked()).toBe(true);
  expect(fields.getDropdown('color').getSelected()).toEqual(['Green']);
  expect(fields.getRadioGroup('size').getSelected()).toBe('large');
});

test('keeps the cursor in a form field while the page is redrawn', async ({ app, page }) => {
  await app.open('form.pdf', await form());
  const field = app.sheet(1).locator('input[type=text]');
  await field.click();
  await page.keyboard.type('Gra');
  const before = await app.sheet(1).locator('canvas').elementHandle();
  await app.press('Control+-');
  await expect.poll(() => before!.evaluate((canvas) => canvas.isConnected)).toBe(false);
  await page.keyboard.type('ce');
  await expect(field).toHaveValue('Grace');
  await expect(field).toBeFocused();
  // The field still lines up with the page after the change of size.
  const [sheet, box] = [(await app.sheet(1).boundingBox())!, (await field.boundingBox())!];
  expect((box.x - sheet.x) / sheet.width).toBeCloseTo(50 / 401, 1);
});

test('keeps typed form values when pages also change', async ({ app, page }) => {
  await app.open('form.pdf', await form());
  await app.sheet(1).locator('input[type=text]').fill('Grace');
  await app.thumb(2).click();
  await page.getByRole('button', { name: 'Delete pages' }).click();
  await expect(page.locator('#thumbs li')).toHaveCount(1);
  await app.save();
  const saved = await app.read('form.pdf');
  qpdfCheck(saved);
  const doc = await PDFDocument.load(saved);
  expect(doc.getPageCount()).toBe(1);
  expect(doc.getForm().getTextField('name').getText()).toBe('Grace');
});

test('signs a page', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 1));
  await page.keyboard.press('s');
  await page.getByRole('tab', { name: 'Type' }).click();
  await page.getByLabel('Your name').fill('Ada Lovelace');
  await page.getByRole('button', { name: 'Place on page' }).click();
  await expect(page.locator('#signature-dialog')).toBeHidden();
  await app.click(1, [0.5, 0.35]);
  await expect(app.sheet(1).locator('.marks.over image')).toHaveCount(1);
  await app.save();
  const saved = await app.read('a.pdf');
  qpdfCheck(saved);
  // Part of the page itself, not something the next reader can drag away.
  expect(await subtypes(saved)).toEqual([]);
  const resources = (await PDFDocument.load(saved)).getPage(0).node.Resources()!;
  expect(resources.has(PDFName.of('XObject'))).toBe(true);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('draws a signature and doesn’t keep it', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 1));
  await app.tool('Sign').click();
  await page.getByRole('button', { name: 'Place on page' }).click();
  await expect(page.locator('#signature-error')).not.toBeEmpty();
  const pad = (await page.locator('#signature-pad').boundingBox())!;
  await page.mouse.move(pad.x + 60, pad.y + 90);
  await page.mouse.down();
  await page.mouse.move(pad.x + 200, pad.y + 40, { steps: 6 });
  await page.mouse.move(pad.x + 320, pad.y + 110, { steps: 6 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Place on page' }).click();
  await app.click(1, [0.5, 0.35]);
  await expect(app.sheet(1).locator('.marks.over image')).toHaveCount(1);
  await app.tool('Sign').click();
  await expect(page.locator('#signature-hint')).toBeVisible();
  // Nothing private may be stored where the pages with ads could read it.
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])).toEqual([0, 0, '']);
});

test('rearranges pages', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 4));
  await app.put('b.pdf', await simple('B', 2));

  await app.thumb(1).click();
  await page.keyboard.press('Alt+ArrowDown'); // 2 1 3 4
  await expect(app.thumb(2)).toHaveAttribute('aria-selected', 'true');
  const from = (await app.thumb(4).boundingBox())!;
  const to = (await app.thumb(1).boundingBox())!;
  await page.mouse.move(from.x + 60, from.y + 60);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 30, { steps: 4 });
  await page.mouse.move(to.x + 60, to.y + 8, { steps: 10 });
  await expect(page.locator('#thumbs')).toHaveAttribute('data-drop');
  await page.mouse.up(); // 4 2 1 3
  await app.thumb(1).click();
  await expect(app.sheet(1).locator('.textLayer')).toContainText('A page 4');

  await app.thumb(2).click();
  await page.keyboard.press('Delete'); // 4 1 3
  await expect(page.locator('#thumbs li')).toHaveCount(3);
  await app.thumb(1).click();
  await page.getByRole('button', { name: 'Rotate pages right' }).click();
  await app.choose('b.pdf');
  await page.getByRole('button', { name: 'Insert pages from other files' }).click(); // 4 B1 B2 1 3
  await expect(page.locator('#thumbs li')).toHaveCount(5);
  await app.thumb(5).click();
  await page.getByRole('button', { name: 'Insert a blank page' }).click(); // 4 B1 B2 1 3 _
  await expect(page.locator('#thumbs li')).toHaveCount(6);

  await app.save();
  const saved = await app.read('a.pdf');
  qpdfCheck(saved);
  expect(await texts(saved)).toEqual(['A page 4', 'B page 1', 'B page 2', 'A page 1', 'A page 3', '']);
  const doc = await PDFDocument.load(saved);
  expect(doc.getPage(0).getRotation().angle).toBe(90);
  for (let i = 0; i < 6; i++) await app.press('Control+z');
  await expect(page.locator('#undo')).toBeDisabled();
  await app.thumb(1).click();
  await expect(app.sheet(1).locator('.textLayer')).toContainText('A page 1');
  await expect(page.locator('#doc-state')).toContainText('Edited');
});

test('drops a page where the pointer is let go, however quickly', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 4));
  // Everything in one go, so that the screen can't refresh between the last move and letting go
  await page.locator('#thumbs').evaluate((list) => {
    list.setPointerCapture = () => {};
    const at = (n: number): DOMRect => list.children[n]!.getBoundingClientRect();
    const send = (type: string, y: number): void => {
      const { left } = at(3);
      list.children[3]!.dispatchEvent(new PointerEvent(type, { clientX: left + 60, clientY: y, pointerId: 5, isPrimary: true, bubbles: true, cancelable: true }));
    };
    send('pointerdown', at(3).top + 60);
    send('pointermove', at(2).top + 8);
    send('pointermove', at(0).top + 8);
    send('pointerup', at(0).top + 8);
  });
  await app.thumb(1).click();
  await expect(app.sheet(1).locator('.textLayer')).toContainText('A page 4');
});

test('deleting a page leaves a selected annotation on another page alone', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 3));
  await app.shape('Rectangle');
  await app.drag(1, [0.2, 0.2], [0.4, 0.3]);
  await expect(page.locator('.selection')).toBeVisible();
  await app.thumb(3).click();
  await page.keyboard.press('Delete');
  await expect(page.locator('#thumbs li')).toHaveCount(2);
  await app.save();
  expect(await subtypes(await app.read('a.pdf'))).toEqual(['Square']);
});

test('saves selected pages and splits into a ZIP file', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 5));
  await app.thumb(2).click();
  await app.thumb(4).click({ modifiers: ['Control'] });
  await expect(page.locator('#selection-note')).toHaveText('2 pages selected');
  await app.menu('Save selected pages');
  await expect(page.locator('#toast')).toContainText('Saved a - pages 2, 4.pdf');
  expect(await texts(await app.read('a - pages 2, 4.pdf'))).toEqual(['A page 2', 'A page 4']);

  await app.menu('Split into');
  await page.getByRole('radio', { name: /These ranges/ }).check();
  await page.getByLabel('Page ranges').fill('1-2, 9');
  await page.getByRole('button', { name: 'Split', exact: true }).click();
  await expect(page.locator('#split-error')).not.toBeEmpty();
  await page.getByLabel('Page ranges').fill('1-2, 5');
  await page.getByRole('button', { name: 'Split', exact: true }).click();
  await expect(page.locator('#toast')).toContainText('Saved 2 PDFs');
  const files = unzipSync(await app.read('a - split.zip'));
  expect(Object.keys(files)).toEqual(['a - 1 (pages 1-2).pdf', 'a - 2 (page 5).pdf']);
  expect(await texts(files['a - 2 (page 5).pdf']!)).toEqual(['A page 5']);
  await expect(page.locator('#doc-state')).toBeEmpty();
});

test('opens a password-protected file and keeps it protected', async ({ app, page }) => {
  await app.put('secret.pdf', await protect({ userPassword: 'open me', ownerPassword: 'boss', permissions: { modifying: true, annotating: true, fillingForms: true, documentAssembly: true, copying: true, printing: 'highResolution' } }));
  await app.choose('secret.pdf');
  await app.press('Control+o');
  await page.locator('#password-input').fill('wrong');
  await page.keyboard.press('Enter');
  await expect(page.locator('#password-error')).toBeVisible();
  await page.locator('#password-input').fill('open me');
  await page.keyboard.press('Enter');
  await app.ready();
  await app.shape('Rectangle');
  await app.drag(1, [0.2, 0.3], [0.4, 0.4]);
  await app.save();
  const saved = await app.read('secret.pdf');
  qpdfCheck(saved, 'open me');
  await expect(open(saved)).rejects.toThrow(/password/i);
  expect(await texts(saved, 'open me')).toEqual(['Secret page 1', 'Secret page 2']);
  // The working copy must still save after a second change.
  await app.shape('Rectangle');
  await app.drag(1, [0.5, 0.3], [0.7, 0.4]);
  await app.save();
  expect(await (await (await open(await app.read('secret.pdf'), 'open me')).getPage(1)).getAnnotations()).toHaveLength(2);
});

test('respects the author’s limits', async ({ app, page }) => {
  await app.open('locked.pdf', await protect({ ownerPassword: 'boss', permissions: { printing: false } }));
  await expect(page.locator('.notice')).toContainText('limited what can be changed');
  await expect(page.getByRole('button', { name: 'Delete pages' })).toBeDisabled();
  await app.tool('Highlight').click();
  await expect(page.locator('#toast')).toContainText('doesn’t allow');
  await app.press('Control+p');
  await expect(page.locator('#toast')).toContainText('doesn’t allow this PDF to be printed');
  await app.sheet(1).locator('.textLayer span').first().dblclick();
  await app.press('Control+c');
  await expect(page.locator('#toast')).toContainText('doesn’t allow text to be copied');
});

test('never silently overwrites or loses work', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 2));
  await app.thumb(1).click();
  await page.keyboard.press('Delete');

  // Changed by another program since it was opened
  await page.evaluate(() => void (window.disk['a.pdf']!.modified = 5000));
  await app.press('Control+s');
  await expect(page.locator('#confirm-title')).toHaveText('This file was changed by another app');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await app.idle();
  expect(await page.evaluate(() => window.disk['a.pdf']!.writes)).toBe(0);

  // Permission refused, so it asks for a new file instead, which is then dismissed
  await page.evaluate(() => {
    window.disk['a.pdf']!.permission = 'denied';
    window.dismissSave = true;
  });
  await app.press('Control+s');
  await app.idle();
  await expect(page.locator('#doc-state')).toContainText('Edited');
  expect(await page.evaluate(() => window.disk['a.pdf']!.writes)).toBe(0);

  // Opening something else asks first
  await app.put('b.pdf', await simple('B', 1));
  await app.choose('b.pdf');
  await app.press('Control+o');
  await expect(page.locator('#confirm-title')).toHaveText('Discard your changes?');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#doc-name')).toHaveText('a.pdf');

  // Save as goes to the new name from then on
  await page.evaluate(() => {
    window.dismissSave = false;
    window.saveName = 'c.pdf';
  });
  await app.press('Control+Shift+S');
  await expect(page.locator('#doc-name')).toHaveText('c.pdf');
  expect(await texts(await app.read('c.pdf'))).toEqual(['A page 2']);
  expect(await texts(await app.read('a.pdf'))).toEqual(['A page 1', 'A page 2']);
});

test('saves a file with no changes byte for byte', async ({ app }) => {
  const original = await form();
  await app.open('form.pdf', original);
  await app.save();
  expect(Buffer.from(await app.read('form.pdf')).equals(Buffer.from(original))).toBe(true);
});

test('finds text across pages', async ({ app, page }) => {
  await app.open('a.pdf', await simple('Apple', 6));
  await app.press('Control+f');
  await page.locator('#find-input').fill('apple page');
  await expect(page.locator('#find-count')).toHaveText(/1 of 6/);
  await page.keyboard.press('Shift+Enter');
  await expect(page.locator('#find-count')).toHaveText(/6 of 6/);
  await expect(app.thumb(6)).toHaveAttribute('aria-current');
  await page.locator('#find-input').fill('pear');
  await expect(page.locator('#find-count')).toHaveText(/no/i);
  await page.keyboard.press('Escape');
  await expect(page.locator('#find-bar')).toBeHidden();
});

test('prints every page at its own size', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 3));
  await page.evaluate(() => {
    window.print = () => {
      const { length } = document.querySelectorAll('#print img');
      document.body.dataset.printed = `${length} ${document.getElementById('print-style')!.textContent}`;
    };
  });
  await app.press('Control+p');
  await expect(page.locator('body')).toHaveAttribute('data-printed', /^3 @page sheet-401x500 \{ size: 401pt 500pt/);
  // Phones read the pages after this point, so they stay until the app is used again.
  await expect(page.locator('#print img')).toHaveCount(3);
  await app.idle();
  await page.keyboard.press('Shift');
  await expect(page.locator('#print img')).toHaveCount(0);
});

test('opens dropped files, and adds them when dropped on the page list', async ({ app, page }) => {
  const drop = async (target: string, name: string, bytes: Uint8Array): Promise<void> => {
    const data = await page.evaluateHandle(
      ([n, b]) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([Uint8Array.from(atob(b!), (c) => c.charCodeAt(0))], n!, { type: 'application/pdf' }));
        return transfer;
      },
      [name, Buffer.from(bytes).toString('base64')],
    );
    await page.dispatchEvent(target, 'dragover', { dataTransfer: data });
    await page.dispatchEvent(target, 'drop', { dataTransfer: data });
  };
  await drop('#welcome', 'a.pdf', await simple('A', 2));
  await expect(page.locator('#doc-name')).toHaveText('a.pdf');
  await app.ready();
  await drop('#thumbs', 'b.pdf', await simple('B', 1));
  await expect(page.locator('#thumbs li')).toHaveCount(3);
  await expect(page.locator('#doc-name')).toHaveText('a.pdf');
});

test('explains files it can’t open and keeps the current one', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 1));
  await app.put('notes.pdf', new TextEncoder().encode('just text'));
  await app.choose('notes.pdf');
  await app.press('Control+o');
  await expect(page.locator('#toast')).toContainText('isn’t a PDF');
  await app.put('broken.pdf', new TextEncoder().encode('%PDF-1.7\nnothing useful'));
  await app.choose('broken.pdf');
  await app.press('Control+o');
  await expect(page.locator('#toast')).toContainText('damaged');
  await expect(page.locator('#doc-name')).toHaveText('a.pdf');
  await expect(app.sheet(1).locator('.textLayer')).toContainText('A page 1');
  app.problems.length = 0; // The failure is also logged.
});

test('falls back to an ordinary download in other browsers', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 2));
  await page.evaluate(() => void Object.assign(window, { showSaveFilePicker: undefined }));
  const download = page.waitForEvent('download');
  await app.press('Control+Shift+S');
  expect((await download).suggestedFilename()).toBe('a.pdf');
  await expect(page.locator('#toast')).toContainText('Downloaded');
});

test('stays quick with a long document', async ({ app, page }) => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 500; i++) doc.addPage([612, 792]).drawText(`Long page ${i}`, { x: 72, y: 700, size: 14, font });
  const started = Date.now();
  await app.open('long.pdf', await doc.save());
  expect(Date.now() - started).toBeLessThan(10_000);
  await page.locator('#page-number').fill('480');
  await page.keyboard.press('Enter');
  await expect(app.sheet(480).locator('.textLayer')).toContainText('Long page 480');
  // Only pages near the window hold a picture.
  expect(await page.locator('#column canvas').count()).toBeLessThan(12);
  await app.thumb(480).click();
  await page.keyboard.press('Delete');
  await expect(page.locator('#thumbs li')).toHaveCount(499);
  await app.save();
});

test('has everything it needs for unusual fonts and pictures built in', async ({ app }) => {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const page = doc.addPage([200, 200]);
  // A Chinese font that is named but not included, which needs a character map
  const font = context.register(
    context.obj({
      Type: 'Font', Subtype: 'Type0', BaseFont: 'STSong-Light', Encoding: 'GBK-EUC-H',
      DescendantFonts: [{ Type: 'Font', Subtype: 'CIDFontType0', BaseFont: 'STSong-Light', CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('GB1'), Supplement: 2 }, DW: 1000 }],
    }),
  );
  // A JPEG 2000 picture, which browsers can't read by themselves
  const picture = context.register(
    context.stream(Buffer.from(JP2, 'base64'), { Type: 'XObject', Subtype: 'Image', Width: 16, Height: 16, Filter: 'JPXDecode' }),
  );
  page.node.set(PDFName.of('Resources'), context.obj({ Font: { F: font }, XObject: { I: picture } }));
  page.node.set(
    PDFName.of('Contents'),
    context.register(context.stream('BT /F 24 Tf 20 150 Td <D6D0CEC4> Tj ET q 100 0 0 100 50 20 cm /I Do Q')),
  );
  await app.open('unusual.pdf', await doc.save());
  await expect(app.sheet(1).locator('.textLayer')).toContainText('中文');
  const color = await app.sheet(1).locator('canvas').evaluate((canvas: HTMLCanvasElement) =>
    [...canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height * 0.65, 1, 1).data],
  );
  expect(color[0]).toBeGreaterThan(190);
  expect(color[1]).toBeLessThan(45);
});
