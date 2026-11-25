---
title: Colour
section: Foundations
---
PageSplice uses Chartaab's colours. Orange marks what the user acts on; ink carries the text and the second card.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--color-accent` | #FF5B23 | #FF5B23 | The primary button, selected pages, the paste slot. Ink text on it. |
| `--color-link` / `--color-focus` | #B83A0C | #FF8A5E | Orange that can be text: links, focus rings. |
| `--color-card-ink` | #16171B | #3A3C44 | The Splice card: toasts, the drag label. |
| `--color-desk` | #E6E7EA | #0B0C0E | Under the PDF pages. Never the page itself. |
| `--color-bg` | #FFFFFF | #121316 | The window, the thumbnail column. |
| `--color-chrome` | #F4F4F6 | #1B1C20 | Tabs and the status bar. |
| `--color-find` | #2F6FDB | #5B8FEA | Search matches on the page. |

## Rules

- **PDF pages are always white**, in both themes. The page is the user's document; the app only changes the desk around it.
- **One orange thing per area.** In the toolbar that's Save as. In the thumbnails, it's the selection and the paste slot.
- **The thumbnail column is white in light mode.** On grey, the orange selection frame would drop below 3:1.
- **Status colours never mean the brand.** Red is for failures only, green for saved and verified, amber for "check this" (a scanned page, a signature that saving will break).
- **Highlight colours** (yellow, green, blue, pink, purple) are written into the PDF, so they don't change with the theme.

## Dark mode

{{asset screens/workspace-dark}}

The PDF page stays white and the desk goes near-black. The ink card turns steel. The orange doesn't change.

Every promised colour pair is measured in `contrast.txt`, and all of them pass:

{{asset data/contrast}}

## Files

{{asset data/tokens-css}}

{{asset data/tokens-json}}
