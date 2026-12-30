# Pagewright

A PDF editor that runs in Chrome, where your PDFs never leave your computer. It comes in two forms:

- **One HTML file** that you open yourself. It works offline, with no account, server or installation.
- **A website** with the same editor, plus a home page and guides that can carry ads. See [Put it online](#put-it-online).

"Pagewright" is a working name. It hasn't been checked for trademark conflicts.

## What it does

- **Mark up:** highlight, underline, strike through, draw, add text, comments, shapes, ticks, crosses and pictures. Annotations are standard ones that other PDF apps can show, and they stay editable when you reopen the file here.
- **Fill in** form fields.
- **Sign** with a drawn, typed or scanned signature. This is a picture of your signature, not a certificate-based digital signature.
- **Rearrange:** move, rotate, duplicate, insert and delete pages, combine PDFs and pictures into one file, save some pages as a new PDF, or split a document into several.
- **Black out** text for good. Pages with a black area are saved as pictures, and the rest of the file is cleared of leftovers.
- **Convert:** pictures to PDF, and pages to PNG or JPEG.
- **Finish:** page numbers, watermarks, and adding or removing a password.
- **Get around:** page list, contents, a list of comments, find, and back and forward after a jump.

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
- Signatures are kept only if you tick "Remember in this browser". They go into Chrome's local storage, unencrypted. Other HTML files opened from your disk in the same Chrome profile may be able to read them. The website version doesn't offer this, because code from an ad network at the same address could read them too.

## Put it online

The website is a folder of plain files. The home page and guides can show ads. The editor never does: an ad's code could read the document that's open, and the page would have to allow outside connections.

See it on your computer first, with boxes where the ads would go. Then open http://localhost:4173.

```bash
npm run site:preview
```

**1. Settings.** Fill in `site/config.json`. Everything in it ends up on the public site.

| Setting | What it is |
|---|---|
| `url` | The site's address, such as `https://example.com`. Required. |
| `contactEmail` | Where visitors can write to you. Required. |
| `operator` | Who runs the site. Many countries require a business to say so. |
| `adsense` | Leave blank until Google has approved the site. |

**2. Your own domain.** Google's help pages say [subdomains are only accepted on its partner sites](https://support.google.com/adsense/answer/2784438), so a free address such as `something.pages.dev` is not enough for ads.

**3. Hosting.** Any host for plain files works if it reads a [`_headers` file](https://developers.cloudflare.com/pages/configuration/headers/), such as Cloudflare Pages or Netlify. GitHub Pages doesn't read one, and [isn't meant for running a business](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

- Build command: `npm run site`
- Output folder: `dist/site`

Leave the host's own analytics and script features off for `/editor/`. The editor blocks them.

**4. Ads.** Apply to [AdSense](https://adsense.google.com) with the live site. Approval is Google's decision.

- Put the publisher ID (`pub-` and 16 digits) in `publisherId`. The build then adds Google's code to the home page and guides, and writes `ads.txt`.
- Create three display ad units and put their numbers in `homeSlot`, `guideSlot` and `guideEndSlot`.
- Turn on a consent message under Privacy & messaging. Google [requires one](https://support.google.com/adsense/answer/13554116) for personalized ads in the EEA, the UK and Switzerland.
- Keep Auto ads off. They can appear over buttons and menus.

**5. Legal pages.** `site/pages/privacy.html` and `terms.html` are a starting point, not legal advice. Have someone who knows the rules where you live check them.

## What it doesn't do

- Change the existing text or pictures in a PDF, or recognize text in scans (OCR).
- Keep text selectable on blacked-out pages, because they become pictures.
- Keep the form fields of files you add to another one. Their answers are kept as plain text on the page.
- Run scripts inside forms, so automatic totals don't update. Old XFA forms may be incomplete.
- Keep certificate-based signatures valid. Saving any change breaks them, and the app warns you.
- Apply color profiles, so colors in print-ready files can look slightly different on screen.

## Development

| Command | What it does |
|---|---|
| `npm run build` | Builds `dist/pagewright.html` |
| `npm run site` | Builds the website in `dist/site` |
| `npm run site:preview` | Builds the website without settings and shows it on your computer |
| `npm run typecheck` | Checks types |
| `npm test` | Tests the PDF engine |
| `npm run test:e2e` | Builds, then tests the app and the website in Chromium |

`site` holds the website's text and styles, and `site/editor-*.webp` are screenshots of the editor to replace when it changes. `src/engine` reads and writes PDFs with [pdf-lib](https://github.com/cantoo-scribe/pdf-lib) in a background worker. `src/renderer` is the interface and shows pages with [PDF.js](https://github.com/mozilla/pdf.js).

`npm test` needs [qpdf](https://github.com/qpdf/qpdf) installed, to check saved files with a second PDF tool. The browser tests use it when it's there. GitHub runs the type check and both sets of tests on every push.

The licenses of everything included are in the app, under Help.
