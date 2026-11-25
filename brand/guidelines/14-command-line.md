---
title: Command line
section: Product
---
{{asset cli/terminal}}

The command line keeps the terminal's own colours, and adds only meaning:

- **Saved PDF** and **Saved Markdown** in bold green.
- **Note:** in yellow. The note itself is dimmed.
- **Errors** start with the code in bold red, then one sentence that says what to do: `PASSWORD_REQUIRED This PDF is locked. Pass --password-file with a file that holds its password.`
- Colour only when the output is a terminal. No colour with `--json`, when piped, or when `NO_COLOR` is set.
- No brand colours: terminal themes vary, and orange on a light theme is hard to read.

The agent tools (MCP server, skill) have no visual surface. Their names, `pagesplice` and "PageSplice", follow the Writing page.
