/** Turns picture files into pages, and pages into pictures. */
import type { PDFPageProxy } from 'pdfjs-dist';
import type { PagePicture } from '../engine/model';
import { h } from './dom';
import { pdfjs } from './pdf';

/** The long side of an A4 sheet at 300 dots per inch. */
const MAX_SIDE = 3508;
/** iPhones and iPads can't draw a larger canvas. It still fits A3 at 280 dots per inch. */
const MAX_PIXELS = 16_000_000;

/** Reads a photo or other picture, turned the way the camera was held. */
export const readPicture = async (file: Blob, name: string): Promise<PagePicture> => {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`“${name}” couldn’t be read as a picture. Try a PNG or JPEG.`);
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas', {
    width: Math.max(1, Math.round(bitmap.width * scale)),
    height: Math.max(1, Math.round(bitmap.height * scale)),
  });
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  // Size as it was before shrinking, so a big photo still gets a full-size page.
  const { width: w, height } = bitmap;
  bitmap.close();
  // JPEG can't be see-through, so only use it for files that were JPEG already.
  const src = file.type === 'image/jpeg' ? canvas.toDataURL('image/jpeg', 0.92) : canvas.toDataURL('image/png');
  return { src, w, h: height };
};

/** Draws a page as it prints or shows, at the given sharpness. */
export const drawPage = async (page: PDFPageProxy, dpi: number, intent: 'print' | 'display'): Promise<{ canvas: HTMLCanvasElement; scale: number }> => {
  const size = page.getViewport({ scale: 1 });
  // Very large sheets are drawn a little softer to stay within memory.
  const scale = Math.min(dpi / 72, Math.sqrt(MAX_PIXELS / (size.width * size.height)));
  const viewport = page.getViewport({ scale });
  const canvas = h('canvas', { width: Math.max(1, Math.round(viewport.width)), height: Math.max(1, Math.round(viewport.height)) });
  await page.render({ canvas, viewport, intent, annotationMode: pdfjs.AnnotationMode.ENABLE }).promise;
  return { canvas, scale };
};

export const canvasBlob = (canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg'): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('A page couldn’t be drawn. It may be too large.'))), type, 0.92),
  );
