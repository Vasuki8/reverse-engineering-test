export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
};

type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], 'style' | 'dataset'>> & {
  data?: Record<string, string>;
  attrs?: Record<string, string>;
};

export const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props<K> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const { data, attrs, ...rest } = props;
  const element = Object.assign(document.createElement(tag), rest);
  Object.assign(element.dataset, data);
  for (const [key, value] of Object.entries(attrs ?? {})) element.setAttribute(key, value);
  element.append(...children);
  return element;
};

/** Reads a short message out loud to screen reader users. */
let announceTimer = 0;
export const announce = (message: string): void => {
  const live = $('live');
  live.textContent = '';
  clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => (live.textContent = message), 400);
};

let toastTimer = 0;
export const toast = (message: string, kind: 'info' | 'error' = 'info'): void => {
  const element = $('toast');
  element.textContent = message;
  element.dataset.kind = kind;
  if (element.matches(':popover-open')) element.hidePopover();
  element.showPopover();
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => element.hidePopover(), kind === 'error' ? 9000 : 4000);
};

export const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'range'].includes(target.type)));
