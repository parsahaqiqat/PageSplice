---
title: Print
section: Product
---
Markdown-to-PDF is the one place PageSplice prints its own design onto paper.

{{asset print/print-sample}}

## The proposed style

| | |
|---|---|
| Page | A4, margins 48 pt, bottom 64 pt (as now). |
| Title | Alexandria SemiBold 28 pt, a short orange rule before the subtitle. |
| Headings | Alexandria SemiBold 17 pt and 13 pt. |
| Text | IBM Plex Sans 10.5 pt, leading 1.6, at most 62 characters wide. |
| Code | IBM Plex Mono 9.5 pt on #F4F4F6, radius 4 pt. |
| Tables | Header rule in ink, rows in #E4E4E8, tabular figures. |
| Quotes | A 3 pt orange rule on the left. |
| Lists | Orange markers. |
| Links | #B83A0C, underlined. |
| Footer | The document's title and "1 of 2", in 8 pt, over a hairline. |

{{asset print/print-sample-pdf}}

## For the renderer

`crates/pagesplice-markdown/src/render.rs` embeds Alexandria Regular and SemiBold today and reads its colours and sizes from `design/tokens.json`. Those values are **unchanged** in the new tokens, so output doesn't move until this style is built. To build it:

- Embed IBM Plex Sans (Regular, SemiBold) for text and IBM Plex Mono (Regular) for code, beside Alexandria for headings.
- Add the footer.
- Use orange for list markers and the quote rule.
