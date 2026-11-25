# PageSplice CLI

Download the package for your OS/CPU and extract it. On macOS/Linux, run
`./install.sh` from the extracted folder. This installs the CLI, native engine
and guides under `~/.local/share/pagesplice/<version>`, with a command link in
`~/.local/bin`. No administrator access or developer tools are needed. If PATH
needs updating, follow the printed instruction and open a new terminal.
Use `./pagesplice` directly for portable use; keep the library beside it.
`./install.sh /absolute/prefix` supports a custom install location. The printed
uninstall command removes only the managed version and command link.

The archive includes `README.md`, `mcp.example.json`, `skills/pagesplice` and
conversion/MCP guides. `SHA256SUMS` covers every shipped file; verify with
`shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux.
The installer verifies checksums and native-library loading before activation,
and refuses to replace an unrelated command. Windows ZIPs include `install.ps1`
and `uninstall.ps1`; run `.\install.ps1` in PowerShell to install under
`%LOCALAPPDATA%\PageSplice`, then add the printed `bin` folder to your user PATH.
Use `-Prefix 'C:\absolute\prefix'` for another location. Portable Windows use
keeps `pagesplice.exe` and `pdfium.dll` together. Only macOS ARM64 has been tested
locally; Windows/Linux packaging and installation run in the CI matrix.

Run `pagesplice --help` (or just `pagesplice`) for capabilities and examples.
Normal output is concise text; `--json` retains the structured automation contract.
For quick conversion, give a file and let PageSplice choose the output format:

```sh
pagesplice convert notes.md      # writes notes.pdf
pagesplice convert report.pdf    # writes report.md
pagesplice convert notes.md -o clean.pdf
```

The output defaults beside the input. An existing output is never replaced without
`--overwrite`; use `--dry-run --json` to validate without writing.
`to-md` and `from-md` remain available for explicit format/engine control.

| Command | Behavior |
|---|---|
| `convert INPUT [-o OUTPUT]` | Automatically converts PDF ↔ Markdown; infers output extension |
| `from-md INPUT -o OUTPUT.pdf` | Clean token-based PDF with embedded Alexandria |
| `doctor` | Reports app/PDFium version, library path, platform and limits |
| `info INPUT` | Reports count, dimensions, permissions, encryption and signatures |
| `open INPUT [--app APP]` | Opens a PDF in the installed desktop app; dry-run only previews |
| `agent install CLIENT` | Installs the embedded skill for ChatGPT/Codex or Claude Code |
| `agent remove CLIENT` | Removes only an unchanged managed skill |
| `agent config CLIENT --allow-root ROOT` | Prints a local MCP configuration, without writing settings |
| `pages delete INPUT --pages RANGE -o OUTPUT` | Removes selected pages |
| `pages extract INPUT --pages RANGE -o OUTPUT` | Extracts in range order |
| `pages move INPUT --pages RANGE --before N -o OUTPUT` | Moves a block in source order |
| `pages insert INPUT --from SOURCE --pages RANGE --after N -o OUTPUT` | Copies source pages |
| `to-md INPUT -o OUTPUT.md --page-markers` | Fast PDF Oxide Markdown export |
| `mcp serve --allow-root ROOT` | Seven local stdio document tools with explicit path scope |

`--json`, `--dry-run`, `--overwrite`, `--acknowledge-signatures` and
`--password-file PATH` are global flags. Password files must be private (0600) on
Unix. Password values are never placed in command arguments, reports or logs.
This version accepts one password file for the operation's inputs.

Ranges: `1`, `1-5`, `1,3,7-9`. Zero, negatives, reversed/out-of-range ranges and
duplicates are rejected. Move boundaries are relative to the sequence **after
removal**, with `--before 1` or `--after 0` at the beginning. Both `--before` and
`--after` cannot be supplied together.

JSON reports have `schema_version: "1"` and `ok`; errors have a stable code,
message and exit code. Output is one JSON object on stdout, diagnostics on stderr.
No operation silently overwrites an existing output.

Exit codes: 0 success; 2 arguments/ranges; 3 input/native read; 4 protected or
unsupported PDF; 5 output; 6 engine unavailable; 7 conversion; 8 fidelity/source
safety. `--version` prints the installed version; `doctor --json` gives PDFium
metadata as well.

`open` checks that the input is a regular `.pdf` file before launching the installed
application on macOS. Use `--app '/Applications/PageSplice.app'` to choose a copy.
`--dry-run --json` reports the launch plan without opening a window; automatic app
discovery is checked when launching. File-open events are queued for
the frontend. The desktop registers PDF support; Settings → Make default lets
macOS ask for consent to change the default PDF reader.
On other systems, the desktop executable must be available on PATH.
Alternatively, pass its absolute path with `--app`. Conversion and agent setup
work without the GUI installed. See [all agent installation steps](agents.md).
`--engine fast` is the default bundled PDF Oxide converter; `--engine text` selects
PDFium text-only output. Both support only `--ocr never` and perform no downloads.
`--engine accurate` fails with an actionable error. See `docs/conversion.md` and
`docs/mcp.md` for conversion limits and tool configuration.

## Markdown to PDF

`pagesplice from-md notes.md -o clean.pdf --json` uses the local Chartaab/Alexandria
print profile. `--dry-run` lays out and verifies without saving; `--overwrite` is
required to replace output. See [conversion limits](conversion.md). PDF-to-Markdown
now includes page markers by default; use `--page-markers=false` to omit them.
