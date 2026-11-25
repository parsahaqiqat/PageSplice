# Third-party notices

- **Alexandria**: supplied in `Alexandria/`, SIL Open Font License 1.1. The
  original OFL is also bundled at `apps/desktop/public/fonts/OFL.txt` and
  `licenses/alexandria/OFL.txt`. PDF generation embeds subsets of the supplied
  unmodified static Regular/SemiBold faces; provenance is recorded with the assets.
- **IBM Plex Sans and IBM Plex Mono**: SIL Open Font License 1.1. PageSplice
  bundles the supplied unmodified fonts and their notices in `apps/desktop/public/fonts/`.
- **PDFium**: BSD-style license and many third-party notices. The exact pinned
  distribution's complete `LICENSE` is staged beside its library and bundled in
  desktop resources. Preserve this file in CLI archives and installers.
- **pdfium-render**: MIT OR Apache-2.0; pinned at 0.9.5 in Cargo.lock.
- **PDF Oxide**: MIT OR Apache-2.0, pinned at 0.3.78. This open-source Rust
  project provides structured PDF-to-Markdown extraction and native PDF writing. OCR, ML, rendering and
  network features are disabled. Upstream notices and trademark terms are in
  `licenses/pdf-oxide/` and accompany native packages.
- **pulldown-cmark**: MIT, pinned at 0.13.6, a small native CommonMark parser.
  Default features are disabled. License retained in `licenses/pulldown-cmark/`.
- **rmcp**: Apache-2.0, pinned at 3.11.0, the official MCP Rust SDK. Its license
  is retained in `licenses/rmcp/`.
- **Raster image imports**: image 0.25.10 (MIT OR Apache-2.0) supplies bounded
  PNG/JPEG/WebP/GIF/BMP/TIFF decoding. The added image-webp 0.2.4 and gif 0.14.2
  crates use MIT OR Apache-2.0; color_quant 1.1.0 uses MIT. Their licenses are
  retained under their versioned folders in `licenses/`.
- **Optional desktop AI chat**: reqwest 0.13.5 (MIT OR Apache-2.0), keyring 3.6.3
  (MIT OR Apache-2.0), zeroize 1.9.2 (MIT OR Apache-2.0), and rustls 0.23.46
  (Apache-2.0 OR ISC OR MIT) provide native HTTPS and credential handling.
  rustls uses aws-lc-rs 1.19.0 and aws-lc-sys 0.47.0 (Apache-2.0 AND ISC,
  with bundled AWS-LC third-party notices). Their notices are retained in `licenses/`.
  react-markdown 10.1.0 and remark-gfm 4.0.1 (MIT) render answers in a lazy-loaded
  UI chunk. Keys are supplied by the user; no model or cloud SDK is bundled.
- **Chartaab design tokens, symbol, icon sprite and app icon**: supplied by the project owner. No independent open-source artwork
  license is asserted. Obtain public redistribution permission before release.
- **Tauri, React, Vite and other dependencies**: retain upstream licenses.
  A complete transitive license/SBOM audit is required before distribution.

No optional ML models, OCR engines, MuPDF/PyMuPDF or Docling runtimes are bundled.
