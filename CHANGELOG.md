# Changelog

## 1.0.0 — 12 December 2026

- Publish downloadable installers for macOS, Windows, and Linux on ARM64 and x64.
- Include portable CLI packages, the agent skill, and SHA-256 checksums.
- Save multiple AI models and reuse provider connections across app restarts.
- Credit CharTaab in the application and package metadata.

- Open PDFs at Fit width for easier reading. Each open tab keeps its own zoom.
- Restore the 10–250% manual zoom range while allowing automatic fitting down to 5%.
- Update cookie and url to patched versions and audit Rust dependencies in CI.
- Use the standalone Node runtime for local development when the shell resolves
  to an app runtime that cannot load third-party native modules.

## 0.3.0 — 25 November 2026

- Apply the PageSplice sub-brand across Home, document tabs, the workspace,
  Pages only, and Windows installer artwork.
- Put reading controls in the workspace toolbar, add zoom to Pages only, and
  make thumbnail selection, paste position, and unsaved changes easier to see.

## 0.2.0 — 25 November 2026

- Ask PDF can propose new pages. Review the draft and insertion position, then
  add the pages to the workspace as one undoable edit.
- PageSplice bundles its Chartaab design assets. The project links to the
  [Chartaab website](https://chartaab.ir).

## 0.1.0 — development, 19 November 2026

- Removed the Ask PDF welcome heading, description, and suggested prompts. Opening
  a chat now shows the conversation directly and focuses the message composer.

- Clarified hosted Custom provider setup with base URL, endpoint-scoped credentials,
  typed/discovered tool-capable models, intact third-party model IDs and friendly
  names. Verified authenticated custom-provider PDF tool calls and model switching.

- Extended Workspace Ask PDF with independent named chats per open PDF, chat
  switching/deletion/Undo, native provider account links, custom API base URLs,
  endpoint-isolated keys, and optional anonymous local OpenAI-compatible models.
- Added bounded read-only PDF tools for metadata, page text, phrase search, and
  page images across OpenAI/Claude/Gemini/compatible streaming protocols. Each
  answer uses a frozen snapshot of the exact current PDF, including unsaved edits.

- Added image insertion on PDF pages with PNG/JPEG/WebP/GIF/BMP/TIFF support,
  draggable placements, aspect-preserving resizing, keyboard controls, undo/redo,
  thumbnail previews and verified PDF saving. Preserved PNG alpha, camera EXIF
  orientation and JPEG compression with shared, bounded image snapshots.
- Completed CLI/agent distribution workflows: readable terminal results, validated
  desktop launch with `--app` and dry-run, managed skill install/remove with backups,
  per-client MCP configuration output, portable Claude skill ZIP and setup guides
  for ChatGPT, Codex, Claude and Claude Code. Added Windows PowerShell installers
  and package installation/MCP smoke checks to the Windows/Linux/macOS CI matrix.
- Added shared Rust page plans, native PDFium adapter, standalone CLI and Tauri UI.
- Added page copy/paste/delete/move, history, guarded exports and basic Markdown.
- Integrated Chartaab design tokens, original icons and Alexandria offline.
- Added native, CLI, property, and UI tests and the staged implementation plan.
- Added English-only UI checks, light/dark accessibility fixes, prioritized
  progressive rendering, batched page imports and source/history reference eviction.
- Added PDF Oxide structured Markdown, six root-scoped rmcp tools and a portable
  PageSplice skill; GUI, CLI and tools share the same file operations.
- Fixed encrypted-PDF conversion and general extraction permission handling for
  modern AES PDFs, with protected/restricted fixtures and safe failure tests.
- Added standalone optimized CLI packaging, a 1,000-page benchmark and dependency
  audit records; patched PostCSS build dependencies to 8.5.33.

- Added four PDF reading layouts with one page continuous as the default,
  virtualized spreads, exact-position page moves, compact viewer controls and
  persistent theme/layout preferences.
- Declared PDF file support and added a macOS 12+ default-reader option using
  AppKit’s system consent flow; exposed Preferences while reading.

- Added native Markdown-to-PDF through GUI, CLI and a seventh MCP tool, using
  token-based typography/color, embedded font subsets, tables and pagination.
- Improved agent Markdown with table recovery, typography cleanup, default page
  provenance and source filenames; added conversion round-trip/layout checks.

- Added direct thumbnail dragging for unselected pages, visible insertion boundaries,
  edge scrolling, virtualized-source cancellation and a compact Preview-style reader.

- Fixed the macOS build-path collision between the CLI and desktop executable.

- Moved appearance controls exclusively into Settings and removed the eye toggles.
- Added native macOS trackpad pinch forwarding to PDF-only zoom, with WebKit and
  Ctrl+wheel fallbacks, duplicate-event suppression and modal gesture gating.
- Shortened GUI copy, added direct home-screen conversions and a labeled Convert
  toolbar button, and expanded CLI help with automatic `convert INPUT` routing.

- Fixed short modal dropdowns with 44px controls, readable text and centered arrows
  while retaining native keyboard/menu behavior.

This is a development milestone. Production installers, optional OCR and a broader
conversion/fidelity corpus remain pending. Linux has an explicit dependency gate.
