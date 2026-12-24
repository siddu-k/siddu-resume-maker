# Resume Builder

A fast, zero-build, two-panel **ATS-ready Resume Studio** built with plain HTML, CSS, and JavaScript. Edit directly on an A4 canvas, organize sections from the sidebar, autosave locally, and export clean **PDF** and **native OpenXML `.DOCX`** files—with no backend, no database, and no build step required.

## Features

- **Two-Panel Studio Workbench**
  - **Left Inspector Panel**: Export actions, live **A4 Page Fit** meter (with overflow warning and on-canvas page-break guide), template and spacing controls, section organizer, and JSON backup tools.
  - **Right Document Stage**: Centered A4 (`210 × 297 mm`) canvas with filename preview and zoom controls (`70%`–`125%` + `Fit`).
- **ATS-Friendly Exports**
  - **Native OpenXML `.DOCX` Generator** ([js/exporter.js](js/exporter.js)): Produces genuine PKZIP Deflate-compressed WordprocessingML documents with linear tab-stopped paragraphs, real Word bullets, and external hyperlinks—no tables or MHT `altChunk` wrappers that break ATS parsers.
  - **Print / Save as PDF**: Clean `@media print` A4 rules with a quick visual reminder to pick **"Save as PDF"** (rather than *Microsoft Print to PDF* or *OneNote*) so text and links remain machine-readable.
  - **ATS Check & Text Preview**: Inspect live readiness checks and view/copy the exact linear plain text extracted by ATS parsers.
- **Templates & Customization**
  - Switch between **Current** (`Arial`) and **Classic** (`Times New Roman`, Education-first DOM order).
  - Adjust **Spacing density** (`Compact`, `Normal`, `Relaxed`).
  - Toggle **Show role title** and **Blue section headings** (both default to `false` for role title and `true` for blue headings).
  - Show, hide, reorder (`↑` / `↓`), jump to, and add items to any section—including an optional **Summary** and **Languages Known** section.
- **Inline WYSIWYG Editing**
  - Click directly on any text on the resume to edit.
  - Floating toolbar supports **Bold**, **Italic**, **Underline**, **Font Size**, and **Link Embedding** (`✓` apply / `Enter`, unlink, and `✕` cancel / `Esc`) with safe URL normalization.
  - Smart bullets: press `Enter` inside a bullet to add another, or `Backspace` on an empty bullet to remove it.
  - Plain-text paste strips messy external formatting automatically.
- **Local-First & Portable**
  - Automatic debounced `localStorage` autosave (`siddu_resume_builder_v5`).
  - **Export JSON**, **Import JSON** (schema-validated and XSS-sanitized), and **Reset default**.
  - Works directly via `file://` as well as on any static host.

## Project Structure

```text
.
├── index.html                        # App shell, sidebar inspector, modals, floating toolbar
├── css/
│   └── styles.css                    # Two-panel studio theme, Current/Classic templates, print rules
├── data/
│   └── default-resume.json           # Canonical importable resume JSON schema (v5)
├── js/
│   ├── default-data.js               # DEFAULT_RESUME, ITEM_TEMPLATES, SUMMARY_SECTION_TEMPLATE
│   ├── storage.js                    # Validation, rich-text sanitizer, localStorage & JSON I/O
│   ├── renderer.js                   # JSON → DOM rendering, sidebar organizer, live DOM → JSON sync
│   ├── toolbar.js                    # Floating formatting & link-embedding toolbar, bullet UX
│   ├── exporter.js                   # Native OpenXML .DOCX builder & ATS readiness analyzer
│   └── app.js                        # Main controller, autosave, zoom, page-fit meter, modals
├── Screenshot 2026-12-24 194757.png  # "Save as PDF" dropdown reminder shown in print modal
└── README.md
```

## Quick Start

### Open Directly
Double-click `index.html` to launch it immediately in your browser—no installation or build step needed.

### Serve Locally (Optional)
```bash
python -m http.server 8000
```
Then open `http://localhost:8000`.

### Deploy
Host directly as a static site on **GitHub Pages**, **Cloudflare Pages**, **Netlify**, or **Vercel**—publish the repository root with no build command.

## Customizing the Default Resume

To change the built-in default content (used on first load and after clicking **Reset default**):

1. Update both `data/default-resume.json` and `window.ResumeApp.DEFAULT_RESUME` in `js/default-data.js` so they stay in sync.
2. Bump `schemaVersion` in both files and `STORAGE_KEY` in `js/storage.js` if you want existing browser caches to refresh automatically.
3. Alternatively, edit directly in the UI and use **Export JSON** / **Import JSON** to manage multiple versions.

## Contributing

Contributions, bug reports, and feature suggestions are welcome!

- Repository: [siddu-k/siddu-resume-maker](https://github.com/siddu-k/siddu-resume-maker)
- Open an issue or submit a pull request—keep changes zero-build and ensure `data/default-resume.json` matches `js/default-data.js`.
