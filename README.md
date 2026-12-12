# PageSplice

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/github/readme-header-dark.png">
  <img alt="PageSplice" src="brand/github/readme-header-light.png">
</picture>

**A [CharTaab](https://chartaab.ir) product**

PageSplice is a local-first PDF workspace for macOS, Windows, and Linux, with a
standalone command-line interface and local tools for AI agents. Built with Tauri 2,
React, Rust, and PDFium, it keeps reading, editing, conversion, and file operations
on the user's device. Optional AI chat sends a selected PDF only when the user asks
a question.

## Install PageSplice

Choose your operating system and CPU under **Assets** on GitHub Releases.
Use `arm64` for Apple silicon and other ARM64 systems, or `x64` for 64-bit Intel and AMD systems.
[Download v1.0.0](https://github.com/parsahaqiqat/PageSplice/releases/tag/v1.0.0) · [Install and verify](docs/getting-started.md#install-a-github-release)

| Operating system | ARM64 | x64 (Intel / AMD) |
| --- | --- | --- |
| macOS | [DMG](https://github.com/parsahaqiqat/PageSplice/releases/download/v1.0.0/PageSplice-1.0.0-macos-arm64.dmg) | [DMG](https://github.com/parsahaqiqat/PageSplice/releases/download/v1.0.0/PageSplice-1.0.0-macos-x64.dmg) |
| Windows | [Setup](https://github.com/parsahaqiqat/PageSplice/releases/download/v1.0.0/PageSplice-1.0.0-windows-arm64.setup.exe) | [Setup](https://github.com/parsahaqiqat/PageSplice/releases/download/v1.0.0/PageSplice-1.0.0-windows-x64.setup.exe) |
| Linux | [DEB](https://github.com/parsahaqiqat/PageSplice/releases/download/v1.0.0/PageSplice-1.0.0-linux-arm64.deb) · [AppImage](https://github.com/parsahaqiqat/PageSplice/releases/download/v1.0.0/PageSplice-1.0.0-linux-arm64.AppImage) | [DEB](https://github.com/parsahaqiqat/PageSplice/releases/download/v1.0.0/PageSplice-1.0.0-linux-x64.deb) · [AppImage](https://github.com/parsahaqiqat/PageSplice/releases/download/v1.0.0/PageSplice-1.0.0-linux-x64.AppImage) |

Windows MSI installers, standalone CLI packages, the agent skill, and SHA-256
checksums are also included under **Assets**. Downloads become available after
all six GitHub Actions builds and upload checks succeed.

## Ask PDF

Connect your own AI provider and ask questions about any PDF open in PageSplice.
Save several models and switch between them in **Ask PDF**.

In **Workspace**, open a PDF and choose **Ask PDF** in the toolbar. The sidebar
is hidden in **Pages only**. In **Settings → AI providers**, choose OpenAI,
Anthropic, Google Gemini, or **Custom provider**, then configure the **Base URL**
and provider access. The built-in provider options use their native APIs.
Custom provider uses OpenAI-compatible Chat Completions for third-party services
and local servers.
The selected model must support tool calling; vision is needed only for page images.
HTTP is supported for loopback local servers; remote endpoints require HTTPS.

Connect once in **Settings → AI providers** and leave **Remember token in system
keychain** checked to reuse the connection across PDFs and app restarts.
Credentials are scoped to each provider endpoint. Local custom endpoints can
run without authentication.

Choose **Load models** and select a model, or enter a model ID and choose **Save
model**. Saved models appear in the picker across PDFs and app restarts. Use a
PDF/vision model for the built-in providers, or a tool-capable model for Custom
provider.
Each Send gives the model the current PDF snapshot and relevant recent chat turns.
The native PDF APIs attach the PDF directly; compatible models access the same
snapshot through four read-only tools: PDF info, page text, phrase search, and page
images. The model can inspect text, scans, diagrams, and tables without access to
other files. Vision is required for page images. Unsaved page order, highlights,
and added images are included. Choose **Selected pages** to limit sharing. The
snapshot stays fixed during each answer and is limited to 100 pages / 12 MiB.

Ask the model to draft new pages, for example, “Add a summary after page 2.”
Open **Review proposed pages**, check the content and position, then choose
**Add pages**. The new pages are editable in the workspace. Use **Undo** to remove
them or **Save As** to write the updated PDF.

**New chat** adds an independent conversation for this PDF. Use the chat dropdown
to switch, rename, or delete chats; deletion has Undo. Each open PDF has its own
chat list, drafts, provider/model, and page scope. Up to 20 chats and 100 messages
per chat are kept in memory; closing the PDF or app discards them. Answers stream,
Stop cancels, and page references jump to the cited page. Switching chats or PDFs,
or closing the sidebar, stops an active request. Provider API access, billing,
model capabilities, and data policies apply. AI is desktop-only; the standalone
CLI and MCP server remain offline.

## Run locally

Install Node 24, pnpm 11.25.0, stable Rust with rustfmt/clippy, and the
[Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/).
On macOS, Xcode Command Line Tools are required.

```sh
pnpm install --frozen-lockfile
pnpm pdfium:stage
pnpm desktop
```

`pnpm dev` previews the frontend in a browser. PDF operations run in the native
desktop app. The welcome screen includes a bundled five-page sample document.
[Full source setup and packaging commands](docs/getting-started.md)

## Current functionality

### Read and navigate PDFs

- A native desktop reader for macOS, Windows and Linux, with an English-only
  interface, document tabs, progressive page previews and virtualized thumbnails.
  Nearby pages render on demand and image caches are bounded to keep large files
  responsive.
- Four reading layouts: **One page**, **One page continuous** (default),
  **Two pages**, and **Two pages continuous**. Pick the opening view in Settings.
- A distraction-free **Pages only** view shows the PDF pages without the workspace
  chrome. Thumbnails are optional; reader controls appear when needed, and Escape
  returns to the workspace. Set either view as the default for newly opened PDFs.
- Zoom with the toolbar or a trackpad pinch gesture, jump to a page, and use
  automatic page fitting. The Preview-style workspace keeps the document name,
  pages and reading controls close at hand.
- Search embedded PDF text. Every match is marked on the page and in result
  snippets; a selectable-text panel is available beside the rendered page.
- Open PDFs in PageSplice from the file manager. The app declares PDF support;
  on macOS, Settings can request to become the default reader through the system
  consent flow.

### Edit pages and save documents

- Select one page, a range, or separate pages. Copy and paste pages between open
  PDFs, insert pages, delete selections, and reorder pages by dragging thumbnails
  or choosing a destination. The insertion marker and edge scrolling help place
  pages precisely.
- Add printable text highlights in yellow, green, blue, pink or purple. Drag over
  selectable text, undo or redo edits, and save the annotations into a new PDF.
  Highlights remain visible when the saved PDF is reopened.
- Add PNG, JPEG, WebP, GIF, BMP or TIFF images as new pages by dropping them into
  the document, or place them on a page. Move and resize placed images; undo and
  Save As preserve them in the exported PDF.
- Track unsaved changes, undo and redo up to 100 steps, and confirm before closing
  a modified document. Cross-document page copy keeps its source data available
  if the original tab is closed.
- Save As writes through a temporary file, checks for overwrite and source changes,
  then reopens and validates page count, geometry and text before replacing the
  destination. The original input remains untouched.

### Convert PDF and Markdown

- Convert a PDF to agent-readable Markdown, with source and page references,
  typography cleanup, detected tables, timing and warnings for scanned pages.
  The fast default engine is bundled PDF Oxide; a lightweight PDFium text engine
  is also available. Both engines run offline. Scanned-only PDFs are reported
  when no text layer is present.
- Convert Markdown to a clean, selectable-text A4 PDF using CharTaab print tokens
  and the Alexandria typeface. Pagination keeps paragraphs, code, lists, quotes,
  headings and tables together where they fit, and repeats table headers across
  pages.
- Convert in either direction from the desktop home screen or use the CLI. Pick
  the output path, review conversion warnings and keep existing files protected
  from accidental overwrite.

### Ask questions about a PDF

- In Workspace, open **Ask PDF** and connect OpenAI, Anthropic, Google Gemini or
  a custom OpenAI-compatible endpoint. Choose the endpoint and model in Settings.
- Start multiple independent chats per open PDF, then switch, rename or delete
  them. Answers stream as they arrive; stop an answer at any time and follow page
  references back into the document.
- Each question sends a fixed snapshot of the current PDF and recent chat turns.
  Include the whole document or selected pages. Native provider APIs can receive
  the PDF directly; compatible models can use read-only tools to inspect document
  details, page text, phrase matches and page images. The model cannot browse
  other local files through these tools.

### CLI and AI agent tools

- Install the standalone CLI for macOS, Windows or Linux without administrator
  access, a desktop app, Node, Python or Rust. `pagesplice doctor` checks local
  setup; `pagesplice --help` lists commands and examples.
- Convert `.pdf` to `.md` and `.md` to `.pdf`; inspect document information;
  extract, delete, move and insert pages; and open a PDF in the desktop app.
  Use JSON output, dry-run plans, explicit overwrite protection and signature
  acknowledgement where applicable.
- Run a local stdio MCP server with seven tools for PDF information, page
  extraction, deletion, moving, insertion and both conversion directions. Restrict
  file access to chosen roots; the server has no HTTP port and does not upload PDFs.
- Install the portable PageSplice skill and local tools for ChatGPT desktop, Codex,
  Claude Code and Claude Desktop. Agent integrations call the local CLI/MCP runtime;
  uploading a skill by itself does not give cloud chats access to local files.

### Appearance and visual design

- Set light, dark or system appearance in **Settings → Appearance**. Theme controls
  are kept out of the document toolbar and preview pages.
- The desktop interface uses PageSplice's design tokens and app icon (a CharTaab
  product; the kit is in `brand/`) and the bundled Alexandria variable typeface.
  Markdown-to-PDF exports use the same print palette and font family.

Source PDFs are held as immutable in-memory snapshots. Page copying retains source
data when its tab closes. A changed source file blocks export rather than silently
using changed contents.

## CLI

Extract the CLI package for your system. From that folder, run `./install.sh`
on macOS/Linux or `.\install.ps1` in Windows PowerShell. You can install without
administrator access, Rust, Node, or Python. Add the printed `bin` directory to PATH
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
text-only path. Both are bundled and run offline. Scanned-only PDFs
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

PageSplice bundles CharTaab design tokens and icons alongside Alexandria, which
is licensed under the SIL Open Font License. The desktop themes and PDF print
styles use these local files.
See [design integration](docs/design-system.md).

## Build and release

For a local installer, use the [build commands for your platform](docs/getting-started.md#build-an-installable-package).

Push a `vMAJOR.MINOR.PATCH` tag matching the package, Cargo and Tauri versions to
build native desktop installers and CLI packages for macOS, Linux and Windows on
ARM64 and x64. GitHub publishes a release with checksum sidecars
after all six targets build successfully. You can also dispatch the workflow
from GitHub Actions. [Release targets and publishing steps](docs/releasing.md)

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
cargo audit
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

Original PageSplice code is dual licensed. Choose [MIT](LICENSE-MIT) or
[Apache 2.0](LICENSE-APACHE). Fonts and dependencies retain their own licenses.
CharTaab branding has separate terms. [Third-party notices](THIRD_PARTY_NOTICES.md)

## Company

PageSplice is created and maintained by **[CharTaab](https://chartaab.ir)**.
Visit [chartaab.ir](https://chartaab.ir) to learn more about the company. See
[third-party notices](THIRD_PARTY_NOTICES.md) for dependency and asset notices.
