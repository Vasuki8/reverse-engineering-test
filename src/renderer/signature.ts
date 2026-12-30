import { $, h, toast } from './dom';
import { storedSignatures, storeSignatures } from './files';

type Mode = 'draw' | 'type' | 'image';

const INKS = ['#1c1f24', '#1f3f9e'];

/** Crops empty margins, so the signature lands where it is placed. */
const trim = (canvas: HTMLCanvasElement): HTMLCanvasElement | null => {
  const { width, height } = canvas;
  if (!width || !height) return null;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! < 12) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  const pad = 6;
  left = Math.max(0, left - pad);
  top = Math.max(0, top - pad);
  const w = Math.min(width, right + pad + 1) - left;
  const hgt = Math.min(height, bottom + pad + 1) - top;
  const scale = Math.min(1, 1200 / w);
  const out = h('canvas', { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(hgt * scale)) });
  out.getContext('2d')!.drawImage(canvas, left, top, w, hgt, 0, 0, out.width, out.height);
  return out;
};

/** Makes paper transparent in a photographed or scanned signature. */
const removePaper = (canvas: HTMLCanvasElement): void => {
  const c = canvas.getContext('2d')!;
  const image = c.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  const light: number[] = [];
  for (let i = 0; i < data.length; i += 4 * 97) light.push((data[i]! * 3 + data[i + 1]! * 6 + data[i + 2]!) / 10);
  light.sort((a, b) => a - b);
  // Most of the picture is paper, so its upper-middle brightness is the paper's.
  const paper = Math.max(90, light[Math.floor(light.length * 0.6)] ?? 255);
  const from = paper * 0.62;
  const to = paper * 0.88;
  for (let i = 0; i < data.length; i += 4) {
    const v = (data[i]! * 3 + data[i + 1]! * 6 + data[i + 2]!) / 10;
    data[i + 3] = data[i + 3]! * Math.max(0, Math.min(1, (to - v) / (to - from)));
  }
  c.putImageData(image, 0, 0);
};

const ratioOf = (png: string): Promise<number> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth / image.naturalHeight);
    image.onerror = () => reject(new Error('That picture could not be read.'));
    image.src = png;
  });

/** Opens the signature window. Resolves with the picture to place, or null. */
export const askSignature = async (): Promise<{ src: string; ratio: number } | null> => {
  const dialog = $<HTMLDialogElement>('signature-dialog');
  const pad = $<HTMLCanvasElement>('signature-pad');
  const typed = $<HTMLInputElement>('signature-text');
  const preview = $<HTMLCanvasElement>('signature-preview');
  const file = $<HTMLInputElement>('signature-file');
  const clean = $<HTMLInputElement>('signature-clean');
  const keep = $<HTMLInputElement>('signature-keep');
  const error = $('signature-error');
  const saved = $('signature-saved');
  let mode: Mode = 'draw';
  let ink = INKS[0]!;
  let strokes: { x: number; y: number }[][] = [];
  let picture: ImageBitmap | null = null;
  // On a website, other pages at the same address could read what is stored.
  const mayStore = document.body.dataset.hosted === undefined;
  let stored = mayStore ? storedSignatures() : [];
  let result: string | null = null;
  const stop = new AbortController();
  const { signal } = stop;

  await document.fonts.load('64px Caveat');

  const drawPad = (): void => {
    const c = pad.getContext('2d')!;
    c.clearRect(0, 0, pad.width, pad.height);
    c.strokeStyle = ink;
    c.lineWidth = 5;
    c.lineCap = c.lineJoin = 'round';
    for (const s of strokes) {
      c.beginPath();
      c.moveTo(s[0]!.x, s[0]!.y);
      if (s.length === 1) c.lineTo(s[0]!.x + 0.1, s[0]!.y);
      for (let i = 1; i < s.length - 1; i++) {
        c.quadraticCurveTo(s[i]!.x, s[i]!.y, (s[i]!.x + s[i + 1]!.x) / 2, (s[i]!.y + s[i + 1]!.y) / 2);
      }
      if (s.length > 1) c.lineTo(s.at(-1)!.x, s.at(-1)!.y);
      c.stroke();
    }
    $('signature-hint').hidden = strokes.length > 0;
  };

  const drawPreview = (): void => {
    const c = preview.getContext('2d')!;
    c.clearRect(0, 0, preview.width, preview.height);
    if (mode === 'type') {
      const text = typed.value.trim();
      let size = 150;
      do c.font = `${size}px Caveat, cursive`;
      while (c.measureText(text).width > preview.width - 60 && (size -= 6) > 20);
      c.fillStyle = ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, preview.width / 2, preview.height / 2);
    } else if (picture) {
      const scale = Math.min(preview.width / picture.width, preview.height / picture.height);
      const w = picture.width * scale;
      const hgt = picture.height * scale;
      c.drawImage(picture, (preview.width - w) / 2, (preview.height - hgt) / 2, w, hgt);
      if (clean.checked) removePaper(preview);
    }
  };

  const setMode = (next: Mode): void => {
    mode = next;
    for (const tab of dialog.querySelectorAll<HTMLElement>('[role="tab"]')) {
      const on = tab.dataset.mode === mode;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    }
    for (const part of dialog.querySelectorAll<HTMLElement>('[data-for]')) {
      part.hidden = !part.dataset.for!.split(' ').includes(mode);
    }
    error.textContent = '';
    drawPreview();
  };

  const showSaved = (): void => {
    $('signature-saved-group').hidden = stored.length === 0;
    saved.replaceChildren(
      ...stored.map((png, i) => {
        const use = h('button', { type: 'button', className: 'saved-signature', attrs: { 'aria-label': `Use saved signature ${i + 1}` } }, h('img', { src: png, alt: '' }));
        use.addEventListener('click', () => {
          result = png;
          dialog.close();
        });
        const forget = h('button', { type: 'button', className: 'forget', textContent: '×', title: 'Forget this signature', attrs: { 'aria-label': `Forget saved signature ${i + 1}` } });
        forget.addEventListener('click', () => {
          stored = stored.filter((_, k) => k !== i);
          storeSignatures(stored);
          showSaved();
        });
        return h('span', { className: 'saved-item' }, use, forget);
      }),
    );
  };

  const at = (e: PointerEvent): { x: number; y: number } => {
    const r = pad.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * pad.width, y: ((e.clientY - r.top) / r.height) * pad.height };
  };
  pad.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    pad.setPointerCapture(e.pointerId);
    strokes.push([at(e)]);
    drawPad();
  }, { signal });
  pad.addEventListener('pointermove', (e) => {
    if (!pad.hasPointerCapture(e.pointerId)) return;
    for (const c of e.getCoalescedEvents?.() ?? [e]) strokes.at(-1)!.push(at(c));
    drawPad();
  }, { signal });
  $('signature-clear').addEventListener('click', () => {
    strokes = [];
    drawPad();
  }, { signal });
  typed.addEventListener('input', drawPreview, { signal });
  clean.addEventListener('change', drawPreview, { signal });
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    try {
      picture = await createImageBitmap(chosen);
      error.textContent = '';
    } catch {
      picture = null;
      error.textContent = 'That picture could not be read. Try a PNG or JPEG.';
    }
    drawPreview();
  }, { signal });
  const tabs = [...dialog.querySelectorAll<HTMLElement>('[role="tab"]')];
  for (const [i, tab] of tabs.entries()) {
    tab.addEventListener('click', () => setMode(tab.dataset.mode as Mode), { signal });
    tab.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const next = tabs[(i + step + tabs.length) % tabs.length]!;
      setMode(next.dataset.mode as Mode);
      next.focus();
    }, { signal });
  }
  for (const swatch of dialog.querySelectorAll<HTMLInputElement>('input[name="signature-ink"]')) {
    swatch.addEventListener('change', () => {
      ink = INKS[Number(swatch.value)]!;
      drawPad();
      drawPreview();
    }, { signal });
    swatch.checked = swatch.value === '0';
  }
  $('signature-form').addEventListener('submit', (e) => {
    if ((e.submitter as HTMLButtonElement | null)?.value !== 'ok') return;
    const cropped = trim(mode === 'draw' ? pad : preview);
    if (!cropped) {
      e.preventDefault();
      error.textContent = { draw: 'Draw your signature first.', type: 'Type your name first.', image: 'Choose a picture first.' }[mode];
      return;
    }
    result = cropped.toDataURL('image/png');
    if (mayStore && keep.checked && !storeSignatures([result, ...stored])) {
      toast('This browser wouldn’t keep the signature. You can still place it now.');
    }
  }, { signal });

  typed.value = '';
  file.value = '';
  keep.checked = false;
  keep.closest('label')!.hidden = !mayStore;
  drawPad();
  showSaved();
  setMode('draw');
  await new Promise<void>((resolve) => {
    dialog.addEventListener('close', () => resolve(), { once: true });
    dialog.showModal();
  });
  stop.abort();
  return result ? { src: result, ratio: await ratioOf(result) } : null;
};
