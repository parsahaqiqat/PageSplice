# Architecture

`pagesplice-core` owns stable page references, plan edits, page-range validation,
typed errors and history. It has no filesystem, GUI, networking or native pointers.

`pagesplice-pdf` adapts PDFium and owns source snapshots, source fingerprints,
native document lifetimes, render caching, verification and export transactions.
The Tauri application sends typed requests to a bounded queue serviced by one
dedicated native thread. CLI commands use the same service synchronously.
PDF JavaScript is never deliberately evaluated.

`pagesplice-markdown` wraps pinned PDF Oxide for fast local Markdown structure
recovery and retains a conservative PDFium text-only serializer. Each distinct
source is parsed once per conversion, repeated source pages are converted once,
and the current logical plan determines output order. Empty/scanned-only extraction
fails before writing an empty result. Protected inputs must allow general copy;
unlocked encrypted content is normalized in memory without retaining passwords.

`apps/desktop` owns only view state: selections, current page, zoom, theme and
recent-file references. Page plans and operations live in Rust. The UI never
receives complete source PDF buffers. The app-owned page clipboard stays in Rust.

Sources own original byte buffers, so closing a tab cannot invalidate pasted pages.
Garbage collection retains open documents and references from current plans,
savepoints, undo/redo histories and the clipboard. Unrelated closed sources and
their cached renders are released while other workspaces remain open. A 512 MiB
combined source-byte budget bounds input loading, including files growing during
read; this is not a bound on total process RSS or parser allocations.

Render images use a 48 MiB native LRU and a separate 32 MiB frontend LRU. Only
virtualized thumbnails and the current page request images. At most two frontend
requests are active; current-page renders have priority and display a 320px preview
before full resolution. Obsolete queued requests are discarded. Rendering in progress
and search/export are not currently interruptible. Native parsing runs in a
thread, not a sandboxed subprocess, so parser crashes still affect the application.

Export reconstructs an output document using structural page import. Every file source
hash is checked; generated image pages retain immutable native PDF bytes in memory; the candidate is flushed and reopened from its saved bytes.
Count, page geometry, embedded text and 240px page images must match. This is a
useful initial guard, not proof of all PDF semantics or full-resolution fidelity.
The same-filesystem temporary file is persisted with no-clobber semantics unless
overwrite was explicitly requested; supported Unix parent directories are synced.
On macOS, reopening a save-panel-selected parent is deliberately avoided: the
file grant need not include directory-read access and the extra open can block
on TCC after the save. The report records this directory-durability limitation.
A directory
sync failure after commit is reported as a durability warning rather than falsely
reporting an unsuccessful write. Source hashes are checked again before PDF commit.

`pagesplice-mcp` uses official rmcp over stdio and a persistent serialized PDFium
worker. CLI and tools call the same stateless file-edit service, which releases
temporary sessions even on failure. Tools resolve symlinks and enforce launch-time
permitted roots; they only create new outputs. There is no network listener,
shell tool, or credential dependency. No timeout returns while a pending native
write could still commit afterwards.

The application has no network backend or database. Specimen is used only by
developer scripts; tokens, font and icons are bundled into the offline frontend.
