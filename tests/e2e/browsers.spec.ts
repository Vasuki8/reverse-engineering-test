/**
 * What every browser must be able to do, on a computer, a tablet and a phone,
 * using only its ordinary file chooser and downloads.
 */
import { readFileSync } from 'node:fs';
import { test as base, expect, type Download, type Locator, type Page } from '@playwright/test';
import { makePdf, open, qpdfCheck, texts } from '../unit/helpers';
import { visit } from './app';

const test = base.extend<{ editor: Editor }>({
  editor: async ({ page, hasTouch }, use) => {
    const editor = new Editor(page, !!hasTouch);
    // Chrome's own file windows can't be clicked by a test. Without them it works like the others.
    await page.addInitScript(() => {
      for (const name of ['showOpenFilePicker', 'showSaveFilePicker']) Reflect.deleteProperty(window, name);
    });
    await visit(page);
    await use(editor);
    expect(editor.problems).toEqual([]);
    expect(editor.requests.filter((url) => !url.endsWith('/editor/'))).toEqual([]);
  },
});

class Editor {
  readonly problems: string[] = [];
  readonly requests: string[] = [];

  constructor(readonly page: Page, readonly touch: boolean) {
    page.on('pageerror', (e) => this.problems.push(e.stack ?? e.message));
    page.on('console', (m) => void (m.type() === 'error' && this.problems.push(m.text())));
    page.on('request', (r) => void (/^(data|blob):/.test(r.url()) || this.requests.push(r.url())));
  }

  press(what: Locator, position?: { x: number; y: number }): Promise<void> {
    const options = position ? { position } : {};
    return this.touch ? what.tap(options) : what.click(options);
  }

  async open(...files: { name: string; bytes: Uint8Array; type?: string }[]): Promise<void> {
    const chooser = this.page.waitForEvent('filechooser');
    await this.press(this.page.locator('#task-start'));
    await (await chooser).setFiles(files.map((f) => ({ name: f.name, mimeType: f.type ?? 'application/pdf', buffer: Buffer.from(f.bytes) })));
    await this.ready();
  }

  async ready(): Promise<void> {
    await expect(this.page.locator('body')).not.toHaveAttribute('data-working');
    await expect(this.sheet(1).locator('.textLayer .endOfContent')).toBeAttached();
  }

  sheet(n: number): Locator {
    return this.page.locator('#column .page').nth(n - 1);
  }

  async at(n: number, [x, y]: [number, number]): Promise<void> {
    const { width, height } = (await this.sheet(n).boundingBox())!;
    await this.press(this.sheet(n), { x: x * width, y: y * height });
  }

  tool(name: string): Locator {
    return this.page.locator('#tools').getByRole('button', { name, exact: true });
  }

  async download(button: Locator): Promise<{ name: string; bytes: Uint8Array }> {
    const started: Promise<Download> = this.page.waitForEvent('download');
    await this.press(button);
    const file = await started;
    return { name: file.suggestedFilename(), bytes: new Uint8Array(readFileSync(await file.path())) };
  }
}

test('opens, marks up, signs, saves and reopens a PDF', async ({ editor, page }) => {
  await editor.open({ name: 'a.pdf', bytes: await (await makePdf('A', 3)).save() });
  await editor.press(editor.tool('Tick'));
  await editor.at(1, [0.3, 0.4]);
  await editor.press(editor.tool('Sign'));
  await editor.press(page.locator('#tab-type'));
  await page.locator('#signature-text').fill('Ana');
  await editor.press(page.getByRole('button', { name: 'Place on page' }));
  await editor.at(1, [0.5, 0.6]);
  await expect(editor.sheet(1).locator('.marks.over > *')).toHaveCount(2);

  const saved = await editor.download(page.locator('[data-command="save"]').first());
  expect(saved.name).toBe('a.pdf');
  qpdfCheck(saved.bytes);
  expect(await texts(saved.bytes)).toEqual(['A page 1', 'A page 2', 'A page 3']);
  const annotations = await (await (await open(saved.bytes)).getPage(1)).getAnnotations();
  expect(annotations.map((a: { subtype: string }) => a.subtype)).toEqual(['Ink']);
  await expect(page.locator('#doc-state')).toBeEmpty();

  await visit(page);
  await editor.open(saved);
  // The tick can still be changed. The signature is now part of the page.
  await expect(editor.sheet(1).locator('.marks.over > *')).toHaveCount(1);
});

test('combines a PDF and a picture', async ({ editor, page }) => {
  const png = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 40 });
    canvas.getContext('2d')!.fillRect(0, 0, 60, 40);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await editor.open(
    { name: 'a.pdf', bytes: await (await makePdf('A', 2)).save() },
    { name: 'photo.png', bytes: Buffer.from(png, 'base64'), type: 'image/png' },
  );
  await expect(page.locator('#page-total')).toHaveText('of 3');
  const saved = await editor.download(page.locator('[data-command="save"]').first());
  qpdfCheck(saved.bytes);
  expect(await texts(saved.bytes)).toEqual(['A page 1', 'A page 2', '']);
});

test('highlights words that are dragged over with a finger', async ({ editor }) => {
  await editor.open({ name: 'a.pdf', bytes: await (await makePdf('A', 1)).save() });
  await editor.press(editor.tool('Highlight'));
  // Tests can only tap in some browsers, so the browser's own touch messages are imitated.
  await editor.sheet(1).locator('.textLayer span').first().evaluate((span) => {
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    const { left, top, width, height } = span.getBoundingClientRect();
    const send = (type: string, x: number): void => {
      const point = { clientX: x, clientY: top + height / 2 };
      const target = document.elementFromPoint(point.clientX, point.clientY)!;
      target.dispatchEvent(new PointerEvent(type, { ...point, pointerId: 5, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, buttons: type === 'pointerup' ? 0 : 1 }));
    };
    send('pointerdown', left + 2);
    for (let i = 1; i <= 6; i++) send('pointermove', left + 2 + ((width - 4) * i) / 6);
    send('pointerup', left + width - 2);
  });
  await expect(editor.sheet(1).locator('.marks.under > *')).toHaveCount(1);
});

test('has menus that open next to their button and stay on the screen', async ({ editor, page }) => {
  await editor.open({ name: 'a.pdf', bytes: await (await makePdf('A', 1)).save() });
  const { width, height } = page.viewportSize()!;
  for (const name of ['file', 'insert', 'zoom', 'shapes']) {
    const button = page.locator(`button[commandfor="${name}-menu"]`);
    if (!(await button.isVisible())) continue;
    await editor.press(button);
    const menu = page.locator(`#${name}-menu`);
    await expect(menu).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    const [from, box] = [(await button.boundingBox())!, (await menu.boundingBox())!];
    expect(box.x, name).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, name).toBeLessThanOrEqual(width);
    expect(box.y + box.height, name).toBeLessThanOrEqual(height);
    expect(box.x < from.x + from.width && from.x < box.x + box.width, `${name} is beside its button`).toBe(true);
    expect(Math.min(Math.abs(box.y - from.y - from.height), Math.abs(from.y - box.y - box.height)), `${name} touches its button`).toBeLessThan(16);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  }
});

test('fits the screen before and after opening a file', async ({ editor, page }) => {
  const overflow = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);
  const doc = await makePdf('A', 2);
  // Wide enough that the zoom isn't held back by its upper limit
  for (const sheet of doc.getPages()) sheet.setSize(900, 1200);
  await editor.open({ name: 'a.pdf', bytes: await doc.save() });
  expect(await overflow()).toBeLessThanOrEqual(0);
  const dock = (await page.locator('#tools').boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(dock.x).toBeGreaterThanOrEqual(0);
  expect(dock.x + dock.width).toBeLessThanOrEqual(width);
  expect(dock.y + dock.height).toBeLessThanOrEqual(height);

  // The page fills the space there is, with the side panel open and closed.
  const fills = async (): Promise<void> => {
    await expect.poll(() => page.evaluate(() => {
      const stage = document.getElementById('stage')!;
      const { left, right } = document.querySelector('#column .page')!.getBoundingClientRect();
      const from = stage.getBoundingClientRect().left;
      return [left - from, from + stage.clientWidth - right].every((margin) => margin >= 0 && margin <= 21) && stage.scrollWidth <= stage.clientWidth;
    })).toBe(true);
  };
  await fills();
  const before = (await editor.sheet(1).boundingBox())!.width;
  await editor.press(page.locator('#toggle-pages'));
  await fills();
  if (width > 720) expect((await editor.sheet(1).boundingBox())!.width).toBeGreaterThan(before + 100);
});

test('asks people with an old browser to update it', async ({ page }) => {
  await visit(page);
  await expect(page.locator('#too-old')).toBeHidden();
  await page.addInitScript(() => Reflect.deleteProperty(Promise, 'withResolvers'));
  await visit(page);
  await expect(page.getByRole('heading', { name: 'Please update your browser' })).toBeVisible();
});
