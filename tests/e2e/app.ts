import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };

interface FakeFile {
  name: string;
  bytes: string;
  modified: number;
  writes: number;
  permission: PermissionState;
}

declare global {
  interface Window {
    disk: Record<string, FakeFile>;
    toOpen: string[];
    saveName: string | null;
    dismissSave: boolean;
  }
}

/** Stands in for Chrome's file windows, which tests can't click, with an in-memory disk. */
const fakeDisk = (): void => {
  const encode = (bytes: Uint8Array): string => {
    let out = '';
    for (let i = 0; i < bytes.length; i += 32768) out += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(out);
  };
  window.disk = {};
  window.toOpen = [];
  window.saveName = null;
  window.dismissSave = false;
  const handle = (name: string) => ({
    kind: 'file',
    name,
    getFile: async () => {
      const file = window.disk[name];
      if (!file) throw new DOMException('gone', 'NotFoundError');
      const ending = name.split('.').at(-1)!;
      const type = ({ pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' } as Record<string, string>)[ending] ?? '';
      return new File([Uint8Array.from(atob(file.bytes), (c) => c.charCodeAt(0))], name, { type, lastModified: file.modified });
    },
    requestPermission: async () => window.disk[name]!.permission,
    createWritable: async () => {
      let data = new Uint8Array();
      return {
        write: async (bytes: Uint8Array) => void (data = bytes.slice()),
        abort: async () => {},
        close: async () => {
          const file = window.disk[name]!;
          file.bytes = encode(data);
          file.modified += 1000;
          file.writes++;
        },
      };
    },
  });
  Object.assign(window, {
    showOpenFilePicker: async () => {
      if (!window.toOpen.length) throw new DOMException('dismissed', 'AbortError');
      return window.toOpen.map(handle);
    },
    showSaveFilePicker: async ({ suggestedName }: { suggestedName: string }) => {
      if (window.dismissSave) throw new DOMException('dismissed', 'AbortError');
      const name = window.saveName ?? suggestedName;
      window.disk[name] ??= { name, bytes: '', modified: 1, writes: 0, permission: 'granted' };
      return handle(name);
    },
  });
};

export class App {
  readonly problems: string[] = [];
  readonly requests: string[] = [];

  constructor(readonly page: Page) {
    page.on('pageerror', (e) => this.problems.push(e.stack ?? e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') this.problems.push(m.text());
    });
    page.context().on('request', (r) => {
      if (!/^(data|blob):/.test(r.url())) this.requests.push(r.url());
    });
  }

  async start(address = '/editor/'): Promise<void> {
    await this.page.addInitScript(fakeDisk);
    const seen: string[] = []; const t = Date.now();
    for (const e of ['request', 'response', 'requestfinished', 'requestfailed', 'domcontentloaded', 'load', 'crash', 'framenavigated', 'dialog'] as const) this.page.on(e as 'load', () => void seen.push(`${e}@${Date.now() - t}`));
    try { await this.page.goto(address, { timeout: 12000 }); } catch (error) {
      const ask = <T>(p: Promise<T>): Promise<unknown> => Promise.race([p, new Promise((r) => setTimeout(() => r('no answer'), 2500))]).catch((x: Error) => x.message.split('\n')[0]);
      console.log('HUNG', seen.join(' '), JSON.stringify(await ask(this.page.evaluate(() => [location.href, document.readyState, document.documentElement.outerHTML.length, [...document.scripts].map((x) => x.id)]))));
      const other = await this.page.context().newPage(); console.log('second page in the same context:', await ask(other.goto('/robots.txt').then((r) => r!.status())), 'editor again:', await ask(other.goto(address, { waitUntil: 'commit' }).then((r) => r!.status())));
      throw error;
    }
  }

  async put(name: string, bytes: Uint8Array): Promise<void> {
    await this.page.evaluate(
      ([n, b]) => {
        window.disk[n!] = { name: n!, bytes: b!, modified: 1000, writes: 0, permission: 'granted' };
      },
      [name, Buffer.from(bytes).toString('base64')],
    );
  }

  async choose(...names: string[]): Promise<void> {
    await this.page.evaluate((n) => void (window.toOpen = n), names);
  }

  async open(name: string, bytes: Uint8Array): Promise<void> {
    await this.put(name, bytes);
    await this.choose(name);
    await this.page.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(this.page.locator('#doc-name')).toHaveText(name);
    await this.ready();
  }

  /** Waits for opening, saving or printing to end. The app ignores other commands until then. */
  async idle(): Promise<void> {
    await expect(this.page.locator('body')).not.toHaveAttribute('data-working');
  }

  async ready(): Promise<void> {
    await this.idle();
    await expect(this.sheet(1).locator('.textLayer .endOfContent')).toBeAttached();
  }

  /** Presses a shortcut the way this computer writes it: with ⌘ on a Mac. */
  async press(keys: string): Promise<void> {
    const mac = await this.page.evaluate(() => navigator.userAgent.includes('Mac'));
    await this.page.keyboard.press(mac ? keys.replace('Control', 'Meta') : keys);
  }

  async read(name: string): Promise<Uint8Array> {
    return Uint8Array.from(Buffer.from(await this.page.evaluate((n) => window.disk[n]!.bytes, name), 'base64'));
  }

  async save(): Promise<void> {
    const writes = (): Promise<number> =>
      this.page.evaluate(() => Object.values(window.disk).reduce((sum, file) => sum + file.writes, 0));
    const before = await writes();
    await this.press('Control+s');
    await expect.poll(writes).toBe(before + 1);
    await this.idle();
    await expect(this.page.locator('#doc-state')).toBeEmpty();
  }

  sheet(n: number): Locator {
    return this.page.locator('#column .page').nth(n - 1);
  }

  thumb(n: number): Locator {
    return this.page.locator('#thumbs li').nth(n - 1);
  }

  /** Presses at one point of a page and lets go at another, in fractions of its size. */
  async drag(n: number, from: [number, number], to: [number, number]): Promise<void> {
    const box = (await this.sheet(n).boundingBox())!;
    const at = ([x, y]: [number, number]): [number, number] => [box.x + x * box.width, box.y + y * box.height];
    await this.page.mouse.move(...at(from));
    await this.page.mouse.down();
    await this.page.mouse.move(...at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.01]), { steps: 4 });
    await this.page.mouse.move(...at(to), { steps: 4 });
    await this.page.mouse.up();
  }

  async click(n: number, [x, y]: [number, number]): Promise<void> {
    const box = (await this.sheet(n).boundingBox())!;
    await this.page.mouse.click(box.x + x * box.width, box.y + y * box.height);
  }

  tool(name: string): Locator {
    return this.page.locator('#tools').getByRole('button', { name, exact: true });
  }

  async shape(name: string): Promise<void> {
    await this.page.locator('#shapes-button').click();
    await this.page.locator('#shapes-menu').getByText(name).click();
  }

  async menu(item: string, menu: 'file' | 'insert' | 'zoom' | 'help' = 'file'): Promise<void> {
    await this.page.locator(`button[commandfor="${menu}-menu"]`).click();
    await this.page.locator(`#${menu}-menu`).getByText(item).click();
  }
}

export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const app = new App(page);
    await app.start();
    await use(app);
    // Every test also proves that nothing went wrong quietly and nothing left the page.
    expect(app.problems).toEqual([]);
    expect(app.requests.filter((url) => !url.endsWith('/editor/'))).toEqual([]);
  },
});
