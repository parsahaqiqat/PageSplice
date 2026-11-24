# PageSplice implementation plan

The supplied specification is the product contract. This plan records incremental
implementation and evidence; unchecked tasks are not shipped capabilities.

## First vertical slice (0.1.0 development)

1. Bootstrap Rust workspace, React/Vite and Tauri 2, lock dependencies.
2. Resolve Chartaab via authenticated Specimen reads; snapshot real tokens and
   versioned app icons. Bundle the supplied Alexandria variable font.
3. Pin PDFium 8125 with upstream SHA-256 digests for all six targets. Prove native
   open, render, import, save and reopen on this macOS ARM64 development host.
4. Implement stable page identities, non-destructive plans, range validation,
   cross-document clipboard, history and transactional output.
5. Connect desktop tabs, virtualized thumbnails, page preview, selection,
   insertion, deletion, moving, undo/redo, zoom, search and Save As to Rust.
6. Expose shared operations through a standalone Clap CLI, JSON and dry run.
7. Add honest embedded-text Markdown export with scan diagnostics.
8. Verify domain invariants, native structural output, frontend compilation,
   token-sync error handling and representative end-to-end editing.

## Follow-up milestones and release gates

- Broader geometry/reading-order/RTL/table conversion corpus and quality report.
- Optional Docling/OCR adapter with consent, timeouts and cancellation.
- Peak RSS profiling and image-heavy/malformed PDF performance corpus.
- Advanced PDF fidelity corpus: forms, links, annotations, tags and signatures.
- File-association installer testing on Windows/Linux, multiwindow clipboard and crash recovery.
- Six native installer smoke runs; signatures/notarization and notices/SBOM.
- Publisher-owned application ID and licensing review before public distribution.

Cross-compilation and downloaded binaries do not establish platform support.
See `docs/VALIDATION.md` for observed checks and remaining gaps.

## Follow-up implementation — 19 November 2026

Completed the English-only UI audit, keyboard cross-tab editing/closed-source
retention tests, source reference eviction, progressive/prioritized rendering,
batched native page imports, shared CLI/tool file operations, PDF Oxide 0.3.78
structured conversion, rmcp 3.11.0 stdio tools, permitted-root/symlink policy,
portable skill, dependency and accessibility checks, and a reproducible optimized
1,000-page benchmark. Standalone CLI packaging includes PDFium and notices.

Resolved encrypted-input normalization and general-copy vs accessibility permission
handling, including modern AES R6 fixtures. Production platform/release gates and
the dependency maintenance findings remain explicit in the validation record.

## Reader controls — 19 November 2026

Implemented all four reading layouts, defaulting to one page continuous, with
virtualized page/spread rows and a synchronized page indicator. Layout and theme
preferences persist locally. A compact viewer replaces persistent instructional
captions; Move accepts the selected block’s exact final starting position, with
First/Last shortcuts and existing drag boundaries/undo preserved.

The bundle declares PDF support without claiming default priority. macOS 12+
Preferences can query or request the default PDF reader through NSWorkspace and
the system consent callback. Other platforms show system-settings instructions;
their installer/association flows remain native release gates.

## Bidirectional documents and direct thumbnail moves

Added PDF Oxide-backed Markdown-to-PDF with the small pulldown-cmark parser,
Chartaab print tokens, embedded Alexandria subsets and bounded pagination. GUI,
CLI and a seventh MCP tool share the converter; the portable skill documents it.
Agent Markdown gains table recovery, typography cleanup and source/page provenance.
Disabled upstream untagged-header stripping after a 1,000-page benchmark exposed
its repeated whole-document scans. Tagged artifacts remain filtered.

Reworked the document workspace toward Preview's compact filename/sidebar/canvas
layout. Direct dragging chooses unselected pages, displays an insertion line and
scrolls virtualized thumbnails at the edges; stable page IDs preserve undo/copy
semantics. Automatic page fit follows viewport size and both themes stay token-bound.
