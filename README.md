# Pagewright

A PDF editor that runs in Chrome. It is a single HTML file: open it, and it works offline, with no account, server or installation. Your PDFs never leave your computer.

"Pagewright" is a working name. It hasn't been checked for trademark conflicts.

## What it does

- **Mark up:** highlight, underline, strike through, draw, add text, comments and shapes. Annotations are standard ones that other PDF apps can show, and they stay editable when you reopen the file here.
- **Fill in** form fields.
- **Sign** with a drawn, typed or scanned signature. This is a picture of your signature, not a certificate-based digital signature.
- **Rearrange:** move, rotate, duplicate, insert, delete and merge pages, save some of them as a new PDF, or split a document into several.
- **Also:** find, print, undo, and open password-protected files. Protected files stay protected when saved.

## Use it

```bash
npm ci
```

```bash
npm run build
```

Then open `dist/pagewright.html` in Chrome. You can copy that file anywhere.

In Chrome and Edge, Save writes back to the file you opened, after Chrome asks for permission. Other browsers download a copy instead; only Chromium has been tested.

## How your files stay private

- Everything the app needs, fonts and PDF engine included, is inside the HTML file.
- The page carries a [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) that makes the browser refuse uploads and other background requests. Every browser test also fails if the page requests anything.
- Links inside a PDF still open websites, in a new tab, when you click them.
- Signatures are kept only if you tick "Remember in this browser". They go into Chrome's local storage, unencrypted. Other HTML files opened from your disk in the same Chrome profile may be able to read them.

## What it doesn't do

- Change the existing text or pictures in a PDF, or recognise text in scans (OCR).
- Black out content securely. A filled shape or a drawing over text doesn't remove the text underneath.
- Run scripts inside forms, so automatic totals don't update. Old XFA forms may be incomplete.
- Keep certificate-based signatures valid. Saving any change breaks them, and the app warns you.
- Apply color profiles, so colors in print-ready files can look slightly different on screen.

## Development

| Command | What it does |
|---|---|
| `npm run build` | Builds `dist/pagewright.html` |
| `npm run typecheck` | Checks types |
| `npm test` | Tests the PDF engine |
| `npm run test:e2e` | Builds, then tests the app in Chromium |

`src/engine` reads and writes PDFs with [pdf-lib](https://github.com/cantoo-scribe/pdf-lib) in a background worker. `src/renderer` is the interface and shows pages with [PDF.js](https://github.com/mozilla/pdf.js).

`npm test` needs [qpdf](https://github.com/qpdf/qpdf) installed, to check saved files with a second PDF tool. The browser tests use it when it's there. GitHub runs the type check and both sets of tests on every push.

The licenses of everything included are in the app, under the arrow next to Save.
