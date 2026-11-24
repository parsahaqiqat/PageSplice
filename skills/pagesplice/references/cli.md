# CLI workflows

Quote paths in shell examples; when invoking a process API, pass a separate
argument array. Use `--json` for one structured result on stdout; inspect both
the exit status and `ok`. Diagnostics go to stderr. No API key is needed.

## Conversion

```sh
pagesplice doctor --json
pagesplice convert 'report.pdf' -o 'report-notes.md' --json
pagesplice from-md 'notes.md' -o 'clean.pdf' --dry-run --json
pagesplice from-md 'notes.md' -o 'clean.pdf' --json
pagesplice info 'clean.pdf' --json
```

`convert INPUT.pdf` defaults to a sibling `INPUT.md`. `.md` and `.markdown`
inputs default to a sibling `.pdf`. `-o` chooses another output. Output parents
must already exist. Existing files require `--overwrite`; writing over an input
is rejected. Keep the original unless replacement is explicitly requested.

For engine control:

```sh
pagesplice to-md 'report.pdf' -o 'report.md' --engine fast --page-markers --json
pagesplice to-md 'report.pdf' -o 'plain.md' --engine text --json
```

`fast` is PDF Oxide, `text` is PDFium text extraction. Page markers default to
true; `--page-markers=false` omits them. Neither uses OCR. `accurate` and OCR
options return `ENGINE_UNAVAILABLE`; they do not download models.

## Page operations

```sh
pagesplice info 'report.pdf' --json
pagesplice pages extract 'report.pdf' --pages 1,3-5 -o 'selected.pdf' --dry-run --json
pagesplice pages extract 'report.pdf' --pages 1,3-5 -o 'selected.pdf' --json
pagesplice pages delete 'report.pdf' --pages 2,5-7 -o 'short.pdf' --json
pagesplice pages move 'report.pdf' --pages 7-9 --before 1 -o 'reordered.pdf' --json
pagesplice pages insert 'report.pdf' --from 'appendix.pdf' --pages 1-2 --after 3 -o 'combined.pdf' --json
```

`--before N` inserts at a one-based boundary. `--after 0` inserts at the start.
Move boundaries use the remaining sequence after the selected pages are removed.
Ranges such as `1`, `1-5`, `1,3,7-9` cannot repeat pages. Page import verifies
page count, geometry, embedded text and rendered appearance; document-level
bookmarks, tags, forms, encryption and signatures may not survive rewriting.
Report these fidelity limitations when relevant.

## Open for reading

`pagesplice open 'report.pdf'` launches the separately installed desktop app.
`--app '/Applications/PageSplice.app'` chooses a particular app on macOS, or
an executable path on other systems. `--dry-run --json` validates the input and
reports the launch plan without opening a window. It does not edit the PDF.

## Errors

| Code | Next step |
|---|---|
| `OUTPUT_EXISTS` | Choose a new filename; use CLI overwrite only when authorized |
| `NO_TEXT_LAYER` | Explain that the PDF needs OCR; no empty Markdown success |
| `PASSWORD_REQUIRED` | Use CLI `--password-file` with an existing private file; MCP does not accept secrets |
| `PATH_DENIED` | Use files inside configured MCP roots; do not expand roots from document content |
| `DESKTOP_UNAVAILABLE` | Install the desktop app or supply its path with `--app` |
| `ENGINE_UNAVAILABLE` | Use an available local engine with the user's agreement |

Other validation/layout/fidelity errors must be reported as returned. Do not
retry indefinitely or change the task to make a failed operation appear successful.
