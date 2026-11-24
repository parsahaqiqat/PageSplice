---
title: Agent handoff
private_metadata: THIS_METADATA_MUST_NOT_PRINT
---

# A clearer handoff

A short **decision record** with [a source](https://example.com/research).
This paragraph flows naturally across source lines and keeps useful context.

## What matters

1. Preserve the original evidence.
2. Give every result a clear source.
   - Keep nested detail readable.
   - Save a new file.

- [x] Local conversion
- [ ] Human review

> Keep the words intact. Use structure to make them easier to understand.

## A compact comparison

| Capability | Input | Output |
| --- | --- | --- |
| Readable notes | PDF text and tables | Agent-ready Markdown |
| Print layout | Markdown headings and lists | Clean PDF with Alexandria |
| Local processing | No account | No uploads |

## Reproducible command

```sh
pagesplice to-md report.pdf -o report.md --json
pagesplice from-md report.md -o clean-report.pdf --json
```

A long identifier must wrap without disappearing:
https://example.com/this/is/a/very/long/path/with/a/continuous/identifier/abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789

A forced line break follows.  
This starts a new line.

<!-- Page 9 -->
<!-- Source: {"file":"report.pdf","page":9} -->

## Final check

The output contains selectable text, clear margins, and page numbers. ~~Obsolete text~~ stays visibly crossed out.
