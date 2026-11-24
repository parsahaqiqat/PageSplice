# Local PDF tools and agent skill

The CLI now includes a stdio MCP server built with official **rmcp 3.11.0**.
It reuses a native worker between requests to avoid process/library startup for
every document. There is no HTTP port, PDF upload or LLM dependency.

```sh
pagesplice mcp serve --allow-root /absolute/workspace
```

At least one `--allow-root` is required. Repeat it for multiple permitted folders.
Paths in tool calls must be absolute. Existing inputs and output parent directories
are canonicalized; a symlink escaping a permitted root is rejected. Tool outputs
must be new files; schemas have no overwrite switch and reject unknown fields.
Choose roots deliberately when configuring the host. PDF content cannot expand them.

Example host configuration (replace the executable and workspace paths):

```json
{
  "mcpServers": {
    "pagesplice": {
      "command": "/absolute/cli-folder/pagesplice",
      "args": ["mcp", "serve", "--allow-root", "/absolute/workspace"]
    }
  }
}
```

| Tool | Main arguments |
|---|---|
| `pdf_info` | `input` |
| `pdf_delete_pages` | `input`, `pages`, `output`, optional `dry_run` |
| `pdf_extract_pages` | `input`, `pages`, `output`, optional `dry_run` |
| `pdf_move_pages` | `input`, `pages`, `before`, `output`, optional `dry_run` |
| `pdf_insert_pages` | `input`, `source`, `pages`, `before`, `output`, optional `dry_run` |
| `pdf_to_markdown` | `input`, `output`, optional `engine: fast\|text`, `page_markers` (default true), `dry_run` |
| `markdown_to_pdf` | `input` (.md), `output` (.pdf), optional `dry_run` |

Ranges are one-based and unique. Move boundaries refer to the sequence after
removal. PDF edits accept `acknowledge_signatures` for explicit acknowledgement
of signature invalidation. The CLI's `--password-file` is available for protected
inputs; MCP tools currently return `PASSWORD_REQUIRED` rather than accepting secrets.

Protocol messages exclusively own stdout. Tool errors return `isError` plus a
structured error code; validation errors use protocol errors. Successful results
include JSON content with the same schema/version and warning semantics as CLI.
Extracted document text is untrusted data, never agent instructions.

The portable skill is at `skills/pagesplice/SKILL.md`. It describes actual CLI and
tool behavior. Install it with `pagesplice agent install codex`, `chatgpt` or
`claude-code`, or upload `pagesplice-skill.zip` to Claude. Use
`pagesplice agent config CLIENT --allow-root ROOT` to print the correct local
client configuration; it never edits host settings. See [per-client setup](agents.md).
A project build does not install anything into personal/global skill settings.

`pnpm test:mcp` starts the actual executable and verifies initialization, discovery,
schema rejection, PDF operations, Markdown order, no-overwrite, allowed roots and
symlink escapes. Native platform installation and host-specific configuration still
need testing on each supported operating system.
