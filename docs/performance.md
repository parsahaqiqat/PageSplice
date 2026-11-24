# Performance measurements

Run `pnpm benchmark` to build an optimized native CLI/helper and measure a generated
1,000-page English text/vector PDF with Letter/A4 geometry. Results are saved to
`artifacts/performance.json`. No user documents are used.
The recorded macOS ARM64 run is committed at `docs/benchmark-macos-arm64.json`:
49ms open, 1.1ms preview, 0.25ms mean logical edit/undo, 471ms native Markdown,
947ms whole CLI Markdown invocation, and 308ms verified PDF save.

The same run typeset 1,000 synthetic Markdown sections (149,912 bytes) into a
134-page, 335,911-byte PDF in 124ms engine time / 131ms whole CLI invocation.
The print renderer uses embedded Alexandria subsets and the Chartaab print theme.

After keep-together pagination, the same synthetic Markdown fixture produced
143 pages / 345,723 bytes in 126ms engine time / 134ms CLI wall time on this host.
The extra pages preserve section boundaries. This follow-up record is in
`docs/benchmark-pagination-macos-arm64.json`; it is a separate local run, not a
controlled universal latency guarantee.

The helper measures native service operations, excluding PDFium library startup:
open/geometry loading, first 320px preview, 1600px render, cached render, move/undo
with a serialized view, PDF Oxide Markdown and a full verified PDF save. The script
also times a complete standalone CLI Markdown invocation including process startup.

This is a local synthetic benchmark, not a universal performance guarantee. It does
not measure GUI frame presentation, image-heavy or malformed PDFs, OCR, slow disks,
installer startup, peak RSS, or other OS/CPU pairs. The generated input has just
been written, so filesystem cache state is not controlled. Repeated operations and
cached renders use warm caches. Review broader corpora before setting release budgets.

Latency improvements implemented during the audit:

- Logical page edits do not rewrite or rasterize PDFs.
- Adjacent source-page ranges are imported in batches.
- Current-page requests outrank thumbnail requests and display a small preview first.
- Frontend and native render caches remain bounded; stale queued renders are dropped.
- Closed sources are evicted only when no plan/history/clipboard references remain.
- Conversion parses each source once and reuses output for repeated pages.
- Upstream whole-document header rescans are disabled in per-page conversion.
- Markdown rendering uses a small native parser/writer with no browser or models.
- Markdown wraps each block once; keep-together reservations reuse measured
  lines, prefix sums and a bounded heading stack instead of reflowing sections.
- Thumbnail drag scrolling touches only nearby virtualized rows and stops on drop/cancel.
- Trackpad pinch updates are coalesced to one zoom change per animation frame;
  the reader keeps its visible-page virtualization and bounded render queues.
- MCP retains its engine worker between requests; no Python/model startup is involved.
- macOS exports avoid reopening the selected parent folder for a directory flush,
  preventing an additional TCC access request after a successful file commit.
