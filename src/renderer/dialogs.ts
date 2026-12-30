import { chunkPages, parseRanges } from '../engine/ranges';
import { $ } from './dom';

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
