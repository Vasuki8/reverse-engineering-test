import { $, h } from './dom';
import { closePdf, openPdf } from './pdf';
import { canvasBlob, drawPage } from './pictures';

const DPI = 200;

/** Removes the last printed pages, if they are still there. */
let tidy = (): void => {};

/** Prints the document as it would be saved, one picture per sheet. */
export const printPdf = async (bytes: Uint8Array, password: string | undefined, progress: (done: number, total: number) => void): Promise<void> => {
  tidy();
  if (typeof window.print !== 'function') throw new Error('This browser can’t print. Save the PDF, then print it from another app.');
  const pdf = await openPdf(bytes, password);
  const urls: string[] = [];
  const rules: string[] = [];
  const container = $('print');
  const used = new AbortController();
  tidy = () => {
    used.abort();
    container.replaceChildren();
    $('print-style').textContent = '';
    for (const url of urls) URL.revokeObjectURL(url);
    tidy = () => {};
  };
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      progress(i, pdf.numPages);
      const page = await pdf.getPage(i);
      const size = page.getViewport({ scale: 1 });
      const { canvas } = await drawPage(page, DPI, 'print');
      const blob = await canvasBlob(canvas, 'image/png');
      canvas.width = 0;
      const url = URL.createObjectURL(blob);
      urls.push(url);
      const name = `sheet-${Math.round(size.width)}x${Math.round(size.height)}`;
      rules.push(`@page ${name} { size: ${size.width}pt ${size.height}pt; margin: 0 }`);
      const image = h('img', { src: url, alt: '' });
      image.style.setProperty('page', name);
      container.append(image);
      await image.decode();
      page.cleanup();
    }
    $('print-style').textContent = [...new Set(rules)].join('\n');
    window.print();
    // Phones carry on here while their print window is still reading the pages, so keep them until the app is used again.
    for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, tidy, { capture: true, signal: used.signal });
  } catch (error) {
    tidy();
    throw error;
  } finally {
    await closePdf(pdf);
  }
};
