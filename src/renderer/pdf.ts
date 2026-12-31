// This build also runs in browsers that are a few years old.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { embedded, startWorker } from './embedded';

const FOLDERS: Record<string, string> = {
  cMapUrl: 'cmaps',
  standardFontDataUrl: 'standard_fonts',
  wasmUrl: 'wasm',
};

/** Hands PDF.js its support files from inside the page instead of the network. */
class EmbeddedData {
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    // PDF.js may take ownership of the bytes, so give it a copy.
    return embedded(`${FOLDERS[kind]}/${filename}`).slice();
  }
}

/**
 * For fonts a PDF names but doesn't include, PDF.js asks the browser for the
 * computer's own copy first and a file on the server second. Here the second
 * choice comes from inside the page too.
 */
const fontUrls = new Map<string, string>();
const fontUrl = (file: string): string => {
  let url = fontUrls.get(file);
  if (!url) {
    url = URL.createObjectURL(new Blob([embedded(`standard_fonts/${file}`) as Uint8Array<ArrayBuffer>]));
    fontUrls.set(file, url);
  }
  return url;
};
window.FontFace = class extends FontFace {
  constructor(family: string, source: string | BufferSource, descriptors?: FontFaceDescriptors) {
    super(
      family,
      typeof source === 'string'
        ? source.replace(/url\(embedded\/([\w.-]+)\)/g, (_, file: string) => `url(${fontUrl(file)})`)
        : source,
      descriptors,
    );
  }
};

const workers = new WeakMap<PDFDocumentProxy, () => void>();

export const openPdf = async (bytes: Uint8Array, password?: string): Promise<PDFDocumentProxy> => {
  const port = startWorker('pdf.worker.js');
  const worker = new pdfjs.PDFWorker({ port } as never);
  const stop = (): void => {
    worker.destroy();
    port.terminate();
  };
  try {
    const pdf = await pdfjs.getDocument({
      data: bytes.slice(),
      worker,
      ...(password === undefined ? {} : { password }),
      cMapUrl: 'embedded/',
      standardFontDataUrl: 'embedded/',
      wasmUrl: 'embedded/',
      BinaryDataFactory: EmbeddedData,
      useWorkerFetch: false,
      verbosity: 0,
    }).promise;
    workers.set(pdf, stop);
    return pdf;
  } catch (error) {
    stop();
    throw error;
  }
};

export const closePdf = async (pdf: PDFDocumentProxy): Promise<void> => {
  await pdf.loadingTask.destroy().catch(() => {});
  workers.get(pdf)?.();
};

export { pdfjs };
