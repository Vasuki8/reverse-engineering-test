/**
 * Removes blacked-out areas for good. A box drawn over text only hides it, so
 * the whole page is replaced by a picture with those areas painted black.
 */
import { uid, type NoteMark, type PageEntry, type RedactMark } from '../engine/model';
import { closePdf, openPdf } from './pdf';
import { drawPage } from './pictures';

const DPI = 200;

const isRedact = (mark: PageEntry['marks'][number]): mark is RedactMark => mark.type === 'redact';

export const hasRedactions = (page: PageEntry): boolean => page.marks.some(isRedact);

/** `buildPages` must return an unprotected PDF holding just the pages it is given. */
export const applyRedactions = async (
  pages: PageEntry[],
  buildPages: (pages: PageEntry[]) => Promise<Uint8Array>,
  progress: (done: number, total: number) => void,
): Promise<PageEntry[]> => {
  const targets = pages.filter(hasRedactions);
  if (!targets.length) return pages;
  const isNote = (m: PageEntry['marks'][number]): m is NoteMark => m.type === 'note';
  // Comments stay comments. Everything else on the page goes into the picture.
  const pdf = await openPdf(await buildPages(targets.map((p) => ({ ...p, marks: p.marks.filter((m) => !isRedact(m) && !isNote(m)) }))));
  const replaced = new Map<string, PageEntry>();
  try {
    for (const [i, entry] of targets.entries()) {
      progress(i + 1, targets.length);
      const page = await pdf.getPage(i + 1);
      const { canvas, scale } = await drawPage(page, DPI, 'display');
      const viewport = page.getViewport({ scale });
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#000';
      for (const { rect } of entry.marks.filter(isRedact)) {
        const [x1, y1] = viewport.convertToViewportPoint(rect.x, rect.y) as [number, number];
        const [x2, y2] = viewport.convertToViewportPoint(rect.x + rect.w, rect.y + rect.h) as [number, number];
        const left = Math.floor(Math.min(x1, x2));
        const top = Math.floor(Math.min(y1, y2));
        context.fillRect(left, top, Math.ceil(Math.max(x1, x2)) - left, Math.ceil(Math.max(y1, y2)) - top);
      }
      const size = page.getViewport({ scale: 1 });
      const whole = { x: 0, y: 0, w: size.width, h: size.height };
      const notes = entry.marks.filter(isNote).map((note): NoteMark => {
        const [x, y] = size.convertToViewportPoint(note.at.x, note.at.y) as [number, number];
        return { ...note, at: { x, y: size.height - y }, rot: 0 };
      });
      replaced.set(entry.id, {
        id: entry.id,
        source: null,
        size: { w: size.width, h: size.height },
        rotation: 0,
        marks: [{ id: uid(), type: 'image', color: '#000000', rot: 0, rect: whole, src: canvas.toDataURL('image/jpeg', 0.92) }, ...notes],
      });
      canvas.width = 0;
      page.cleanup();
    }
  } finally {
    await closePdf(pdf);
  }
  return pages.map((p) => replaced.get(p.id) ?? p);
};

/** Reads the finished file back and refuses it if a blacked-out page still holds text. */
export const checkRedactions = async (pdf: Awaited<ReturnType<typeof openPdf>>, pages: PageEntry[]): Promise<void> => {
  for (const [i, entry] of pages.entries()) {
    if (!hasRedactions(entry)) continue;
    const page = await pdf.getPage(i + 1);
    const [text, annotations] = await Promise.all([page.getTextContent(), page.getAnnotations()]);
    const others = annotations.filter((a: { subtype: string }) => a.subtype !== 'Text' && a.subtype !== 'Popup');
    if (text.items.length || others.length) throw new Error('A blacked-out page still held text, so nothing was saved.');
  }
};
