/**
 * Fonts, character maps and background workers, packed into the page itself.
 * The app is one file and never downloads anything.
 */
import { unzipSync } from 'fflate';

const unpack = (): Record<string, Uint8Array> => {
  const element = document.getElementById('embedded')!;
  const packed = Uint8Array.from(atob(element.textContent!.trim()), (c) => c.charCodeAt(0));
  element.remove();
  return unzipSync(packed);
};

const files = unpack();

export const embedded = (name: string): Uint8Array => {
  const bytes = files[name];
  if (!bytes) throw new Error(`Missing built-in file: ${name}`);
  return bytes;
};

const urls = new Map<string, string>();

export const startWorker = (name: string): Worker => {
  let url = urls.get(name);
  if (!url) {
    url = URL.createObjectURL(new Blob([embedded(name) as Uint8Array<ArrayBuffer>], { type: 'text/javascript' }));
    urls.set(name, url);
  }
  return new Worker(url);
};
