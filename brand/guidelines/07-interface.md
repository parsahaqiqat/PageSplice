---
title: Interface
section: Product
---
{{asset screens/workspace-light}}

## Three bars, not five

Today the workspace stacks five bars (header, tabs, toolbar, reader toolbar, status), 191 px of chrome. The redesign has three:

| Bar | Height | Holds |
|---|---|---|
| Tabs | 36 px | Home (the symbol), one tab per PDF, Open, Settings, Help. |
| Toolbar | 44 px | Thumbnails toggle, Undo and Redo, page actions, Highlight and Image, page and zoom, Find, Ask PDF, Pages only, **Save as…**, More. |
| Status | 26 px | Unsaved changes, what is selected, where a paste will land, On your device. |

The reader toolbar's page and zoom controls move into the toolbar, and the document header's title becomes the tab.

## The brand in the interface

- **The primary action is an orange card**: ink on orange, the top-right corner clipped. There is one per area. In the workspace it's **Save as…**.
- **The active tab is a card**: white, its corner clipped, an orange edge on top.
- **Selected pages are orange cards**: an orange frame with the clipped corner, the page number on an orange chip, lifted one step (2 px).
- **The paste slot** (see Pages and paste).
- **Toasts are ink cards** with the clipped corner. Their action is in light orange.
- **The busy indicator is three holes punched in turn.**

Inputs, menus and dialogs keep plain small radii. The clipped corner is for the brand's own surfaces, not for every box.

## The smallest window

{{asset screens/workspace-narrow}}

At 880 x 620, toolbar labels fold into icons with tooltips. Nothing wraps.

## Home

{{asset screens/home-light}}

- **Recent:** each PDF with its first page, when it was opened, and its page count. There's no fake "My workspace" item and no "Local PDF" under every file.
- **One primary action:** Open PDF, or drop PDFs anywhere in the window.
- **Three cards:** the two conversions and the sample PDF.
- **The command line**, with the setup button. It doesn't hide in a sidebar link.

## Pages only

{{asset screens/pages-only-light}}

- One floating bar holds Workspace, Thumbnails, page, zoom, layout, Highlight, and Save as when there are changes.
- Busy work shows as a chip at the bottom: nothing happens silently while the status bar is hidden.

## Components

{{asset ui-kit/pagesplice-css}}

Every screen is built from `pagesplice.css` on `tokens.css`. Lift whole rules into `app.css`; the class names are only for the mockups.
