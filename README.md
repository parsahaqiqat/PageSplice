# PageSplice

**A Chartaab product**

PageSplice is a local-first PDF workspace for macOS, Windows, and Linux, with a
standalone command-line interface and local tools for AI agents. Built with Tauri 2,
React, Rust, and PDFium, it keeps reading, editing, conversion, and file operations
on the user's device. Optional AI chat sends a selected PDF only when the user asks
a question.

The project is under active development. Releases and platform support are documented
in [the changelog](CHANGELOG.md) and [validation record](docs/VALIDATION.md).

The GUI supports five-colour highlights in both workspace and Pages only views.
Drop supported raster images into an open PDF to add them as new pages; drop
between thumbnails to choose the position. Undo/redo and Save as include them.

## Ask PDF

In **Workspace**, open a PDF and choose **Ask PDF** in the toolbar. The sidebar
is hidden in **Pages only**. In **Settings → AI providers**, choose OpenAI,
Anthropic, Google Gemini, or **Custom provider**, then set the **Base URL** and your
own API key. The built-in provider options use their native APIs; Custom provider
uses OpenAI-compatible Chat Completions for third-party services and local servers.
The selected model must support tool calling; vision is needed only for page images.
HTTP is supported for loopback local servers; remote endpoints require HTTPS.

Keys are separate for every provider/base URL and remembered in the system's
credential store. Uncheck Remember key for session use; a session replacement
leaves any previously saved key intact. Remove key clears the current session and
saved credential when the vault is accessible. A local Custom endpoint can run
without a key. Account/API keys links open the provider's website to sign in and
create an API key; ChatGPT/Claude subscription sign-in does not authenticate these
APIs. See [OpenAI API authentication](https://learn.chatgpt.com/docs/auth) and
[Anthropic authentication](https://platform.claude.com/docs/en/manage-claude/authentication).

Choose **Load models**, select a model, or enter its model ID. Use a PDF/vision
model for the built-in providers, or a tool-capable model for Custom provider.
Each Send gives the model the current PDF snapshot and relevant recent chat turns.
The native PDF APIs attach the PDF directly; compatible models access the same
snapshot through four read-only tools: PDF info, page text, phrase search, and page
images. The model can inspect text, scans, diagrams, and tables without access to
other files. Vision is required for page images. Unsaved page order, highlights,
and added images are included. Choose **Selected pages** to limit sharing. The
snapshot stays fixed during each answer and is limited to 100 pages / 12 MiB.

**New chat** adds an independent conversation for this PDF. Use the chat dropdown
to switch, rename, or delete chats; deletion has Undo. Each open PDF has its own
chat list, drafts, provider/model, and page scope. Up to 20 chats and 100 messages
per chat are kept in memory; closing the PDF or app discards them. Answers stream,
Stop cancels, and page references jump to the cited page. Switching chats or PDFs,
or closing the sidebar, stops an active request. Provider API access, billing,
model capabilities, and data policies apply. AI is desktop-only; the standalone
CLI and MCP server remain offline.

## Run locally

Install Node 24+, pnpm 11.25.0, stable Rust with rustfmt/clippy, and the
[Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/).
On macOS, Xcode Command Line Tools are required.

```sh
pnpm install --frozen-lockfile
pnpm pdfium:stage
pnpm desktop
```

On this workspace's macOS host, `./dev.sh` also reuses the available Codex Node
runtime and local Rust toolchain when they are not on the shell PATH.

`pnpm dev` previews the frontend in a browser. PDF operations run in the native
desktop app. The welcome screen includes a bundled five-page sample document.

## Current functionality

- English-only desktop interface, native PDF rendering, multiple tabs, lazy
  virtualized thumbnails, progressive previews and bounded caches.
- Four reading layouts: one page, one page continuous (default), two pages,
  and two pages continuous. The viewer renders nearby pages only.
- Light, dark and system appearance, with saved preferences.
- Single/range/disjoint selection; cross-tab copy/paste, insertion, delete and reorder.
- Preview-style document workspace with a filename toolbar, thumbnail toggle and
  automatic page fitting.
- Drag any thumbnail between pages, with a clear insertion line and edge scrolling,
  or use Move to choose a new starting position.
- 100 undo steps, dirty state, close confirmation, page navigation and zoom.
- PDF file association and a macOS **Preferences → Default PDF reader → Make default**
  action, using the system consent flow (macOS 12+).
- Embedded-text search and a selectable-text panel beside the rendered page.
- Save As with same-filesystem temporary output, overwrite confirmation, source
  fingerprint checks, reopen/count/geometry/text and 240px visual verification.
- Insert PNG, JPEG, WebP, GIF, BMP and TIFF images onto a PDF page. Drag to move,
  use the corner to resize, undo changes and save images into a new PDF.
- Agent-readable Markdown through bundled PDF Oxide, with detected tables,
  typography cleanup, source/page references, timing and scan warnings.
- Markdown to clean A4 PDF with Chartaab print tokens, embedded Alexandria,
  automatic pagination, tables and selectable text. Use **Convert** in the GUI.
- Standalone CLI with JSON, dry-run plans and explicit output/overwrite policy.
- Seven local MCP tools and a portable [PageSplice skill](skills/pagesplice/SKILL.md).
- Real Chartaab Specimen tokens and app icon; bundled Alexandria variable font.

Source PDFs are held as immutable in-memory snapshots. Page copying retains source
data when its tab closes. A changed source file blocks export rather than silently
using changed contents.

## CLI

Extract the CLI package for your system. From that folder, run `./install.sh`
on macOS/Linux or `.\install.ps1` in Windows PowerShell. No administrator access,
Rust, Node, Python or API key is needed. Add the printed `bin` directory to PATH
if needed, then open a new terminal and run `pagesplice doctor`.

Quick conversion: `pagesplice convert notes.md` creates `notes.pdf`, and
`pagesplice convert report.pdf` creates `report.md`. Run `pagesplice --help` for
capabilities and examples. In the GUI, the home screen offers both conversions;
appearance is controlled only in **Settings → Appearance**.

```sh
pagesplice doctor
pagesplice open report.pdf
pagesplice convert report.pdf -o report-notes.md
pagesplice convert notes.md -o clean.pdf
pagesplice pages insert report.pdf --from appendix.pdf --pages 1,3 --before 2 -o combined.pdf --dry-run --json
pagesplice pages insert report.pdf --from appendix.pdf --pages 1,3 --before 2 -o combined.pdf
pagesplice agent install codex
pagesplice agent install chatgpt
pagesplice agent install claude-code
pagesplice agent config claude --allow-root /absolute/workspace
```

`--engine fast` (default) uses PDF Oxide 0.3.78, compiled into the executable with
OCR/ML/network features disabled. `--engine text` keeps the lightweight PDFium
text-only path. Neither needs Python, Java, models or an API key. Scanned-only PDFs
report `NO_TEXT_LAYER`; complex tables/figures still need review.

`pnpm package:cli` creates a portable CLI folder and `.tar.gz` download under
`artifacts/` (Windows uses `.zip`), with user-local installers/uninstallers,
quick-start guide, MCP configuration, skill upload ZIP, matching PDFium library, licenses
and checksums. Extract it and run `./install.sh` (no administrator access), or
use `./pagesplice` directly from the folder. `pnpm test:package` checks installation,
upgrades, conversion, corruption/conflict rejection and uninstall in a temporary
directory, including agent setup and all seven MCP tools through the installed
command. The executable works from another directory or its installed PATH link.
`pnpm package:agents` separately creates `pagesplice-skill-VERSION.zip` for Claude's
skill upload. See [ChatGPT, Codex, Claude and Claude Code setup](docs/agents.md).
Skills require a CLI or MCP runtime in the agent's environment; cloud chats do
not gain access to local files merely by loading the skill.

On macOS, `pnpm package:desktop` creates a drag-to-Applications `.dmg` with a short
installation guide and download checksum. These are local development packages;
publisher signing/notarization and clean-machine validation remain release gates.

The desktop search marks every matching phrase on the PDF and in result snippets.
**Pages only** hides the editing interface for reading, with optional thumbnails
and controls revealed at the top edge. Escape returns to the workspace.
Choose the opening mode in **Settings → Default PDF view**. Your saved default
persists across launches and is independent of temporary view changes.
Choose **Highlight text**, pick yellow, green, blue, pink or purple, and drag across
embedded text on a page. Highlights support undo/redo and **Save as** writes real,
printable PDF annotations to a new file. In highlight mode, the small × removes
a highlight added in the current workspace. Existing saved annotations remain
visible when reopening. Scanned pages have no selectable text without OCR.
See [agent/tool configuration](docs/mcp.md) and [conversion details](docs/conversion.md).

Public page numbers start at 1. Move destinations refer to the sequence after
removing the selected pages. `--after 0` means the beginning. Existing outputs
require `--overwrite`; signed input requires `--acknowledge-signatures`.
See [CLI details](docs/cli.md).

Release-mode CLI builds deliberately do not search development source paths.
Place the architecture-matched PDFium library beside the executable, or set
`PAGESPLICE_PDFIUM_PATH` to a trusted library directory. See [native setup](docs/native.md).

## Design system

The application runs offline using committed snapshots in `design/`. To refresh:

```sh
cp .env.example .env.local
# Set SPECIMEN_API_TOKEN in .env.local; never use a VITE_ variable for it.
pnpm design:sync
node --env-file=.env.local scripts/sync-specimen-assets.mjs
```

The key is build-only and never enters the app. Asset provenance and SHA-256
digests are recorded in `design/asset-manifest.json`. Alexandria is supplied under
its bundled SIL Open Font License. See [design integration](docs/design-system.md).

## Verify

```sh
pnpm test
pnpm build
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
cargo build -p pagesplice-pdf --example test_bridge
pnpm exec playwright install chromium
pnpm exec playwright test
pnpm test:mcp
pnpm audit
node scripts/check-secrets.mjs
```

UI tests invoke the real Rust/PDFium service through a test-only stdio harness;
file dialogs are simulated. The installed macOS application has also been
manually smoke-tested. See [validation evidence and limits](docs/VALIDATION.md).

## Still to implement

Optional OCR/Docling, a broader Markdown fidelity corpus, multiwindow workflows,
crash recovery, native platform validation beyond macOS ARM64 and production
signing/notarization and release hardening.
The other five OS/CPU combinations have not been installed or tested.

`pnpm benchmark` measures opening, rendering, editing, Markdown and verified saving
on a deterministic 1,000-page fixture. See [performance scope](docs/performance.md).

See [the implementation plan](docs/IMPLEMENTATION_PLAN.md). Do not treat
compilation or the pinned download matrix as verified platform support.

## Licensing

Original PageSplice code is offered under MIT OR Apache-2.0. Alexandria and
PDFium retain their own licenses. The supplied Chartaab brand assets are used at
the project owner's request; public redistribution permission must be confirmed
before a public release. See [third-party notices](THIRD_PARTY_NOTICES.md).

## Company

PageSplice is developed by **Chartaab**. The product uses Chartaab design tokens and
the Alexandria typeface. See [third-party notices](THIRD_PARTY_NOTICES.md) and the
included license files for dependency and asset notices.
