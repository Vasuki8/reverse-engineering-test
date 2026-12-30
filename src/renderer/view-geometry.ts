import { applyMatrix, corners, rectOf, uprightMatrix, uprightSize, type Matrix } from '../engine/geometry';
import type { Pt, Rect, Rotation } from '../engine/model';

/** How a page is laid out on screen, in CSS pixels. */
export interface View {
  width: number;
  height: number;
  scale: number;
  rotation: Rotation;
  /** Page space to screen */
  matrix: Matrix;
}

export const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

export const invert = ([a, b, c, d, e, f]: Matrix): Matrix => {
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
};

/** Layout for a page with the given box, matching what PDF.js draws. */
export const viewFor = (box: number[], rotation: Rotation, scale: number): View => {
  const [x1, y1, x2, y2] = box as [number, number, number, number];
  const rect: Rect = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  const { w, h } = uprightSize(rect, rotation);
  // Page space → upright box → flipped and scaled for the screen.
  const matrix = multiply([scale, 0, 0, -scale, 0, h * scale], invert(uprightMatrix(rect, rotation)));
  return { width: w * scale, height: h * scale, scale, rotation, matrix };
};

export const toScreen = (view: View, p: Pt): Pt => applyMatrix(view.matrix, p);
export const toPage = (view: View, p: Pt): Pt => applyMatrix(invert(view.matrix), p);
export const rectToScreen = (view: View, r: Rect): Rect => rectOf(corners(r).map((p) => toScreen(view, p)));
export const rectToPage = (view: View, r: Rect): Rect => rectOf(corners(r).map((p) => toPage(view, p)));

/** Places upright content with its origin at the top left, measured in points. */
export const uprightToScreen = (view: View, r: Rect, rot: Rotation): Matrix => {
  const { h } = uprightSize(r, rot);
  return multiply(multiply(view.matrix, uprightMatrix(r, rot)), [1, 0, 0, -1, 0, h]);
};

export const css = (m: Matrix): string => `matrix(${m.map((v) => +v.toFixed(5)).join(', ')})`;
