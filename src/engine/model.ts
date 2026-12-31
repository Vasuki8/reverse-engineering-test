/**
 * The document model shared by the interface and the PDF engine.
 *
 * All coordinates are in the PDF's own page space (points, origin at the bottom
 * left, before any page rotation). Marks therefore stay put when a page is
 * rotated or the zoom changes.
 */

export type Rotation = 0 | 90 | 180 | 270;

export interface Pt {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface MarkBase {
  id: string;
  /** `#rrggbb` */
  color: string;
}

/** Highlight, underline or strikethrough over existing text. One rect per line. */
export interface MarkupMark extends MarkBase {
  type: 'highlight' | 'underline' | 'strike';
  rects: Rect[];
  /** The words that were marked, for the list of comments */
  text?: string;
  /** View rotation when the mark was made, so "under" means under as read. */
  rot: Rotation;
}

export interface InkMark extends MarkBase {
  type: 'ink';
  strokes: Pt[][];
  width: number;
}

export interface ShapeMark extends MarkBase {
  type: 'rect' | 'ellipse';
  rect: Rect;
  width: number;
}

export interface LineMark extends MarkBase {
  type: 'line' | 'arrow';
  a: Pt;
  b: Pt;
  width: number;
}

export interface TextMark extends MarkBase {
  type: 'text';
  rect: Rect;
  text: string;
  /** `text` after wrapping, so the page and the saved file break lines identically. */
  lines: string[];
  size: number;
  rot: Rotation;
  /** Added as a page number, so numbering again replaces it. */
  numbering?: boolean;
}

export interface NoteMark extends MarkBase {
  type: 'note';
  at: Pt;
  text: string;
  rot: Rotation;
}

/** A signature, photo or watermark. Baked into the page on save. */
export interface ImageMark extends MarkBase {
  type: 'image';
  rect: Rect;
  /** PNG or JPEG data URL */
  src: string;
  rot: Rotation;
  /** Covers the whole page and ignores clicks, so what is below stays in reach. */
  watermark?: boolean;
}

/**
 * An area to remove for good. The engine never sees these: before saving, the
 * page is turned into a picture with the area painted over.
 */
export interface RedactMark extends MarkBase {
  type: 'redact';
  rect: Rect;
}

export type Mark =
  | MarkupMark
  | InkMark
  | ShapeMark
  | LineMark
  | TextMark
  | NoteMark
  | ImageMark
  | RedactMark;

export type MarkType = Mark['type'];

export interface PageEntry {
  id: string;
  /** null for a blank page */
  source: { id: string; index: number } | null;
  /** Size in points, used only by blank pages */
  size?: { w: number; h: number };
  /** Rotation added in this app, on top of the page's own */
  rotation: Rotation;
  marks: Mark[];
}

export const TEXT_PADDING = 3;
export const LINE_HEIGHT = 1.25;
export const NOTE_SIZE = 20;

/** What the author of an encrypted file allows. */
export interface Permissions {
  annotate: boolean;
  fill: boolean;
  assemble: boolean;
}

export interface InspectResult {
  pageCount: number;
  /** Bytes to use as the source: the input, minus any marks lifted out of it. */
  bytes: Uint8Array;
  /** Marks this app saved earlier, by page index. */
  marks: Record<number, Mark[]>;
  signed: boolean;
}

export interface BuildSource {
  id: string;
  bytes: Uint8Array;
  password?: string;
}

export interface BuildInput {
  /** The first source is the document being edited; its structure is preserved. */
  sources: BuildSource[];
  pages: PageEntry[];
  /** PNGs for text the built-in PDF fonts cannot show, by mark id. */
  rasters: Record<string, string>;
  /** Also remove places where blacked-out text could survive: properties and attached files. */
  scrub?: boolean;
  /** Set when the original was encrypted, so the copy is protected the same way. */
  protect?: { password: string; permissions: Permissions & { print: boolean; copy: boolean } };
}

/** A picture to turn into a page, with its size in pixels. */
export interface PagePicture {
  src: string;
  w: number;
  h: number;
}

export const uid = (): string => crypto.randomUUID();

export const addRotation = (a: number, b: number): Rotation =>
  ((((a + b) % 360) + 360) % 360) as Rotation;
