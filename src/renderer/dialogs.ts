import { chunkPages, parseRanges } from '../engine/ranges';
import { $ } from './dom';
import type { NumberOptions, WatermarkOptions } from './stamp';

/** Opens a dialog and resolves with the button used ('' when dismissed). */
const ask = (dialog: HTMLDialogElement): Promise<string> =>
  new Promise((resolve) => {
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
    dialog.showModal();
  });

export const askPassword = async (name: string, wrong: boolean): Promise<string | null> => {
  const dialog = $<HTMLDialogElement>('password-dialog');
  const input = $<HTMLInputElement>('password-input');
  $('password-name').textContent = `“${name}” needs a password to open.`;
  $('password-error').hidden = !wrong;
  input.value = '';
  input.setAttribute('aria-invalid', String(wrong));
  const answer = await ask(dialog);
  const { value } = input;
  input.value = '';
  return answer === 'ok' ? value : null;
};

export const confirmChoice = async (title: string, detail: string, action: string): Promise<boolean> => {
  const dialog = $<HTMLDialogElement>('confirm-dialog');
  $('confirm-title').textContent = title;
  $('confirm-detail').textContent = detail;
  $('confirm-ok').textContent = action;
  return (await ask(dialog)) === 'ok';
};

/** Asks how to split. Resolves with zero-based page groups. */
export const askSplit = (pageCount: number): Promise<number[][] | null> => {
  const dialog = $<HTMLDialogElement>('split-dialog');
  const form = $<HTMLFormElement>('split-form');
  const size = $<HTMLInputElement>('split-size');
  const ranges = $<HTMLInputElement>('split-ranges');
  const error = $('split-error');
  const summary = $('split-summary');
  const mode = (): string => new FormData(form).get('split-mode') as string;

  const read = (): number[][] | null => {
    const byRange = mode() === 'ranges';
    size.disabled = byRange;
    ranges.disabled = !byRange;
    try {
      const groups = byRange ? parseRanges(ranges.value, pageCount) : chunkPages(pageCount, Number(size.value));
      error.textContent = '';
      summary.textContent = groups.length === 1 ? 'Creates 1 file.' : `Creates ${groups.length} files.`;
      return groups;
    } catch (problem) {
      // Stay quiet until something has been typed.
      error.textContent = byRange && !ranges.value ? '' : (problem as Error).message;
      summary.textContent = '';
      return null;
    }
  };

  return new Promise((resolve) => {
    let result: number[][] | null = null;
    const onInput = (): void => void read();
    const onSubmit = (event: SubmitEvent): void => {
      if ((event.submitter as HTMLButtonElement | null)?.value !== 'ok') return;
      result = read();
      if (result) return;
      event.preventDefault();
      if (!error.textContent) error.textContent = 'Enter at least one page or range, like 1-3, 5.';
      (mode() === 'ranges' ? ranges : size).focus();
    };
    form.addEventListener('input', onInput);
    form.addEventListener('submit', onSubmit);
    dialog.addEventListener(
      'close',
      () => {
        form.removeEventListener('input', onInput);
        form.removeEventListener('submit', onSubmit);
        resolve(result);
      },
      { once: true },
    );
    size.max = String(pageCount);
    read();
    dialog.showModal();
  });
};

export const showShortcuts = (): void => $<HTMLDialogElement>('shortcuts-dialog').showModal();

/**
 * Runs a dialog that is one form. `read` gets the fields and the button used,
 * and returns the answer, or a sentence saying what needs fixing.
 */
const askForm = <T extends object>(id: string, read: (data: FormData, button: string) => T | string): Promise<T | null> => {
  const dialog = $<HTMLDialogElement>(id);
  const form = dialog.querySelector('form')!;
  const error = dialog.querySelector<HTMLElement>('.error');
  if (error) error.textContent = '';
  return new Promise((resolve) => {
    let result: T | null = null;
    const onSubmit = (event: SubmitEvent): void => {
      const button = (event.submitter as HTMLButtonElement | null)?.value ?? '';
      if (!button) return;
      const answer = read(new FormData(form), button);
      if (typeof answer !== 'string') {
        result = answer;
        return;
      }
      event.preventDefault();
      if (error) error.textContent = answer;
    };
    form.addEventListener('submit', onSubmit);
    dialog.addEventListener(
      'close',
      () => {
        form.removeEventListener('submit', onSubmit);
        resolve(result);
      },
      { once: true },
    );
    dialog.showModal();
  });
};

const REMOVE = { remove: true } as const;
type Removable<T> = T | typeof REMOVE;

export const askNumbers = (existing: boolean): Promise<Removable<NumberOptions> | null> => {
  $('numbers-remove').hidden = !existing;
  return askForm('numbers-dialog', (data, button): Removable<NumberOptions> | string => {
    if (button === 'remove') return REMOVE;
    const typed = String(data.get('first')).trim();
    const first = Number(typed);
    if (!/^\d{1,5}$/.test(typed)) return 'Enter a whole number to start from.';
    return {
      place: data.get('place') as NumberOptions['place'],
      format: data.get('format') as NumberOptions['format'],
      first,
      skipFirst: data.has('skip'),
      size: Number(data.get('size')),
    };
  });
};

export const askWatermark = (existing: boolean): Promise<Removable<WatermarkOptions> | null> => {
  $('watermark-remove').hidden = !existing;
  return askForm('watermark-dialog', (data, button): Removable<WatermarkOptions> | string => {
    if (button === 'remove') return REMOVE;
    const text = String(data.get('text')).trim();
    if (!text) return 'Type the words to show.';
    return { text, color: String(data.get('color')), strength: Number(data.get('strength')), diagonal: data.get('angle') === 'diagonal' };
  });
};

export interface PictureOptions {
  selectedOnly: boolean;
  type: 'png' | 'jpg';
  dpi: number;
}

export const askPictures = (selected: number, total: number): Promise<PictureOptions | null> => {
  const some = selected > 0 && selected < total;
  $('pictures-which').hidden = !some;
  $('pictures-selected').textContent = selected === 1 ? 'Only the selected page' : `Only the ${selected} selected pages`;
  $<HTMLInputElement>('pictures-all').checked = !some;
  $<HTMLInputElement>('pictures-some').checked = some;
  return askForm('pictures-dialog', (data) => ({
    selectedOnly: some && data.get('which') === 'selected',
    type: data.get('type') as PictureOptions['type'],
    dpi: Number(data.get('dpi')),
  }));
};

export const askNewPassword = async (existing: boolean): Promise<Removable<{ password: string }> | null> => {
  const first = $<HTMLInputElement>('protect-password');
  const second = $<HTMLInputElement>('protect-again');
  first.value = second.value = '';
  $('protect-remove').hidden = !existing;
  try {
    return await askForm('protect-dialog', (_, button): Removable<{ password: string }> | string => {
      if (button === 'remove') return REMOVE;
      if (!first.value) return 'Type a password.';
      if (first.value !== second.value) return 'The two passwords are different.';
      return { password: first.value };
    });
  } finally {
    first.value = second.value = '';
  }
};
