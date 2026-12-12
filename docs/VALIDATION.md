# Validation record — 21 November 2026

## Observed environment

macOS ARM64 development host, Xcode Command Line Tools, Rust 1.100.0, Node 24.22.3,
pnpm 11.25.0, pdfium-render 0.9.5 and pinned native PDFium chromium/8125.
`file` confirms both the application executable and dylib are Mach-O ARM64.

## Passed locally

- `pnpm build`: strict TypeScript check and Vite production build.
- `pnpm test` checks the bundled design files and their checksums.
- `cargo fmt --all --check` and `cargo clippy --workspace --all-targets -- -D warnings`.
- `cargo test --workspace --locked`: 46 passing Rust tests, including 15 desktop
  tests, 13 Markdown/layout tests, 6 core tests, 7 CLI/agent tests, 1 MCP policy
  test, and 4 native PDF integration scenarios.
- Native integration: cross-document selection/copy/paste/move/delete/undo/redo,
  closed-source retention, structural export/reopen, order and mixed page sizes,
  rendered PNG, text preservation, changed-source rejection, no-clobber output,
  zero-page rejection, symlink-output rejection, password failures/success and
  no-text Markdown rejection without writing an empty file. Follow-up tests cover
  RC4/AES-256 (R6) conversion, general-copy restrictions, edited-plan Markdown
  order, source eviction and cache retention.
- CLI integration: Unicode and spaced paths, one-object JSON, invalid ranges,
  dry-run without output, all four page operations, no silent overwrite,
  source preservation and basic Markdown export.
- CLI/agent distribution: the actual macOS ARM64 archive installs under a prefix
  containing spaces and loads its own PDFium library through the PATH symlink.
  Both conversions, readable terminal output, open dry-run and reinstall pass.
  The installed command also completes real operations through all seven MCP tools.
  Managed skill install/remove is tested for ChatGPT/Codex and Claude Code, with
  project/custom locations, idempotence, backup preservation, edited/extra-file
  protection, unmanaged-directory and symlink rejection. Generated JSON/TOML
  configurations contain absolute executable/root paths and do not change client
  settings. The portable skill passes the skill-creator validator; its ZIP has one
  top-level `pagesplice` folder and packaged references. Archive/file checksums,
  corrupt-package rejection and managed uninstall pass. The installed CLI converted
  a generated note to PDF and back, then `open` launched that PDF in the real macOS
  app; native UI inspection confirmed its filename, one page and rendered document.
  Windows PowerShell installers/ZIP packaging and Windows/Linux/macOS package tests
  are wired into CI; Windows/Linux runs and actual account skill uploads were not
  performed on this host. Cloud chats require their own accessible CLI or tools.
- Image insertion: native tests import PNG, JPEG, WebP, GIF, BMP and TIFF; validate
  saved image objects, transparent PNG pixels, JPEG DCT compression and camera
  EXIF orientation. All four page rotations and offset crop boxes preserve
  display-space placement. Undo/redo, invalid geometry, corrupted/oversized input,
  protected PDFs, independent removal after page copying, source-image deletion,
  clipboard retention and final image-memory eviction pass. Chromium and WebKit
  exercise import, live pointer movement, proportional corner resizing, undo/redo,
  Escape cancellation, keyboard movement/deletion, thumbnails, both appearances,
  accessibility, Save As and reopening the saved PDF. An independent Poppler render
  was inspected; pypdf confirmed image XObjects, PNG soft mask and JPEG DCT filter.
  The actual macOS app was updated, its native picker imported a PNG, keyboard
  controls moved/resized it, and native Save As wrote a new PDF that reopened with
  the image visible. pypdf verified the saved transform and soft mask. The original
  document was restored unchanged at its previous page/zoom. Optimized desktop
  and CLI packages were rebuilt; signature, checksums and CLI installation/MCP
  smoke checks pass. The development `.app` is 34.11 MiB; no model/runtime service
  was added.
- `pnpm exec playwright test`: 2 browser tests. One checks English/ltr and the
  welcome/theme/font; both include axe WCAG A/AA checks in light and dark modes.
  the other uses the **real Rust/PDFium service over a test-only stdio harness**
  for cross-tab keyboard copy/paste, closed-source retention, repeated pastes,
  undo identity, Save As, reopen, search, Markdown, empty-document save rejection,
  unsaved-close cancellation and multi-file opening.
  The same tests now exercise all four reading layouts, odd final spreads,
  drag and exact-position moves with undo, default-reader invocation only after
  a click, theme/layout persistence, and 1,000-page virtualized scrolling and
  jumps with fewer than ten main page nodes. Both themes also pass axe at the
  880×620 minimum window size. Native file dialogs and default-reader responses
  are simulated in those tests.
- Native `.app` bundle built using `tauri build --debug --bundles app`, including
  PDFium, its upstream license, sample PDF, font and the original Chartaab icon.
- Manual native smoke: app launched, sample rendered, page selection/copy/delete
  updated the count, undo restored the original count and cleared dirty state.
- Follow-up optimized native smoke: the real macOS save panel exported the bundled
  five-page sample to Markdown and returned to ready state with a 14ms conversion
  report. This caught and fixed an extra parent-directory open that could block
  completion under macOS file-grant/TCC rules after the output had already saved.
  macOS now records the directory-durability limitation and avoids that extra access.
- Updated optimized native smoke: all four reading choices are exposed, two-page
  continuous rendering works, scrolling advances the page indicator, dark/light
  controls work, and Preferences reads native default-reader status and enables
  the user-triggered action. The built Info.plist declares PDF support with
  Alternate rank and macOS 12.0 minimum. Host default-reader changes were not made.
- Native macOS menu smoke in an isolated app instance: File → Open Example,
  Pages → Copy Pages, `⇧⌘V` paste, `⌥⌘Z` undo, View → Two Pages and
  PageSplice → Settings all worked. Save/export/close and paste/undo correctly
  started disabled when unavailable. `⌘Q` after a page edit showed the native
  unsaved-changes prompt; Cancel preserved the six-page document, and undo
  restored its original five pages and clean state. The user's existing app
  instance was left untouched. Chromium and WebKit UI tests also cover native
  menu event routing, selection/clipboard/undo state, modal gating, saving,
  thumbnails, reading layouts, Settings, Help and cancelled Quit.
- Pinch zoom: Chromium and WebKit tests dispatch cumulative WebKit gesture
  events and Ctrl+wheel input through the actual reader listeners. They cover
  zoom in/out, frame coalescing, duplicate wheel suppression during a gesture,
  10–250% limits, four reading layouts, unchanged toolbar geometry and ordinary
  wheel scrolling. A pinch on page 999 of a 1,000-page PDF preserves the focal
  document position and keeps fewer than six rendered page nodes. Physical
  trackpad input is not synthesized by this automation. The optimized app was
  rebuilt and its local ad-hoc signature verified.
- Native macOS pinch forwarding: Chromium and WebKit also exercise AppKit-style
  incremental deltas through Tauri's event listener, including coalesced zoom
  in/out, duplicate DOM/wheel suppression and both PDF views. Opening Settings
  clears the native gesture region and disables underlying PDF zoom. The Rust
  region-boundary test, desktop Clippy, TypeScript and both UI suites pass.
  The running app was an outdated debug bundle with an eye/theme toggle; it was
  closed cleanly, preserved as a backup and replaced with the optimized build.
  Native UI inspection confirms the eye toggle is gone, Appearance is in Settings,
  and the existing PDF was reopened on page 1 at its previous 134% zoom. The app
  and rebuilt DMG pass signature/package checks. Physical trackpad input remains
  a hands-on validation step; this automation cannot synthesize that gesture.
- Search/highlights: Chromium and WebKit exercise multiple on-page search marks,
  marked snippets and clearing stale matches. The real PDFium service supplies
  selection coordinates; mouse dragging creates a highlight. All five colours,
  undo/redo, removal, saving and reopening pass, including accessibility checks.
  Native tests check valid annotation bounds, type, text, print flags, visible
  rendering, page clipboard preservation and independent removal after copying.
  A five-colour saved sample was inspected through both PDFium and Poppler;
  pypdf confirmed its `/Highlight`, `/Rect`, `/QuadPoints`, `/C` and print flags.
- Packaging: the CLI `.tar.gz` includes all libraries, guides, installers, skill
  and MCP template with per-file and archive checksums. A temporary installation
  under a path containing spaces passed native loading, both conversion
  directions, reinstall, unrelated-command protection, corrupt-package rejection
  and uninstall. The installed symlink resolves the actual executable's library.
  The desktop `.dmg` includes the app, Applications link and concise guide;
  `hdiutil verify` and local ad-hoc app signature verification passed.
- App dropdowns: all HTML selects were replaced with a shared app-rendered
  combobox/listbox, including Settings, conversion, Markdown engine, reading
  layouts and compact zoom. A third UI test checks 44px fields/40px menu rows,
  theme colours, keyboard selection/type-ahead, Escape closing only the popup,
  Tab/outside-click dismissal, focus restoration and the 880×620 viewport.
  Open light/dark menus pass axe checks; reader controls are 32px and both
  conversion directions remain covered through the real native test service.
- Markdown pagination: seven additional layout regressions cover whole
  paragraphs/code/quotes, multi-paragraph/nested list items, short sections and
  exact fits, whole small tables, repeated large-table headers, oversized text
  with two-line fragments, heading chains and explicit oversized-row/header
  failures. Native PDFium integration checks the start/end markers of 38 units
  on actual written PDF pages. The seven-page visual sample was rendered with
  Poppler and inspected; pypdf confirmed whole-unit page assignments, repeated
  headers and content baselines above the bottom margin. The follow-up
  1,000-section benchmark recorded 126ms engine / 134ms CLI wall time.
- Pages-only view: UI tests check full-height PDF viewing with no document header,
  tabs, editing/reading bars, status bar or text panel; separately remembered
  thumbnails; hidden/revealed controls; layout changes; and preserving the current
  page when returning with Escape. Saved opening preferences survive reload and
  apply to newly opened documents. Temporary/native-menu view switches leave the
  default unchanged. Both light/dark page-only views pass axe and have inspected
  screenshots. The same reader and bounded rendering path are reused.
- Secret-pattern scan: no credentials in project sources or frontend bundle.
- `pnpm test:mcp`: actual stdio initialization, discovery of seven tools, structured
  conversion via PDF Oxide, output order, dry runs, unknown-field rejection,
  no-overwrite and canonical permitted-root/symlink policy.
- Portable skill passed the skill-creator validator. CLI command examples are
  exercised by integration tests; the skill is not auto-installed globally.
- Standalone optimized macOS ARM64 CLI package resolves its sibling PDFium library
  with `PAGESPLICE_PDFIUM_PATH` unset and reports PDF Oxide 0.3.78/MCP availability.
  All packaged SHA-256 checks passed, including converter/SDK licenses and notices.
- `pnpm audit`: zero known advisories after upgrading and overriding PostCSS to
  8.5.33. Token CSS source-map directives are rejected before snapshot acceptance.
- `cargo audit --json`: zero vulnerability-class entries, with **remaining
  informational maintenance/soundness findings**; see `docs/dependency-audit.md`.
- Optimized 1,000-page synthetic benchmark and complete CLI conversion wall time:
  `artifacts/performance.json`; methodology is in `docs/performance.md`.

Screenshots from the browser tests are generated at `artifacts/welcome.png` and
`artifacts/editor.png` (ignored, reproducible). The local development bundle is at
`target/release/bundle/macos/PageSplice.app` (optimized build) and the earlier
debug bundle. The standalone CLI folder is `artifacts/pagesplice-0.1.0-macos-arm64`.

## Limits and unverified gates

This is a tested initial slice, not the completed MVP/release checklist. No
installer has been tested on a clean machine, and no Windows/Linux/x64 build has
been executed here. The CI workflow is supplied but has not run remotely.

The bundle uses a provisional development ID and is not a signed/notarized release.
Application file-open events and command-line arguments are wired, and PDF
support is declared in the bundle. macOS default-reader status and consent-based
requests are implemented; changing the host’s default reader is not an automated
test. Windows/Linux installer association flows remain unverified.

PDF verification covers page count, dimensions, embedded text and exact 240px
render comparison, not all possible document-level semantics. Full links,
annotations, bookmarks, forms, page labels, tagged structure, encryption and
signature fidelity need dedicated fixtures and a published preservation matrix.

The blank no-text fixture is a scan-detection stand-in, not a real OCR corpus.
PDF Oxide now recovers Markdown structure heuristically; complex tables, figures,
equations, RTL/CJK and multicolumn quality still require a broader measured corpus.

Page viewing supports single/facing-page and continuous layouts with virtualized
page rows. Text is selectable in a separate panel, not positioned over the PDF image. Rendering/parsing is on a worker thread rather
than a sandboxed subprocess. In-flight native cancellation, 1,000-page memory
profiling, multiwindow, recovery and optional OCR are future work. Source eviction
and local MCP are implemented. See the implementation plan for remaining milestones.

## Bidirectional conversion and Preview-style reader

Markdown-to-PDF runs in the shared Rust service, CLI `from-md`, GUI Convert dialog
and `markdown_to_pdf` tool. Tests cover printable bounds, repeated table headers,
font glyph failures, new-file/dry-run policy, real PDF reopening/rendering, metadata
omission, conversion round trips and both GUI directions. Agent Markdown includes
safe source/page comments, typography cleanup and no-text diagnostics. Poppler and
native PDFium visual review verified the generated two-page English fixture.
An isolated native QA bundle completed the real Markdown file/save dialogs and
opened the generated PDF (43ms conversion); the user's original app with unsaved
page edits was left running.

The document workspace now uses a compact filename toolbar, native filename title,
thumbnail toggle, automatic page fit, top zoom/layout controls and token-based
light/dark surfaces. Thumbnail dragging accepts an unselected page directly,
shows a live boundary, preserves selected groups and scrolls near the sidebar's
edges. Pointer-up/Escape cleanup also works after a source thumbnail leaves the
virtualized DOM. Drops use stable IDs and the shared undoable page-plan operation.

The optimized app after adding conversion was 32.59 MiB (30.15 MiB before the
converter). No browser/model/Python runtime was added to the product. The latest
synthetic timings are in `docs/benchmark-macos-arm64.json`; they are host-specific.

Internal dragging uses pointer events to avoid native-web-view HTML drag/text
selection differences while retaining Tauri's external-file drop events. Chromium
regressions exercise unselected-page dragging, exact boundaries, sidebar toggling,
edge scrolling after source virtualization and cancellation. Native UI review
confirmed the filename/title, thumbnail layout and fitted PDF; coordinate-drag
automation returned window-lookup errors, so native gesture completion is not
claimed as manually verified.

A macOS case-insensitive build-path collision between `pagesplice` and `PageSplice`
was identified during packaging. The desktop executable is now `pagesplice-desktop`,
while the app bundle keeps its product name. The CLI and GUI can coexist in the
same target folder; standalone package checksums and protocol checks are repeated.

Both Chromium and Playwright WebKit 26 pass the complete UI suite, including
pointer-based thumbnail movement and cancellation after edge scrolling. The test
browser is an external development dependency, not part of the application.
The final desktop bundle is 32.65 MiB with the distinct executable name.

PDF-to-Markdown table recovery remains heuristic: the three-column print fixture
preserves all cell text but some headers can be emitted as separate prose. Do not
interpret a successful conversion as exact table/heading/strikethrough fidelity;
the conversion report exposes this limitation. Markdown-to-PDF visual tables and
repeated print headers are tested independently from extraction heuristics.

To repeat the additional engine check, install the development browser with
`pnpm exec playwright install webkit`, then run
`PAGESPLICE_UI_BROWSER=webkit pnpm test:ui`. The default suite uses Chromium.

## Settings-only appearance and quick conversion

Theme controls are present only in Settings; welcome/document toolbars no longer
contain eye or theme-switch buttons. UI tests change themes through Settings,
verify controls are absent elsewhere, retain persistence/accessibility checks,
and exercise both direct home-screen conversion entries. The PDF toolbar keeps
a labeled Convert action. GUI help/copy is shorter; detailed capabilities and
examples live in CLI `--help`.

The CLI `convert INPUT` infers direction from `.pdf`, `.md` or `.markdown` and
chooses the sibling output extension unless `-o` is provided. Integration tests
cover mixed-case extensions, paths with spaces, dry runs, both real conversion
directions, no-overwrite, unsupported extensions, full help and no-argument help.


## Optional Ask PDF — 20 November 2026

- Native HTTP tests send real POSTs to loopback mock servers for OpenAI Responses,
  Anthropic Messages, and Gemini GenerateContent. They verify header authentication,
  actual base64 PDF attachment fields, chat history, text deltas, completion, error
  sanitization, incomplete streams, split UTF-8/CRLF SSE, model filtering, cancellation
  cleanup, and cancellation arriving before async command startup. No live API was used.
- PDF snapshots preserve reordered/selected pages, standard highlights, and embedded
  images; originals and dirty/history state remain unchanged. Tests reject missing
  selections, restricted extraction, changed source files, and more than 100 pages;
  a selection from an oversized workspace succeeds. Authorized encrypted input is
  rebuilt as a PDF readable without an upload password.
- Chromium and WebKit each pass four UI scenarios. The added AI scenario checks
  explicit Send disclosure, no automatic uploads/model requests, masked key entry,
  no key in localStorage, provider/model selection, recent-turn context, per-document
  chat retention across sidebar close, cancellation, citation navigation controls,
  880×620 layout, light/dark accessibility, and hiding chat in Pages only.
- Packaged macOS app: actual Keychain save with a dummy token, persistence after
  restart, removal, session-only entry, and expiration after a second restart were
  observed in the native UI. No real user/provider key was entered and no document
  was sent to an external provider. All dummy credentials were removed/expired.
- `pnpm audit --audit-level=moderate`: no known vulnerabilities. Source secret scan,
  full Rust tests/clippy, existing conversion/layout tests, and installed CLI/agent/MCP
  package checks pass. macOS CI now runs the native AI tests; remote CI was not run here.
- Production bundle: about 39.05 MiB for the app. The initial JS is about 343 kB
  (106 kB gzip); the 176 kB chat/Markdown chunk (54 kB gzip) loads only on
  opening chat. Native HTTP/TLS initializes on the first network request.

Still unverified: live provider authentication/billing/answers and model capability
availability with user keys; Windows/Linux credential vault behavior. API changes,
model-specific context limits, quota, and provider-side retention remain external
constraints. No claim is made that mock responses validate answer quality.


## Feature and GUI audit — 21 November 2026

Implemented and verified Pages only highlighting: five colours, selection/removal,
undo, Save as, and exported standard PDF annotations share the workspace pipeline.
The palette stays visible and the page receives space below it; at 880×620 neither
the palette nor the document heading is covered. Done/Escape ends highlighting.
A further Escape returns to the workspace.

Image drops add real PDF pages from PNG/JPEG/WebP/GIF/BMP/TIFF in one atomic undo
step. Tests check all six decoders, aspect ratio, transparency, mixed source order,
invalid-batch rollback, permission errors, original-image deletion, clipboard/source
lifetime, save verification, and complete source/asset cleanup. Browser tests exercise
physical-pixel Tauri drag events at 2× scale, thumbnail insertion, undo/redo, saving,
and recovery after deleting the last page. GUI image overlays remain independent.

Fixed three reproduced UI issues: Tab escaping behind Settings after Save key;
Send partly clipped after enlarging chat at minimum window size; and a stale page-0
field after refilling an empty PDF. Browser tests now fail on uncaught runtime errors.
The image-opening test waits for the active document before changing its layout,
removing an asynchronous WebKit test race rather than hiding failures with retries.

Independent PDF checks use Poppler and pypdf: saved image pages render with the
expected four colour regions and transparency; the highlight is a standard
`/Highlight`; Markdown paragraphs/tables render without clipping and use embedded
Alexandria for body text. PDF-to-Markdown remains heuristic and the table structure
is imperfect. A four-section round trip exposed real section headings being
misclassified as running artifacts; retaining those spans fixes the observed loss,
with a native regression. Running headers/footers may remain, as the warning states.

The complete shared/native/CLI suite contains 38 tests (including 13 Markdown tests
and seven desktop tests). Both browser engines pass four scenarios; installed CLI,
agent install/remove/update/conflict behavior, skill validation and all seven MCP
operations pass. Node design-token tests, TypeScript, formatting and strict Clippy
pass. No real AI requests or client account skill uploads were made.

The latest local synthetic 1,000-page benchmark records 50.5ms open, 1.17ms preview,
6.59ms 1600px render, 0.40ms mean move/undo, 471ms native Markdown, 756ms CLI Markdown,
and 412ms verified save. 1,000 Markdown sections produce 143 pages in 129ms engine /
137ms CLI wall time. These are local warm-cache measurements, not latency guarantees.

The macOS ARM64 app and DMG were rebuilt and signature/disk-image checks pass.
The app is about 39.1 MiB; the separate agent/CLI packages remain available.
The final native GUI inspection was interrupted by the Codex desktop update and
its computer-use tool became unavailable. Browser/WebKit screenshots and native
PDF tests verify the new features; the currently running old app was not forcibly
closed or replaced while its unsaved state could not be inspected. Quit PageSplice
before opening the rebuilt release app or installing the DMG.

Remaining limits: Windows/Linux and account-level skill discovery need host testing;
physical trackpad gestures need hands-on checking; AI providers need live key tests;
OCR is unavailable; complex layout extraction and full PDF semantics are not guaranteed.
The dependency audit has zero vulnerability-class findings but retains informational
maintenance warnings and the documented Linux GLib soundness release gate.


## Desktop installation follow-up — 21 November 2026

After computer-use access returned, the older debug bundle was closed from the
app's welcome screen with no open documents, preserved as a backup, and replaced
with the rebuilt release bundle. Its local signature verified. Native UI inspection
confirmed startup and PDF rendering, then the unchanged test document was closed.
The existing local app now includes Pages only highlights and image-page drops.
A physical Finder-to-app drag was not performed because the computer-use tool did
not have approval to access Finder. The native six-format/save tests and simulated
physical-coordinate drop tests remain the evidence for image-page insertion.


## Workspace PDF chat connections and tools — 21 November 2026

- Added endpoint validation and persistence/replacement/restart tests. HTTPS is
  required for remote URLs; loopback HTTP is allowed. Endpoint identity tests prove
  official keys cannot follow a changed host or path. No real vault entries were
  created or modified by automated tests.
- All four protocols complete actual loopback HTTP exchanges: request a page tool,
  read text from a real frozen PDF after closing the workspace, transmit matching
  tool results, and stream a final cited answer. Native OpenAI/Anthropic/Gemini PDF
  attachments are also checked. Local compatible requests omit auth when no key
  is configured. Fragmented tool arguments, hidden reasoning/signature retention,
  malformed/oversized calls, and each protocol's image results are checked.
- Native tools inspect only the supplied snapshot, with metadata, paged text,
  phrase search, and rendered JPEGs. Tests select only A2 from a multi-page PDF,
  close its source, then read/search/render that snapshot; they reject other
  pages, paths, document IDs, and unknown tools.
- Chromium and WebKit each pass four UI scenarios. AI checks cover multiple chats,
  names, switching/deletion/Undo, independent per-PDF books/drafts, key isolation
  after changing endpoint, anonymous local setup, native account-link command,
  cancellation, scope, citations, minimal-window layout, light/dark screenshots,
  accessibility including provider settings, and workspace-only chat visibility.
- TypeScript, rustfmt, warning-free Clippy, ten JS tests, source secret checks,
  production build, and installed CLI/skill/MCP package checks pass.
- Rebuilt the macOS ARM64 app and DMG; application size is 39.35 MiB. Main JS is
  347.41 kB (107.09 kB gzip); chat remains a separate lazy 178.28 kB chunk (54.99 kB
  gzip). No new AI SDK, embedded model, or runtime service was introduced.
- Native GUI inspection verified two chats, the native key/base URL settings and
  all four themed provider choices, actual PDF rendering, and chat absence in
  Pages only. The running debug bundle was refreshed from the signed release.
- These checks use local mock providers and dummy tokens, not paid/live provider
  accounts. Provider authentication, billing, and third-party endpoint/model
  capabilities still need user acceptance with real credentials. Provider account links are provided; consumer ChatGPT/Claude OAuth is not implemented. Chats are
  in memory only and are released when the PDF or app closes. Windows/Linux UI and
  credential stores were not executed on this macOS host.


## Hosted custom providers — 21 November 2026

- Renamed the provider choice to **Custom provider** and clarified that both remote
  and local services use OpenAI-compatible Chat Completions and tool-capable models.
  Model entry/selection hints now describe tool support for compatible providers.
- Model discovery keeps opaque third-party IDs intact (including `models/` prefixes,
  namespaces, `@`, and tags), accepts the provider's friendly `name`, and verifies
  the expected base URL before requesting a catalog. Only Gemini's protocol prefix
  is stripped. Added a regression test for discovered IDs, typed IDs, and Gemini.
- Expanded the UI flow to save an HTTPS third-party endpoint and session key, load
  and select a hosted model, send a question, manually enter a different model ID,
  and ask another question. Checks assert the actual provider/base URL/model/PDF,
  history reset between models, host disclosure, and no key in localStorage.
- The actual HTTP tool-round test covers both an authenticated compatible provider
  and an anonymous local one, preserving the chosen namespaced model ID and using
  the same frozen-PDF page tool before receiving the final answer. Credentials
  appear only in request headers, never prompts or tool results. Tests use local
  mock servers; no real external provider account was accessed.

- Final checks pass: all 46 workspace Rust tests, warning-free Clippy, rustfmt,
  strict TypeScript/production build, four Chromium scenarios, four WebKit
  scenarios, and source/bundle credential checks. The rebuilt ARM64 app is
  39.32 MiB; chat stays lazy-loaded (178.46 kB / 55.05 kB gzip).
- The current native PDF window was actively being used during inspection, so it
  was preserved. The updated release app and DMG are ready; the running older
  debug bundle was not replaced or restarted in this follow-up.


## Direct chat interface — 21 November 2026

- Removed the Ask PDF welcome heading, explanatory paragraph, and suggested
  prompts, together with their unused styles. A new chat opens directly to the
  conversation and focuses the message composer.
- Adapted the existing conversation scenario to type its first question. Strict
  TypeScript and the Chromium/WebKit chat scenarios pass, including provider/model
  setup, typed questions, conversation switching, and keyboard focus handling.

## Repository audit — 2 December 2026

Reviewed the current working tree on macOS ARM64, preserving the existing AI
provider/model changes and CharTaab attribution. Fixed a reproduced manual-zoom
regression: the fit-width refactor had lowered the shared clamp to 5%, violating
the documented 10–250% manual range and failing the browser suite. Manual zoom
now retains 10–250%; automatic fit-width/page retains its 5% minimum. The browser
workflow also covers a 12,000 × 14,400-point page to protect that distinction.

Updated the Rust lockfile from cookie 0.18.2 to 0.18.3 and url 2.5.8 to 2.5.9
(with form_urlencoded 1.2.3) for RUSTSEC-2026-0594 and RUSTSEC-2026-0592. Added a
Rust dependency audit CI job. Fixed the development launcher to select the
standalone Node runtime when an app-signed Node cannot load Rollup's native
module; checked its shell syntax and runtime selection without starting the app.
Formatted two release scripts and checked workflow YAML and local README/docs
links.

Validation performed:

- Production frontend build and strict TypeScript; Prettier and rustfmt; strict
  Clippy for the entire workspace and all targets on this host.
- All 48 Rust tests passed, including native PDF editing/export safety, images,
  Markdown pagination/conversion, AI snapshots/proposed pages, mock HTTP provider
  protocols, endpoint credential isolation, cancellation, CLI, and agent setup.
- Four browser scenarios passed in Chromium and four in WebKit. They cover
  workspace and Pages only reading, zoom, themes, dropdown keyboard controls,
  accessibility, virtualized 1,000-page documents, cross-document editing,
  undo/redo, search, highlights, image placement/page drops, save/reopen,
  conversions, PDF chat/provider/model selection, saved models and restart.
  AI endpoints and native dialogs remain simulated in browser tests; PDF
  operations use the real Rust/PDFium bridge.
- Standalone MCP integration passed: all seven tools, schema/allowed-root
  validation, symlinks, dry runs, and no-overwrite checks.
- Rebuilt the optimized macOS ARM64 CLI and portable skill archive. Installed
  package checks passed for checksums, install/reinstall, native PDF engine,
  conversions, agent install/remove/config, every MCP tool, conflicts, corruption
  rejection, and uninstall, using temporary locations.
- Built the updated macOS debug `.app` bundle with Tauri and bundled PDFium.
  This verifies packaging, not notarization or an interactive native smoke test.
- JavaScript audit: no known vulnerabilities. Updated RustSec audit: zero
  vulnerability-class entries; six upstream maintenance warnings and the known
  GLib soundness warning remain. Registry yanked-version queries timed out;
  the final RustSec check used `cargo audit --no-fetch --no-yanked` after the
  advisory database refresh. Raw report: `artifacts/cargo-audit.json`.
- Tracked source credential scan, release-version consistency, workflow YAML,
  local documentation links, and `git diff --check` passed.

Remaining acceptance work: native Windows/Linux runs and credential vaults,
physical trackpad gestures, live provider authentication/answer quality, native
file-dialog interactions, and production signing/notarization. The Linux GLib
advisory remains a release gate; see [dependency audit](dependency-audit.md).
This audit does not establish that arbitrary PDFs are safe or that every feature
works on every platform. OCR and previously documented conversion-fidelity and
crash-recovery limitations remain. No external provider calls were made and no
installed/running desktop app was replaced.
