import { PDFDocument, PDFHexString, PDFName, degrees } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { addOutline, decompress, makePdf, open, qpdfCheck, texts } from '../unit/helpers';
import { expect, test, type App } from './app';

const simple = async (label: string, count: number): Promise<Uint8Array> => (await makePdf(label, count)).save();

/** A plain picture in one color */
const picture = async (page: Page, w: number, h: number, color: string, type = 'image/png'): Promise<Uint8Array> =>
  Uint8Array.from(
    Buffer.from(
      await page.evaluate(
        ([width, height, fill, mime]) => {
          const canvas = Object.assign(document.createElement('canvas'), { width, height });
          const c = canvas.getContext('2d')!;
          c.fillStyle = fill as string;
          c.fillRect(0, 0, canvas.width, canvas.height);
          return canvas.toDataURL(mime as string).split(',')[1]!;
        },
        [w, h, color, type],
      ),
      'base64',
    ),
  );

/** Size and some colors of a picture file, read by the browser */
const look = (page: Page, bytes: Uint8Array, points: [number, number][]): Promise<{ size: number[]; colors: number[][] }> =>
  page.evaluate(
    async ([data, at]) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data as string), (c) => c.charCodeAt(0))]));
      const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      c.drawImage(bitmap, 0, 0);
      return {
        size: [bitmap.width, bitmap.height],
        colors: (at as [number, number][]).map(([x, y]) => [...c.getImageData(x * bitmap.width, y * bitmap.height, 1, 1).data].slice(0, 3)),
      };
    },
    [Buffer.from(bytes).toString('base64'), points] as const,
  );

const pictures = async (app: App, page: Page, type: string, dpi: string, file: string): Promise<void> => {
  await app.menu('Save pages as pictures');
  await page.locator('#pictures-dialog select[name=type]').selectOption(type);
  await page.locator('#pictures-dialog select[name=dpi]').selectOption(dpi);
  await page.getByRole('button', { name: 'Save pictures' }).click();
  // The app isn't busy yet in the moment the window closes, so wait for the file itself.
  await expect.poll(() => page.evaluate((name) => window.disk[name]?.writes ?? 0, file)).toBe(1);
  await app.idle();
};

test('combines PDFs and pictures into a new file, leaving the originals alone', async ({ app, page }) => {
  await app.put('a.pdf', await simple('A', 2));
  await app.put('photo.jpg', await picture(page, 800, 400, '#cc2200', 'image/jpeg'));
  await app.put('b.pdf', await simple('B', 1));
  await app.choose('a.pdf', 'photo.jpg', 'b.pdf');
  await page.getByRole('button', { name: 'Combine files' }).click();
  await app.ready();
  await expect(page.locator('#doc-name')).toHaveText('Combined.pdf');
  await expect(page.locator('#doc-state')).toContainText('Edited');
  await expect(page.locator('#undo')).toBeDisabled();
  await app.save();
  expect(await page.evaluate(() => window.disk['a.pdf']!.writes)).toBe(0);
  const saved = await app.read('Combined.pdf');
  qpdfCheck(saved);
  expect(await texts(saved)).toEqual(['A page 1', 'A page 2', '', 'B page 1']);
  const { width, height } = (await PDFDocument.load(saved)).getPage(2).getSize();
  expect([width, height]).toEqual([600, 300]);
});

test('turns pictures into a PDF', async ({ app, page }) => {
  await app.put('one.png', await picture(page, 400, 200, '#0044cc'));
  await app.choose('one.png');
  await page.getByRole('button', { name: 'Pictures to PDF' }).click();
  await app.idle();
  await expect(page.locator('#doc-name')).toHaveText('one.pdf');
  await app.save();
  expect((await PDFDocument.load(await app.read('one.pdf'))).getPageCount()).toBe(1);

  await app.put('bad.png', new TextEncoder().encode('not a picture'));
  await app.choose('bad.png');
  await app.press('Control+o');
  await expect(page.locator('#toast')).toContainText('couldn’t be read as a picture');
  await expect(page.locator('#doc-name')).toHaveText('one.pdf');
  await app.idle();
  app.problems.length = 0; // The failure is also logged.
});

test('saves pages as pictures', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 3));
  await pictures(app, page, 'png', '96', 'a - pictures.zip');
  await expect(page.locator('#toast')).toContainText('Saved 3 pictures');
  const files = unzipSync(await app.read('a - pictures.zip'));
  expect(Object.keys(files)).toEqual(['a - page 1.png', 'a - page 2.png', 'a - page 3.png']);
  const second = await look(page, files['a - page 2.png']!, [[0.9, 0.9]]);
  expect(second).toEqual({ size: [536, 667], colors: [[255, 255, 255]] });
  await app.thumb(2).click();
  await pictures(app, page, 'jpg', '150', 'a - page 2.jpg');
  expect((await look(page, await app.read('a - page 2.jpg'), [])).size).toEqual([838, 1042]);
});

test('blacks out text so that it is gone from the saved file', async ({ app, page }) => {
  const doc = await makePdf('Secret', 3);
  doc.setTitle('Secret title');
  // A turned page, to be sure the black area lands where it was drawn
  doc.getPage(1).setRotation(degrees(90));
  const original = await doc.save();
  await app.open('a.pdf', original);
  await page.locator('#page-number').fill('2');
  await page.keyboard.press('Enter');
  const word = app.sheet(2).locator('.textLayer span').first();
  await expect(word).toBeVisible();
  await page.waitForTimeout(600); // smooth scrolling
  const [sheet, box] = [(await app.sheet(2).boundingBox())!, (await word.boundingBox())!];
  const at = (x: number, y: number): [number, number] => [(x - sheet.x) / sheet.width, (y - sheet.y) / sheet.height];
  await app.tool('Comment').click();
  await app.click(2, [0.8, 0.8]);
  await page.keyboard.type('Keep me');
  await page.locator('.note-editor').getByRole('button', { name: 'Done' }).click();
  await app.tool('Black out').click();
  await expect(page.locator('#tool-hint')).toContainText('gone for good');
  // Some browsers scroll a little when a test clicks a button near the edge.
  await word.scrollIntoViewIfNeeded();
  await app.drag(2, at(box.x - 4, box.y - 4), at(box.x + box.width + 4, box.y + box.height + 4));
  await expect(app.sheet(2).locator('.redaction')).toHaveCount(1);
  await expect(app.tool('Black out')).toHaveAttribute('aria-pressed', 'true');

  await app.press('Control+s');
  await expect(page.locator('#confirm-title')).toHaveText('Black out for good?');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await app.idle();
  expect(await page.evaluate(() => window.disk['a.pdf']!.writes)).toBe(0);
  await app.press('Control+s');
  await page.getByRole('button', { name: 'Black out and save' }).click();
  await expect(page.locator('#toast')).toContainText('Saved a.pdf');
  await app.idle();

  const saved = await app.read('a.pdf');
  qpdfCheck(saved);
  expect(await texts(saved)).toEqual(['Secret page 1', '', 'Secret page 3']);
  const raw = decompress(saved);
  const hex = Buffer.from('Secret page 2').toString('hex');
  expect(decompress(original)).toContain('Secret page 2');
  expect(raw.toLowerCase()).not.toContain(hex);
  expect(raw).not.toContain('Secret page 2');
  expect(raw).not.toMatch(/\/Info /);
  const pdf = await open(saved);
  const second = await pdf.getPage(2);
  expect(second.getViewport({ scale: 1 })).toMatchObject({ width: 500, height: 402 });
  const notes = await second.getAnnotations();
  expect(notes.map((a: { subtype: string }) => a.subtype)).toEqual(['Text']);
  expect(notes[0].contentsObj.str).toBe('Keep me');

  // The picture is black exactly there, and the comment is still where it was put.
  await app.choose('a.pdf');
  await app.press('Control+o');
  await expect(page.locator('.redaction')).toHaveCount(0);
  await app.ready();
  await app.thumb(2).click();
  await expect(app.sheet(2).locator('.marks.over > *')).toHaveCount(1);
  await pictures(app, page, 'png', '96', 'a - page 2.png');
  const [cx, cy] = at(box.x + box.width / 2, box.y + box.height / 2);
  const { colors } = await look(page, await app.read('a - page 2.png'), [[cx, cy], [0.5, 0.95]]);
  expect(Math.max(...colors[0]!)).toBeLessThan(12);
  expect(Math.min(...colors[1]!)).toBeGreaterThan(243);
});

test('numbers pages and adds a watermark, and can take both away', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 3));
  const number = async (button: string, start = '1'): Promise<void> => {
    await app.menu('Page numbers', 'insert');
    await page.locator('#numbers-dialog select[name=format]').selectOption('of');
    await page.locator('#numbers-dialog input[name=first]').fill(start);
    await page.getByRole('button', { name: button }).click();
    await expect(page.locator('#numbers-dialog')).toBeHidden();
  };
  await app.menu('Page numbers', 'insert');
  await expect(page.getByRole('button', { name: 'Remove numbers' })).toBeHidden();
  await page.locator('#numbers-dialog input[name=first]').fill('');
  await page.getByRole('button', { name: 'Add numbers' }).click();
  await expect(page.locator('#numbers-dialog .error')).toContainText('whole number');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await number('Add numbers', '7');
  await number('Add numbers');
  await expect(app.sheet(1).locator('.marks.over text')).toHaveText('1 of 3');
  await app.menu('Watermark', 'insert');
  await page.locator('#watermark-dialog input[name=text]').fill('COPY');
  await page.getByRole('button', { name: 'Add watermark' }).click();
  await expect(app.sheet(2).locator('.marks.over image')).toHaveCount(1);
  // A watermark covers the page but must not get in the way of clicks.
  await app.click(1, [0.5, 0.5]);
  await expect(page.locator('.selection')).toHaveCount(0);
  await page.locator('#comments-tab').click();
  await expect(page.locator('#comments-empty')).toBeVisible();
  await app.save();
  const saved = await app.read('a.pdf');
  qpdfCheck(saved);
  const annotations = await (await (await open(saved)).getPage(3)).getAnnotations();
  expect(annotations.map((a: { contentsObj: { str: string } }) => a.contentsObj.str)).toEqual(['3 of 3']);
  const [x1, y1, x2] = annotations[0].rect as number[];
  expect((x1! + x2!) / 2).toBeCloseTo(403 / 2, 0);
  expect(y1).toBeLessThan(30);
  await number('Remove numbers');
  await app.menu('Watermark', 'insert');
  await page.getByRole('button', { name: 'Remove watermark' }).click();
  await expect(app.sheet(1).locator('.marks.over > *')).toHaveCount(0);
});

test('adds a password and takes it away again', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 2));
  await app.menu('Password');
  await page.locator('#protect-password').fill('one');
  await page.locator('#protect-again').fill('two');
  await page.getByRole('button', { name: 'Use this password' }).click();
  await expect(page.locator('#protect-dialog .error')).toContainText('different');
  await page.locator('#protect-again').fill('one');
  await page.getByRole('button', { name: 'Use this password' }).click();
  await expect(page.locator('#doc-state')).toContainText('Edited');
  await app.save();
  const locked = await app.read('a.pdf');
  qpdfCheck(locked, 'one');
  await expect(open(locked)).rejects.toThrow(/password/i);
  expect(await texts(locked, 'one')).toEqual(['A page 1', 'A page 2']);

  await app.choose('a.pdf');
  await app.press('Control+o');
  await page.locator('#password-input').fill('one');
  await page.keyboard.press('Enter');
  await app.ready();
  await app.menu('Password');
  await page.getByRole('button', { name: 'Remove password' }).click();
  await expect(page.locator('#doc-state')).toContainText('Edited');
  await app.save();
  expect(await texts(await app.read('a.pdf'))).toEqual(['A page 1', 'A page 2']);
});

test('ticks boxes and adds a picture', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 1));
  await app.tool('Tick').click();
  await app.click(1, [0.2, 0.2]);
  await app.click(1, [0.2, 0.3]);
  await page.keyboard.press('x');
  await app.click(1, [0.2, 0.4]);
  await expect(app.sheet(1).locator('.marks.over > *')).toHaveCount(3);
  await app.put('logo.png', await picture(page, 300, 150, '#22aa55'));
  await app.choose('logo.png');
  await app.tool('Add a picture').click();
  await expect(app.tool('Add a picture')).toHaveAttribute('aria-pressed', 'true');
  await app.click(1, [0.6, 0.3]);
  await expect(app.sheet(1).locator('.marks.over image')).toHaveCount(1);
  await app.save();
  const saved = await app.read('a.pdf');
  qpdfCheck(saved);
  const annotations = await (await (await open(saved)).getPage(1)).getAnnotations();
  expect(annotations.map((a: { subtype: string }) => a.subtype)).toEqual(['Ink', 'Ink', 'Ink']);
});

test('moves around by contents, links and comments, and finds the way back', async ({ app, page }) => {
  const doc = await makePdf('A', 30);
  addOutline(doc, [{ title: 'Beginning', page: 0 }, { title: 'Halfway there', page: 14 }, { title: 'The end', page: 29 }]);
  // One entry points at a spot halfway down its page.
  const { context } = doc;
  const root = context.lookup(doc.catalog.get(PDFName.of('Outlines'))) as import('@cantoo/pdf-lib').PDFDict;
  const last = context.lookup(root.get(PDFName.of('Last'))) as import('@cantoo/pdf-lib').PDFDict;
  last.set(PDFName.of('Dest'), context.obj([doc.getPage(20).ref, 'XYZ', 0, 250, null] as never));
  expect(last.get(PDFName.of('Title'))).toBeInstanceOf(PDFHexString);
  await app.open('a.pdf', await doc.save());
  await expect(page.locator('#go-back')).toBeDisabled();

  await page.locator('#contents-tab').click();
  await expect(page.locator('#contents li')).toHaveCount(3);
  await page.getByRole('button', { name: 'Halfway there' }).click();
  await expect(page.locator('#page-number')).toHaveValue('15');
  await page.getByRole('button', { name: 'The end' }).click();
  await expect(page.locator('#page-number')).toHaveValue('21');
  const stage = (await page.locator('#stage').boundingBox())!;
  await expect.poll(async () => {
    const sheet = (await app.sheet(21).boundingBox())!;
    return Math.abs(stage.y + 10 - (sheet.y + sheet.height / 2));
  }).toBeLessThan(6);
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(page.locator('#page-number')).toHaveValue('15');
  await page.getByRole('button', { name: 'Back to where you were' }).click();
  await expect(page.locator('#page-number')).toHaveValue('1');
  await expect(page.locator('#go-back')).toBeDisabled();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page.locator('#page-number')).toHaveValue('15');
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.locator('#page-number')).toHaveValue('16');

  await page.waitForTimeout(500); // smooth scrolling
  await app.tool('Comment').click();
  await app.click(16, [0.5, 0.5]);
  await page.keyboard.type('Check this figure');
  await page.locator('.note-editor').getByRole('button', { name: 'Done' }).click();
  await page.locator('#page-number').fill('1');
  await page.keyboard.press('Enter');
  await expect(page.locator('#comments-count')).toHaveText('1');
  // Arrow keys reach the tabs, and the panel follows.
  await page.locator('#contents-tab').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#comments-tab')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Check this figure' }).click();
  await expect(page.locator('#page-number')).toHaveValue('16');
  await expect(app.sheet(16).locator('.selection')).toBeVisible();
});

test('zooms from the menu', async ({ app, page }) => {
  await app.open('a.pdf', await simple('A', 2));
  await app.menu('150%', 'zoom');
  await expect(page.locator('#zoom-level')).toHaveText('150%');
  await app.menu('Fit whole page', 'zoom');
  const [stage, sheet] = [(await page.locator('#stage').boundingBox())!, (await app.sheet(1).boundingBox())!];
  expect(sheet.height).toBeLessThan(stage.height);
  expect(sheet.height).toBeGreaterThan(stage.height * 0.9);
});

test('starts on the job named in the address', async ({ app, page }) => {
  await page.evaluate(() => void (location.hash = 'black-out'));
  await expect(page.locator('#task-title')).toHaveText('Black out text for good');
  await app.put('a.pdf', await simple('A', 1));
  await app.choose('a.pdf');
  await page.locator('#task-start').click();
  await app.ready();
  await expect(app.tool('Black out')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => void (location.hash = 'constructor'));
  await expect(page.locator('#task-title')).toHaveText('Drop a PDF here');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: ({ browserName }, use) => use(browserName === 'chromium') });

  test('fits the screen, and highlights with a finger', async ({ app, page, browserName }) => {
    // Only Chrome lets a test drag with a real finger. browsers.spec.ts covers the others.
    test.skip(browserName !== 'chromium');
    const overflow = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await app.open('a.pdf', await simple('A', 3));
    expect(await overflow()).toBeLessThanOrEqual(0);
    await expect(page.locator('#sidebar')).toBeHidden();
    // Nothing is cut off at the side, in the header or among the tools.
    const right = await page.locator(':is(.bar, #tools) button:visible').evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().right)));
    expect(right.length).toBeGreaterThan(18);
    expect(Math.max(...right)).toBeLessThanOrEqual(390);
    await app.tool('Highlight').tap();
    const word = (await app.sheet(1).locator('.textLayer span').first().boundingBox())!;
    const y = word.y + word.height / 2;
    const touch = await page.context().newCDPSession(page);
    const send = (type: string, x?: number): Promise<unknown> =>
      touch.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: x === undefined ? [] : [{ x, y }] });
    await send('touchStart', word.x + 2);
    for (let i = 1; i <= 6; i++) await send('touchMove', word.x + 2 + ((word.width - 4) * i) / 6);
    await send('touchEnd');
    await expect(app.sheet(1).locator('.marks.under > *')).toHaveCount(1);
    // Chrome ignores a tap in the first moments after a drag.
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Side panel' }).tap();
    await expect(page.locator('#sidebar')).toBeVisible();
    await page.locator('#comments-tab').tap();
    await page.getByRole('button', { name: /A page 1/ }).tap();
    await expect(page.locator('#sidebar')).toBeHidden();
  });
});
