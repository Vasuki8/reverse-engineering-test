import { $, h } from './dom';
import { closePdf, openPdf } from './pdf';
import { canvasBlob, drawPage } from './pictures';

const DPI = 200;

/** Prints the document as it would be saved, one picture per sheet. */
export const printPdf = async (bytes: Uint8Array, password: string | undefined, progress: (done: number, total: number) => void): Promise<void> => {
  const pdf = await openPdf(bytes, password);
  const urls: string[] = [];
  const rules: string[] = [];
  const container = $('print');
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
    // Returns once the print window closes.
    window.print();
  } finally {
    container.replaceChildren();
    $('print-style').textContent = '';
    for (const url of urls) URL.revokeObjectURL(url);
    await closePdf(pdf);
  }
};
