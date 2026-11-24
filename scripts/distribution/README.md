# PageSplice CLI @VERSION@

Convert and arrange documents locally. Everything needed to run the CLI is in
this folder, including PDFium, the Markdown converter and fonts. No developer
tools, Python, account, API key or downloads are needed at runtime.

## Start here (macOS / Linux)

Extract the archive, then open Terminal in this folder:

```sh
./pagesplice --help
./pagesplice doctor
./pagesplice convert '/path/to/notes.md'
./pagesplice convert '/path/to/report.pdf'
./pagesplice open '/path/to/report.pdf'
```

The new file is saved beside the input. Use `-o '/path/to/output.pdf'` to choose
an output. Existing files are protected unless you pass `--overwrite`.
Keep `pagesplice` and its PDFium library together when using this portable folder.

## Install once

```sh
./install.sh
```

This installs into `~/.local` without administrator access. If that folder is not
on PATH, the installer prints the line to add to your shell profile. It does not
edit your profile. Run `pagesplice doctor` after opening a new terminal.
An optional absolute prefix is supported: `./install.sh --prefix '/my/install/prefix'`.
The installer refuses to replace an unrelated command. Installation and upgrades
verify that the bundled native engine loads before activating the new version.
Use the printed `uninstall.sh` command to remove the managed installation.

## Useful commands

```sh
pagesplice info report.pdf
pagesplice pages extract report.pdf --pages 1,3-5 -o selected.pdf
pagesplice pages move report.pdf --pages 7-9 --before 1 -o reordered.pdf
pagesplice to-md report.pdf -o report.md --page-markers --json
pagesplice from-md notes.md -o clean.pdf
pagesplice convert notes.md --dry-run --json
pagesplice open report.pdf
```

`open` requires the separately installed desktop app. The desktop adds reading,
search, coloured highlights, page copy/paste and drag reordering. PDF text
recovery is heuristic; scanned PDFs require OCR elsewhere. See `docs/cli.md` and
`docs/conversion.md` for flags and conversion limits.

## Agents and MCP

```sh
pagesplice mcp serve --allow-root '/absolute/path/to/documents'
```

Use `mcp.example.json` as a client configuration template. Replace its root with
your documents directory. If the client cannot find commands on PATH, replace
`command` with the absolute installed executable path printed by the installer.
Repeat `--allow-root` for additional permitted directories. The server uses
stdio; it does not start a network service. See `docs/mcp.md`.

The optional portable agent skill is in `skills/pagesplice`. Copy that directory
with the CLI's installer, or upload `pagesplice-skill.zip` to Claude:

```sh
pagesplice agent install chatgpt
pagesplice agent install codex
pagesplice agent install claude-code
pagesplice agent config claude --allow-root '/absolute/documents'
```

Use `--project '/absolute/project'` for a project skill, or `--skills-dir` for a
custom location. `agent remove` safely removes an unchanged managed skill.
Client settings are never edited automatically. Cloud chats need an accessible
PageSplice runtime; skill instructions alone do not access files on your Mac.
See **docs/agents.md** for each client, the ZIP upload and MCP setup.

## Verify this package

On macOS: `shasum -a 256 -c SHA256SUMS`

On Linux: `sha256sum -c SHA256SUMS`

Run from this folder. The adjacent archive `.sha256` file verifies the download.
macOS packages are local development builds, not notarized releases. Use only
packages from a source you trust; do not disable operating-system protections.

## Windows install and portable use

Extract the Windows ZIP, then run `.\install.ps1` in PowerShell. The default
prefix is `%LOCALAPPDATA%\PageSplice`; use `-Prefix 'C:\absolute\prefix'` to change
it. Add the printed `bin` folder to your user PATH and open a new terminal. No
administrator access is needed. The installer verifies all checksums and runs
the bundled native engine before activating the command. `uninstall.ps1` removes
only the managed CLI installation. Follow your organization's script policy.

For portable use, keep `pagesplice.exe` and `pdfium.dll` in the same folder and
run `.\pagesplice.exe --help`. Native Windows validation is a CI/release gate;
the local development package attached to this work is macOS ARM64.
