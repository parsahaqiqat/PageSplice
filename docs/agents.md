# PageSplice for agents

The CLI, skill and MCP server perform the same local operations. The skill is
small, portable instruction content; the CLI package supplies the PDF engines.
A skill upload alone cannot run a macOS executable in a cloud chat.

## Start with the CLI

Extract the CLI package and run `./install.sh` on macOS/Linux, or `./install.ps1`
in Windows PowerShell. Open a new terminal
if the installer asks you to add its `bin` directory to PATH. Then:

```sh
pagesplice doctor --json
pagesplice convert '/documents/report.pdf' -o '/documents/report-notes.md' --json
pagesplice convert '/documents/notes.md' -o '/documents/clean.pdf' --json
```

Conversion needs neither the desktop GUI nor an LLM account. Keep the packaged
PDFium library with the executable. `pagesplice agent --help` lists setup commands.

## ChatGPT desktop and Codex

```sh
pagesplice agent install chatgpt
# The same portable skill for Codex:
pagesplice agent install codex
```

Both use `~/.agents/skills/pagesplice`; installing for both is harmless and
idempotent. For a shared project, add `--project '/absolute/project'` to install
under its `.agents/skills`. Open a new local session and ask:

> Use $pagesplice to convert report.pdf to a new Markdown file with page references.

Current OpenAI clients discover local skills in `.agents/skills`; standalone
skills are supported in the desktop app, CLI and IDE extension. See
[OpenAI skill locations](https://learn.chatgpt.com/docs/build-skills).
For an older client configured to use `~/.codex/skills`, use
`--skills-dir "$HOME/.codex/skills"` instead. Choose one location to avoid duplicate
skill entries. This is a local skill installation, not publication to a ChatGPT
workspace or the public plugin directory.

For local MCP tools, print a TOML snippet:

```sh
pagesplice agent config codex --allow-root '/absolute/documents'
# Or: pagesplice agent config chatgpt --allow-root '/absolute/documents'
```

Merge it into the client's MCP configuration without replacing unrelated entries.
Alternatively, use the installed Codex command:

```sh
codex mcp add pagesplice -- '/absolute/installed/pagesplice' mcp serve --allow-root '/absolute/documents'
```

The CLI prints configuration only; it does not edit account settings or broaden
file access automatically. See [local MCP behavior](mcp.md).

## Claude Code

```sh
pagesplice agent install claude-code
# Or install only for one repository:
pagesplice agent install claude-code --project '/absolute/project'
```

The user location is `~/.claude/skills/pagesplice`; a project uses `.claude/skills`.
Open a new session and invoke `/pagesplice`, or ask for a PDF/Markdown operation.
These are the [Claude Code skill locations](https://code.claude.com/docs/en/skills).

The skill can call the CLI directly. To use its seven persistent MCP tools:

```sh
claude mcp add --transport stdio --scope user pagesplice -- '/absolute/installed/pagesplice' mcp serve --allow-root '/absolute/documents'
```

Use `/mcp` to check tool availability. For project scope, use `--scope project`.
The `--` separator preserves server arguments. See
[Claude Code's stdio setup](https://code.claude.com/docs/en/mcp).
`pagesplice agent config claude-code --allow-root '/absolute/documents'` prints
an equivalent JSON snippet for review instead of changing configuration.

## Claude account skill and Claude Desktop

The CLI package includes `pagesplice-skill.zip`; the standalone download is named
`pagesplice-skill-VERSION.zip`. Its root contains `pagesplice/SKILL.md`, supporting
references and OpenAI UI metadata. It contains no executables, credentials or
user documents.

In Claude, enable code execution/file creation when required, then use
**Customize → Skills → + → Create skill → Upload a skill**, select the ZIP and
enable it. Availability can depend on organization policy. See
[Claude's custom skill instructions](https://support.claude.com/en/articles/12512180-use-skills-in-claude).

For local execution in Claude Desktop, install the CLI and run:

```sh
pagesplice agent config claude --allow-root '/absolute/documents'
```

Merge its `mcpServers.pagesplice` entry into Claude Desktop's local MCP settings,
then restart the client and confirm the seven tools appear. Use the absolute
executable path in the generated configuration; GUI apps may have a different
PATH. Follow [Claude Desktop's local MCP guide](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop)
for the settings surface in your installed version.

A browser/cloud chat cannot reach this stdio server on your computer. The uploaded
skill reports the missing runtime when no connected PageSplice tools or shell are
available. For cloud execution, provision the appropriate CLI build and files in
the agent's execution environment; a desktop install does not provision them.
PageSplice does not expose a public server or tunnel as part of installation.

## Updates, preview and removal

```sh
pagesplice agent install codex --dry-run --json
pagesplice agent install codex
pagesplice agent remove codex --dry-run --json
pagesplice agent remove codex
```

Substitute the client and location flags used when installing. Unchanged installs
are idempotent. Updates preserve the previous managed skill as a backup. Local
changes block replacement unless you pass `--overwrite`, which also preserves a
backup. Unmanaged folders and skill symlinks are never replaced. Removal refuses
to delete locally modified or unmanaged skills. Uninstalling the CLI keeps skills,
client settings, backups and documents; remove skills first if desired.

## Check the integration

Ask the agent to convert a small text PDF to a new `.md`, then convert that file
to another `.pdf`. Inspect its output with `pdf_info`/`pagesplice info`. It should
report the saved path, engine and actual warnings. Existing-output errors must
preserve the original; scanned-only inputs must report `NO_TEXT_LAYER`.

Automated tests exercise the actual CLI, installed package and MCP protocol.
Client discovery, account skill upload and cloud provisioning are separate host
steps; they are not implied by a passing CLI test.
