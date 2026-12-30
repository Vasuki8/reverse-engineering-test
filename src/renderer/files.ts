/** Reading and writing files on this computer. Nothing here can reach a network. */
import { $ } from './dom';

export interface LocalFile {
  name: string;
  bytes: Uint8Array;
  modified: number;
  kind: 'pdf' | 'picture';
  /** What the browser says a picture is, such as image/jpeg */
  type: string;
  /** Lets the app save back to the same file. Missing where the browser can't. */
  handle: FileHandle | null;
}

export interface FileHandle {
  readonly kind: 'file' | 'directory';
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: BufferSource): Promise<void>; close(): Promise<void>; abort(): Promise<void> }>;
  requestPermission?(options: { mode: 'readwrite' }): Promise<PermissionState>;
}

interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}

interface FilePickers {
  showOpenFilePicker?(options: { multiple?: boolean; types?: PickerType[]; id?: string }): Promise<FileHandle[]>;
  showSaveFilePicker?(options: { suggestedName?: string; types?: PickerType[]; id?: string }): Promise<FileHandle>;
  launchQueue?: { setConsumer(consumer: (params: { files?: FileHandle[] }) => void): void };
}

export const browser = window as unknown as FilePickers;

const PDFS = { 'application/pdf': ['.pdf'] };
const PICTURES = { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'] };
export type Wanted = 'pdf' | 'picture' | 'both';
const OPEN: Record<Wanted, PickerType[]> = {
  pdf: [{ description: 'PDF', accept: PDFS }],
  picture: [{ description: 'Pictures', accept: PICTURES }],
  both: [{ description: 'PDFs and pictures', accept: { ...PDFS, ...PICTURES } }],
};
export type SaveType = 'pdf' | 'zip' | 'png' | 'jpg';
const SAVE: Record<SaveType, { mime: string; type: PickerType }> = {
  pdf: { mime: 'application/pdf', type: { description: 'PDF', accept: PDFS } },
  zip: { mime: 'application/zip', type: { description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } } },
  png: { mime: 'image/png', type: { description: 'PNG picture', accept: { 'image/png': ['.png'] } } },
  jpg: { mime: 'image/jpeg', type: { description: 'JPEG picture', accept: { 'image/jpeg': ['.jpg'] } } },
};

const isDismissed = (error: unknown): boolean => (error as DOMException)?.name === 'AbortError';

const read = async (file: File, handle: FileHandle | null): Promise<LocalFile> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // The header may follow up to 1 KB of junk.
  const pdf = new TextDecoder('latin1').decode(bytes.subarray(0, 1029)).includes('%PDF-');
  if (!pdf && !file.type.startsWith('image/')) throw new Error(`“${file.name}” isn’t a PDF or a picture.`);
  return { name: file.name, bytes, modified: file.lastModified, kind: pdf ? 'pdf' : 'picture', type: file.type, handle };
};

export const readHandle = async (handle: FileHandle): Promise<LocalFile> => read(await handle.getFile(), handle);

export const pickFiles = async (multiple: boolean, wanted: Wanted): Promise<LocalFile[]> => {
  if (browser.showOpenFilePicker) {
    try {
      const handles = await browser.showOpenFilePicker({ multiple, types: OPEN[wanted], id: 'pdf' });
      return await Promise.all(handles.map(readHandle));
    } catch (error) {
      if (isDismissed(error)) return [];
      throw error;
    }
  }
  const input = $<HTMLInputElement>('file-input');
  input.multiple = multiple;
  input.accept = Object.entries(OPEN[wanted][0]!.accept).flatMap(([type, endings]) => [type, ...endings]).join();
  input.value = '';
  const files = await new Promise<File[]>((resolve) => {
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.oncancel = () => resolve([]);
    input.click();
  });
  return Promise.all(files.map((f) => read(f, null)));
};

/** Reads dropped files. Must be called straight from the drop event. */
export const readDropped = (data: DataTransfer): Promise<LocalFile[]> =>
  Promise.all(
    [...data.items]
      .filter((item) => item.kind === 'file')
      .map((item) => {
        const file = item.getAsFile();
        const withHandle = item as DataTransferItem & { getAsFileSystemHandle?(): Promise<FileHandle | null> };
        const pending = withHandle.getAsFileSystemHandle?.().catch(() => null) ?? Promise.resolve(null);
        return pending.then((handle) => {
          if (handle?.kind === 'directory' || !file) throw new Error('Drop files, not folders.');
          return read(file, handle);
        });
      }),
  );

/** Asks to change the original file. Call at once after a click or key press. */
export const mayOverwrite = async (handle: FileHandle): Promise<boolean> =>
  handle.requestPermission ? (await handle.requestPermission({ mode: 'readwrite' })) === 'granted' : true;

/** The browser writes to a temporary copy and swaps it in only when complete. */
export const writeTo = async (handle: FileHandle, bytes: Uint8Array): Promise<number> => {
  const stream = await handle.createWritable();
  try {
    await stream.write(bytes as Uint8Array<ArrayBuffer>);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
  return (await handle.getFile()).lastModified;
};

/**
 * Saves under a new name. `bytes` must already be final: choosing an existing
 * file can empty it straight away, so there must be nothing left to go wrong.
 * `askForClick` is asked for a fresh click if preparing the file took too long.
 */
export const saveAs = async (
  name: string,
  bytes: Uint8Array,
  type: SaveType,
  askForClick: () => Promise<boolean>,
): Promise<{ name: string; handle: FileHandle | null; modified: number } | null> => {
  if (browser.showSaveFilePicker) {
    const pick = (): Promise<FileHandle> =>
      browser.showSaveFilePicker!({ suggestedName: name, types: [SAVE[type].type], id: 'pdf' });
    try {
      let handle: FileHandle;
      try {
        handle = await pick();
      } catch (error) {
        if ((error as DOMException).name !== 'SecurityError') throw error;
        if (!(await askForClick())) return null;
        handle = await pick();
      }
      return { name: handle.name, handle, modified: await writeTo(handle, bytes) };
    } catch (error) {
      if (isDismissed(error)) return null;
      throw error;
    }
  }
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: SAVE[type].mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { name, handle: null, modified: 0 };
};

export const explain = (error: unknown): string => {
  const { name, message } = error as DOMException;
  switch (name) {
    case 'NotFoundError':
      return 'The file was moved, renamed or deleted. Use Save As instead.';
    case 'NotAllowedError':
      return 'Chrome wasn’t given permission to change the file. Use Save As instead.';
    case 'NoModificationAllowedError':
      return 'The file is locked or read-only. Close it in other apps, or use Save As.';
    case 'QuotaExceededError':
      return 'There isn’t enough disk space.';
    default:
      return message || 'Something went wrong.';
  }
};

// The app's first name. Renaming this would lose the signatures people have already saved.
const SIGNATURES = 'pagewright-signatures';
const isSignature = (s: unknown): s is string =>
  typeof s === 'string' && s.startsWith('data:image/png;base64,') && s.length < 2e6;

export const storedSignatures = (): string[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SIGNATURES) ?? '[]');
    return Array.isArray(list) ? list.filter(isSignature).slice(0, 6) : [];
  } catch {
    return [];
  }
};

/** Returns false if the browser refuses, for example in some private windows. */
export const storeSignatures = (list: string[]): boolean => {
  try {
    if (list.length) localStorage.setItem(SIGNATURES, JSON.stringify(list.slice(0, 6)));
    else localStorage.removeItem(SIGNATURES);
    return true;
  } catch {
    return false;
  }
};
