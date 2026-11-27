# Native PDFium setup and packaging

For setup, build commands, and installation, see [Install, run, or build PageSplice](getting-started.md).

`design/pdfium-manifest.json` pins chromium/8125 from
`bblanchon/pdfium-binaries`, with upstream SHA-256 archive digests for six targets.
The non-V8 variants are used. The staging script never resolves a floating release.

```sh
pnpm pdfium:stage
# Or explicitly:
node scripts/stage-pdfium.mjs aarch64-apple-darwin
```

The script verifies the downloaded archive, rejects traversal paths, stages the
native library and LICENSE, and records provenance. Downloads are ignored by Git.
Cross-target staging must be followed by a build and actual test on that target;
one shared desktop resource folder holds the currently staged architecture.

Library lookup order: explicit `PAGESPLICE_PDFIUM_PATH`; packaged resource path;
executable sibling library or `pdfium/` directory. Debug builds also try the known
repository resource folder. Arbitrary working directories and OS search paths are
not searched. `pagesplice doctor --json` reports the chosen path.

The macOS ARM64 development bundle can be built with:

```sh
pnpm --dir apps/desktop tauri build --debug --bundles app
```

This creates `target/debug/bundle/macos/PageSplice.app`, with PDFium and its notices
under `Contents/Resources/pdfium`. It is a local development artifact, not a
signed/notarized distributable. The provisional application identifier is
`local.pagesplice.development`; choose a publisher-owned ID before release.

CLI archives must include the matching library beside the executable plus the
upstream license/notice bundle. Native install tests, code signatures, architecture
inspection, Windows loaders, Linux glibc/WebKitGTK compatibility, notarization,
SBOM and reproducibility records remain production release gates.

## PDF reader integration

The app bundle advertises `.pdf`, `application/pdf` and the existing
`com.adobe.pdf` content type, with Editor role and Alternate rank. Registering
support does not change the current default. macOS builds require 12.0+.

In Settings, **Make default** calls AppKit’s
[NSWorkspace default application API](https://developer.apple.com/documentation/appkit/nsworkspace/setdefaultapplication(at:toopen:completion:)).
The OS handles consent; the app waits for completion, rechecks the association
and reports cancellation or errors. Merely opening Settings only queries
status. Unbundled development binaries disable the action. The optimized `.app`
can be moved to Applications before choosing it as the default.

Windows/Linux currently display instructions to choose PageSplice in system
settings. Their native installers and default-app flows need platform validation.

Build binaries deliberately have distinct case-insensitive names: `pagesplice`
(CLI) and `pagesplice-desktop` (desktop). Both can coexist in one Cargo target
folder on macOS/Windows. The macOS application bundle remains `PageSplice.app`.
The CLI's Windows/Linux `open` command looks for `pagesplice-desktop` on PATH.

## macOS menu bar

The native menu bar exposes File (open, save a new PDF, Markdown export and both
conversion directions), Pages (page clipboard, undo/redo, delete and move), View
(thumbnails, page text, four reading layouts and zoom), Go, Window and Help.
PageSplice → Settings (`⌘,`) contains appearance and the default-reader action.
Appearance remains available only in Settings.

In-app dropdowns (appearance, default view, conversion format, Markdown engine,
reading layout, open-document switcher and compact zoom mode) use the shared app-rendered combobox and
listbox. They use Alexandria and the active theme tokens, with 44px form fields,
32px reader controls and 40px menu rows. Menus support arrows, Home/End,
type-ahead, Enter/Space, Escape, Tab and outside-click dismissal. Positioning
keeps menus inside the viewport without clipping inside dialogs or the reader.

Menu availability follows the active document, PDF permissions, selection,
clipboard and undo state. Reading choices display checkmarks. `⌘W` closes the
active PDF tab and asks before discarding edits; `⌘Q` checks all open documents
before quitting. Standard Edit commands continue to act on editable text;
Pages → Copy/Paste Pages (`⇧⌘C` / `⇧⌘V`) uses the separate PDF page clipboard.
Pages → Undo/Redo Page Changes uses `⌥⌘Z` / `⇧⌥⌘Z`.

## Pages-only reading

Choose **Pages only** in the document header or **View → Pages Only** (`⇧⌘P`).
The PDF fills the window without editing bars, tabs, reader toolbar, text panels
or the status bar. Move the pointer to the top edge to reveal compact controls;
they hide again when the pointer returns to the document. Keyboard focus keeps
the controls available. **Workspace** or Escape restores the normal interface.
Thumbnails are optional and remembered separately from the workspace sidebar.
All four page layouts and pinch zoom continue to work in the same virtualized
reader, and changing view does not reload or discard the document.

**Settings → Default PDF view** chooses **Workspace** or **Pages only**. This
setting is saved locally and applies to newly opened PDFs, including Finder/drop
events and converted files. Changing it also previews that choice on the current
PDF. Temporary view switches do not change the saved default. The floating
controls also support page jumps, choosing another open PDF and Settings.

Pinch two fingers over the PDF viewer to zoom in or out (10–250%). macOS uses
an app-local AppKit magnify-event monitor to forward trackpad input directly
to the reader. Only gestures in the active PDF viewport are consumed; Settings,
dialogs and other windows are excluded. The monitor is removed on exit and
requires no global input permissions. WebKit `gesturestart/change/end` and
Ctrl+wheel remain fallbacks and share the same zoom state, without double
applying a native gesture. Plain two-finger scrolling keeps its normal
behaviour. Updates are coalesced per animation frame and preserve the document
position under the pointer, within the available scroll bounds. The toolbar
and other app controls retain their original size. Buttons and menus remain
available for zoom and fit modes.

## Images on PDF pages

Open a PDF, select a page and choose **Image**. PNG, JPEG, WebP, GIF, BMP and TIFF
are supported. GIF/TIFF imports use the first frame/page. Drag an image to move
it; its corner preserves the aspect ratio while resizing. Arrow keys move by
one point (Shift moves ten); the resize handle also accepts arrows. Escape
cancels an active drag. **Remove** or Delete removes the selected image, and
**Done** clears the selection. Image changes support the page undo/redo history.

**Save as** embeds real image objects in the new PDF. PNG transparency and camera
EXIF orientation are retained. JPEGs without an orientation transform keep their
original compressed DCT data; other rasters embed their decoded pixels. Images
remain visible in other PDF viewers and after reopening. Existing images already
inside a PDF render normally; placement controls edit images inserted in the
current workspace. Source documents are not modified.

Import reads at most 20 MiB/16 megapixels per file. Image snapshots share a
128 MiB budget across tabs, undo history and the page clipboard; page copies do
not clone their pixels. Previews are bounded to 1200 pixels and use a 24 MiB
frontend cache. Movement updates only the local overlay until released, creating
one undo step per drag. PDF parsing/rendering stays on its serialized native
worker. Protected PDFs must permit both page assembly and content modification.
HEIC and SVG need conversion to PNG/JPEG before import. Image import uses no network. Optional Ask PDF shares a document only after Send.

## Search and highlights

Search finds case-insensitive phrases in embedded PDF text and marks every
returned occurrence on the page, with matching words marked in the result
snippets. Selecting a result scrolls to its first match. Search marks are
temporary and are cleared when the query changes or the search panel closes.
A 10,000-result cap keeps large searches bounded and is reported in the UI.

Choose **Highlight text**, pick a colour and drag over text on one page. Yellow,
green, blue, pink and purple are available, with native radio-button keyboard
navigation. Highlights participate in undo/redo, page copy/paste and reordering.
While the tool is active, × removes a highlight added in the current workspace.
**Save as** writes standard printable `/Highlight` annotations, including text,
colour, bounds and quad points. Reopened annotations are rendered by PDFium;
editing/removing annotations inherited from an existing PDF is not implemented.
Scans have no embedded text selection without OCR, and PDF permissions are checked.

Only virtualized page nodes request selection geometry, and only while the
highlight tool is active. Search marks and pending highlights are lightweight
overlays; zooming retains the bounded native/source render caches. Export verifies
the source appearance before adding annotations, then reopens the output and
checks geometry, text, annotation count and rendered appearance before commit.


## Ask PDF

The Workspace toolbar opens a collapsible chat sidebar; Pages only has no chat UI.
Each open document owns up to 20 independent in-memory chats, with names, drafts,
page scope, and provider/model settings. Closing a PDF releases its chats; no chat
content is written to localStorage or disk. A new chat preserves existing chats.
Chat selection remounts the session panel, cancelling any active native request.
Chat deletion offers Undo. Each conversation keeps at most 100 messages; a per-PDF
4 Mi-character budget bounds memory without silently evicting history.

Settings supports native OpenAI Responses, Anthropic Messages, Gemini
GenerateContent, plus OpenAI-compatible Chat Completions (Custom provider). The
native service validates and atomically saves base URLs, isolates credentials per
provider/normalized endpoint, discovers models, and streams bounded responses.
Only HTTPS or loopback HTTP is accepted; redirects are disabled. Local compatible
servers may omit authentication. Account buttons open the provider's official
access settings. The app does not collect or reuse consumer subscription
credentials.
The webview receives status, answer text, and stable page IDs. Markdown UI is a
lazy-loaded chunk. HTTP/TLS initialization waits until the first network request.

The PDF worker composes the current workspace into an in-memory snapshot, including
page assembly, annotations, and added images. Source fingerprints and extraction
permissions are verified. Up to 100 pages / 12 MiB can be shared; users can select a
subset in the thumbnail sidebar. Signed originals remain untouched; the snapshot
is a reading copy, not a signature-preserving export. Each answer reuses its frozen
snapshot across tool rounds, even if the source workspace subsequently changes.

Native provider APIs receive a direct PDF attachment. Compatible models use the
four read-only functions: `get_pdf_info`, `read_pdf_page` (24,000-character chunks),
`search_pdf` (up to 20 excerpts), and `view_pdf_page` (bounded JPEG rendering).
Tools accept only whitelisted arguments for this snapshot, never paths, document
IDs, or URLs. Vision models can see scans, diagrams, and current edits. Tool
results use each provider's protocol and retain reasoning signatures needed for
continuations. Generic webview PDF commands cannot create or read raw AI snapshots.
No CLI/MCP network functionality was added.

Provider references:
- [OpenAI PDF inputs](https://developers.openai.com/api/docs/guides/file-inputs)
- [OpenAI Responses persistence](https://developers.openai.com/api/docs/guides/migrate-to-responses)
- [Anthropic PDF inputs](https://platform.claude.com/docs/en/build-with-claude/pdf-support)
- [Gemini content generation](https://ai.google.dev/api/generate-content)
- [OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling)
- [Anthropic tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
- [Gemini function declarations](https://aistudio.google.com/api-reference/caching#FunctionDeclaration)
- [System credential storage](https://docs.rs/keyring/3.6.3/keyring/)


## Reading highlights and image pages

Pages only exposes **Highlight text** in the floating reading controls, with the
same five colours, on-page selection, removal, undo, and saved PDF annotations as
the workspace. The palette stays visible while highlighting. Done or Escape ends
the tool; a second Escape returns to the workspace. Dirty documents expose Save as
in the reading controls, so saving does not require leaving the reading view.

Drag PNG, JPEG, WebP, GIF, BMP, or TIFF files from Finder into an open PDF to add
one page per image. Drop between thumbnails to choose the insertion point, or in
the reader to insert after the current page. Batch order follows the native drop
order. GIF/TIFF imports use the first frame. Images retain their aspect ratio,
orientation and transparency, with a page bounded by A4 dimensions. HEIC/SVG need
conversion to a supported raster format first. The existing Image button still
places a movable/resizable image on the current page.

A drop is one atomic history step: invalid input leaves the document unchanged.
Up to 50 images can be dropped at once, each up to 20 MiB / 16 megapixels, with a
128 MiB decoded batch limit and the existing bounded source memory budget. Page
images become native PDF content, remain available after the image files are
removed, and support reorder/copy/paste/delete/undo/redo/save. No cloud service or
model is involved. Physical drop coordinates are converted to logical pixels for
correct thumbnail placement on Retina displays.
