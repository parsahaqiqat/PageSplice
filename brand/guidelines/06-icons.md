---
title: Icons
section: Foundations
---
{{asset icon-files/overview}}

Chartaab's grammar: a 24 px grid, 2 px round strokes in `currentColor`, 2 px from every edge, and solid dots only where a mark is a hole or a point. PageSplice adds one rule: **a page is a card**, its top-right corner clipped at 45 degrees. Never a folded corner.

- **One meaning per icon.** Redo has its own glyph, not a mirrored undo. Highlight is a marker, not the pencil used for Rename. Open PDF is an open folder, not a plus. Convert is two opposite arrows, not Export.
- **Sizes:** 16 px in tabs, menus and the status bar; 18 px in the toolbar; 20 px in dialogs.

## Files

{{asset icon-files/sprite}}

`pagesplice-icons.svg` has every icon as `<symbol id="ps-name">`.

{{asset icon-files/sprite-app}}

`icons.svg` holds the same glyphs under the `cb-` ids the app asks for today (`/icons.svg#cb-copy`). It can replace `apps/desktop/public/icons.svg` as it is. New names such as `redo`, `highlight`, `paste`, `move`, `focus` and `layout-two` are in it too, ready for when the code uses them.
