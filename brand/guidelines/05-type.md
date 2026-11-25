---
title: Type
section: Foundations
---
| Role | Face | Where |
|---|---|---|
| Titles | **Alexandria** 600 | The home screen, dialog titles, empty states, the logo's companion. As in Chartaab. |
| Interface | **IBM Plex Sans** 400/500/600 | Everything else in the app. |
| Code | **IBM Plex Mono** 400/500 | File paths, commands, page ranges, model IDs, error codes. |

Plex came out of IBM, the company that made the punched card.

## The desktop scale

| Token | Size | Use |
|---|---|---|
| `--text-caption` | 11 px | The status bar, page numbers under thumbnails. **The floor: nothing smaller.** |
| `--text-small` | 12 px | Help text, secondary lines. |
| `--text-ui` | 13 px | Buttons, tabs, menus, fields. |
| `--text-body` | 14 px | Dialog text, chat answers. |
| `--text-title` | 17 px | Dialog titles (Alexandria). |
| `--text-heading` | 22 px | Empty states, the drop overlay (Alexandria). |
| `--text-display` | 32 px | The home screen (Alexandria). |

Today most of the app's text is set at 7 to 10 px. Move it onto this scale.

## The document scale

`--size-*` is the scale the Markdown-to-PDF renderer reads. Its values are Chartaab's and are unchanged, so converted PDFs come out the same until the print style changes (see Print).

{asset fonts/ibmplexsans-wdth-wght}

{asset fonts/alexandria-wght}
