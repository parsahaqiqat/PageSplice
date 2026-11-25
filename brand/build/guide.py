"""The guideline pages for Specimen: python guide.py -> guidelines/NN-slug.md
Embeds: {{asset collection/slug}}. PageSplice is a sub-brand of Chartaab, so Chartaab's own pages show beside these."""
from ps import ROOT, write
from tokens import CHROME, TEXT

PAGES = [
("PageSplice", "Brand", """
PageSplice is Chartaab's PDF workspace. People use it to read PDFs, move and copy pages between files, highlight text, add images, convert between PDF and Markdown, and ask questions about a PDF. The same file operations work from the desktop app (macOS, Windows, Linux), the `pagesplice` command line, and a local tool server for AI agents. Files stay on the user's computer.

{{asset logo/cards}}

## The idea: two cards

PageSplice is made of two Chartaab cards. **Page** is Chartaab's orange card and **Splice** is an ink card. They are joined where the words meet, and the ink card sits one step higher. Each card keeps its own row of punched holes, so the rows step at the join. That is what the product does: pages from two files meet in a new one.

{{asset logo/symbol}}

## What it keeps from Chartaab

- **The pen.** The word is drawn with the stroke, corner radius and x-height of Chartaab's own letters, so the two names sit together.
- **The card.** The clipped top-right corner, the orange, the ink, the punched holes.
- **Alexandria** for titles.

## What is its own

- The two-card mark and the step.
- **IBM Plex Sans** and **IBM Plex Mono** for the interface and the command line.
- A desktop interface: the paste slot, selection as an orange card, toasts as ink cards.

Wherever PageSplice is shown on its own (the installer, the About box, the download page, the README), it carries the line **A Chartaab product**.
"""),
("Logo", "Brand", """
## The two cards

{{asset logo/cards}}

This is the logo. Use it wherever there is room for it: the home screen, the About box, the installer, the README, the download page.

{{asset logo/anatomy}}

- The join falls in the air between Page and Splice.
- The ink card, and the word on it, sit one step higher than the orange card.
- Page is ink on orange. Splice is white on ink. Never white on orange: it fails contrast (3.1:1).

## On dark grounds

{{asset logo/cards-dark}}

The ink card turns steel (#3A3C44) so it doesn't vanish. The orange card stays as it is.

## One colour

{{asset logo/cards-mono}}

For stamps, embossing and engraving: both cards in one colour, the letters cut out. The step still shows the join.

{{asset logo/cards-mono-white}}

## Symbol and word

{{asset logo/horizontal}}

For narrow headers and toolbars where the two cards would be too wide.

{{asset logo/wordmark-ink}}

The word alone, for running text: a document footer, a heading in the README.

## With the Chartaab line

{{asset logo/endorsed}}

## Clear space

{{asset logo/clear-space}}

Keep the size of the ink card's clipped corner clear on every side.

## Don't

- Don't level the cards: the step is part of the logo.
- Don't swap the colours, or put Splice on orange.
- Don't set the name in a font. The letters are drawn.
- Don't add holes to the wordmark. Holes belong to the symbol.
"""),
("App icons", "Brand", """
## macOS

{{asset app-icon/macos-1024}}

Apple's grid: an 824 px paper tile in a 1024 canvas, the two cards standing on it with a soft shadow. At 16 and 32 px the cards grow and keep one hole each.

{{asset app-icon/macos-icns}}

## Windows and Linux

{{asset logo/symbol}}

The symbol itself, free-standing. On Windows and Linux the icon keeps its own shape. The ink card has a faint paper edge, so it still shows on a dark taskbar. On a light one you can't see the edge.

{{asset app-icon/windows-ico}}

{{asset app-icon/linux-svg}}

## Small sizes

{{asset logo/symbol-small}}

At 24 px and under each card keeps one hole. The `.ico` already holds the small drawing at 16 and 24 px.

## In the repository

The files in `app-icon/tauri/` have the names `apps/desktop/src-tauri/icons/` expects. Copy them over as they are. Don't run `tauri icon` on a single image: it would put the free-standing symbol into the macOS `.icns` as well.
"""),
("Colour", "Foundations", """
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
"""),
("Type", "Foundations", f"""
| Role | Face | Where |
|---|---|---|
| Titles | **Alexandria** 600 | The home screen, dialog titles, empty states, the logo's companion. As in Chartaab. |
| Interface | **IBM Plex Sans** 400/500/600 | Everything else in the app. |
| Code | **IBM Plex Mono** 400/500 | File paths, commands, page ranges, model IDs, error codes. |

Plex came out of IBM, the company that made the punched card.

## The desktop scale

| Token | Size | Use |
|---|---|---|
| `--text-caption` | {TEXT['caption']} px | The status bar, page numbers under thumbnails. **The floor: nothing smaller.** |
| `--text-small` | {TEXT['small']} px | Help text, secondary lines. |
| `--text-ui` | {TEXT['ui']} px | Buttons, tabs, menus, fields. |
| `--text-body` | {TEXT['body']} px | Dialog text, chat answers. |
| `--text-title` | {TEXT['title']} px | Dialog titles (Alexandria). |
| `--text-heading` | {TEXT['heading']} px | Empty states, the drop overlay (Alexandria). |
| `--text-display` | {TEXT['display']} px | The home screen (Alexandria). |

Today most of the app's text is set at 7 to 10 px. Move it onto this scale.

## The document scale

`--size-*` is the scale the Markdown-to-PDF renderer reads. Its values are Chartaab's and are unchanged, so converted PDFs come out the same until the print style changes (see Print).

{{asset fonts/ibmplexsans-wdth-wght}}

{{asset fonts/alexandria-wght}}
"""),
("Icons", "Foundations", """
{{asset icon-files/overview}}

Chartaab's grammar: a 24 px grid, 2 px round strokes in `currentColor`, 2 px from every edge, and solid dots only where a mark is a hole or a point. PageSplice adds one rule: **a page is a card**, its top-right corner clipped at 45 degrees. Never a folded corner.

- **One meaning per icon.** Redo has its own glyph, not a mirrored undo. Highlight is a marker, not the pencil used for Rename. Open PDF is an open folder, not a plus. Convert is two opposite arrows, not Export.
- **Sizes:** 16 px in tabs, menus and the status bar; 18 px in the toolbar; 20 px in dialogs.

## Files

{{asset icon-files/sprite}}

`pagesplice-icons.svg` has every icon as `<symbol id="ps-name">`.

{{asset icon-files/sprite-app}}

`icons.svg` holds the same glyphs under the `cb-` ids the app asks for today (`/icons.svg#cb-copy`). It can replace `apps/desktop/public/icons.svg` as it is. New names such as `redo`, `highlight`, `paste`, `move`, `focus` and `layout-two` are in it too, ready for when the code uses them.
"""),
("Interface", "Product", f"""
{{{{asset screens/workspace-light}}}}

## Three bars, not five

Today the workspace stacks five bars (header, tabs, toolbar, reader toolbar, status), 191 px of chrome. The redesign has three:

| Bar | Height | Holds |
|---|---|---|
| Tabs | {CHROME['tabs']} px | Home (the symbol), one tab per PDF, Open, Settings, Help. |
| Toolbar | {CHROME['toolbar']} px | Thumbnails toggle, Undo and Redo, page actions, Highlight and Image, page and zoom, Find, Ask PDF, Pages only, **Save as…**, More. |
| Status | {CHROME['status']} px | Unsaved changes, what is selected, where a paste will land, On your device. |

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

{{{{asset screens/workspace-narrow}}}}

At 880 x 620, toolbar labels fold into icons with tooltips. Nothing wraps.

## Home

{{{{asset screens/home-light}}}}

- **Recent:** each PDF with its first page, when it was opened, and its page count. There's no fake "My workspace" item and no "Local PDF" under every file.
- **One primary action:** Open PDF, or drop PDFs anywhere in the window.
- **Three cards:** the two conversions and the sample PDF.
- **The command line**, with the setup button. It doesn't hide in a sidebar link.

## Pages only

{{{{asset screens/pages-only-light}}}}

- One floating bar holds Workspace, Thumbnails, page, zoom, layout, Highlight, and Save as when there are changes.
- Busy work shows as a chip at the bottom: nothing happens silently while the status bar is hidden.

## Components

{{{{asset ui-kit/pagesplice-css}}}}

Every screen is built from `pagesplice.css` on `tokens.css`. Lift whole rules into `app.css`; the class names are only for the mockups.
"""),
("Pages and paste", "Product", """
Moving pages between files is what PageSplice is for. This is how it should look and feel.

## Selection

{{asset screens/workspace-light}}

- Click selects one page. Shift-click selects a range. Ctrl (⌘ on a Mac) adds or removes a page.
- Selected pages are **orange cards**: an orange frame with the clipped corner, and the number on an orange chip.
- The current page (the one on the desk) has its number in bold.
- The status bar says how many pages are selected.

## The paste slot

When pages are on the clipboard, **the slot is always visible**: an orange bar between two thumbnails, with a hole at each end, a card showing the count (+2), and where the pages came from.

- Click between any two thumbnails to move it.
- The status bar says where the pages will go: "Paste lands before page 5". It doesn't say "Insert at 5".
- With an empty clipboard, the slot shows only on hover, as a dashed line.

## Dragging

{{asset screens/workspace-drag}}

- The pages being moved fade where they are.
- A stacked card follows the pointer with an ink label ("2 pages").
- The slot shows where they will land.
- Esc cancels.

## Dropping files

{{asset screens/workspace-drop}}

The overlay covers the work area, not the toolbar. It says what will happen ("Add 3 images as pages"), where ("after page 4, one image to a page"), and that Undo takes them out.

## Deleting

{{asset screens/workspace-empty}}

- Delete happens at once, then a toast offers **Undo**. Today the app deletes with no word at all.
- If every page is gone, the desk says so and offers Undo and Paste.

## The paste moment

{{asset motion/paste-demo}}

{{asset motion-video/paste-mp4}}

1. The slot shrinks into the gap.
2. The gap opens.
3. The pages drop in one step, 120 ms apart, each with its orange frame.
4. The frames fade after a second.
5. A toast says "2 pages pasted before page 7" with **Undo**.

With reduced motion, the pages appear in place and the toast still shows.
"""),
("Ask PDF", "Product", """
{{asset screens/workspace-ask}}

- **The panel** is 360 px on the right. Its header holds the chat's name (a menu for switching, renaming and deleting chats), New chat and Close.
- **Page references** are chips ("p. 3") that jump to the page.
- **Proposed pages** arrive as a review card: a thumbnail of each new page, what it was written from, where it goes (a menu), **Read it first**, and **Add page** as the primary action. Nothing is added until the user says so.
- **The composer** sits under one line: the scope (Whole PDF or Selected pages) and the provider. Under the box, one plain sentence says what Send shares and with whom: "Send shares this PDF (31 pages, with unsaved changes) with Anthropic."
- **Setup lives in one place.** Provider, model, key and endpoint are in Settings, Ask PDF. Today there are two provider menus that don't stay in sync. In the panel, the provider is a chip that opens Settings at that section.

{{asset screens/dialog-settings-ai}}

The welcome text stays out of the panel, as the 0.1.0 changelog decided: an empty chat shows only the composer, with "Ask about Field survey.pdf…" as its placeholder.
"""),
("Writing", "Product", """
Name each thing once, and use that name everywhere: the button, its tooltip, the menu, the toast and the help.

| Say | Not |
|---|---|
| Unsaved changes | Edited, Modified |
| Find | Search PDF text, Find in document, Find embedded text |
| Save as… | Save a new PDF, Save arranged pages, Export PDF |
| Export Markdown… | Export (for Markdown) |
| Convert… | Export, when it means a file conversion |
| Help | Help and keyboard shortcuts, CLI guide, Shortcuts |
| Paste lands before page 5 | Insert at 5 |
| Pages only | Pages only view |

## Messages

- **Say what happened and what to do.** "Couldn't save Field survey.pdf" as the title. Then what went wrong, in a sentence, and the way out. The code (`SOURCE_CHANGED`) goes last, in small mono type.
- **Toasts match what happened.** Use a green tick for done, amber for a warning, red for a failure. Today every toast shows a success tick.
- **An action keeps its name.** If the button says Save as, the toast says "Saved". If the button says Paste, the toast says "2 pages pasted".
- **Plurals:** "1 page", "2 pages". Never "1 pages".
- **Ask once, at the right time.** The long warning about bookmarks and signatures shows only when the PDF has them, not on every save.

{{asset screens/dialog-error}}

{{asset screens/dialog-password}}

A wrong password says so, keeps the field, and offers Cancel. Today the same dialog just comes back.

{{asset screens/dialog-unsaved}}
"""),
("Motion", "Product", """
{{asset motion-video/pagesplice-join-mp4}}

**The join.** The Page card arrives (0 to 0.45 s). The Splice card arrives level with it (0.15 to 0.6 s), then steps up a little past its place and settles (0.6 to 0.85 s). Use it for the launch screen and the About box, once.

{{asset motion-video/symbol-join-mp4}}

**The symbol.** It joins the same way, then six holes punch through, 120 ms apart.

{{asset motion/loader}}

**Busy.** Three holes punched in turn, a 1.2 s loop. It shows beside the status text, and in Pages only as a chip.

## Rules

- Motion answers something the user did. Nothing moves on its own except the busy indicator.
- Ease: `cubic-bezier(.2, .8, .2, 1)`. Things that land (pages, holes) use `cubic-bezier(.3, 1.6, .5, 1)`, a small overshoot.
- **Reduced motion:** show the end state at once. Keep toasts and the busy text.

{{asset motion/motion-spec}}
"""),
("Print", "Product", """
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
"""),
("Installers and GitHub", "Product", """
## macOS disk image

{{asset installer/dmg-background}}

660 x 400 (and @2x). The app icon sits at x 180, y 198 and Applications at x 480, y 198. An orange paste slot runs between them. `scripts/package-desktop.mjs` builds the image with `hdiutil` today. To show the background, set it on the mounted volume (a hidden `.background` folder and Finder view settings) or use a DMG tool that does it.

## Windows installer

{{asset installer/nsis-sidebar}}

{{asset installer/nsis-header}}

{{asset installer/wix-dialog}}

{{asset installer/wix-banner}}

BMPs at the sizes the installers expect. In `tauri.conf.json`:

```json
"windows": {
  "nsis": { "headerImage": "installer/nsis-header.bmp", "sidebarImage": "installer/nsis-sidebar.bmp" },
  "wix": { "bannerPath": "installer/wix-banner.bmp", "dialogImagePath": "installer/wix-dialog.bmp" }
}
```

## GitHub

{{asset github/social-preview}}

Set it in the repository's Settings, Social preview.

{{asset github/readme-light}}

{{asset github/readme-dark}}

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/github/readme-header-dark.png">
  <img alt="PageSplice" src="brand/github/readme-header-light.png">
</picture>
```
"""),
("Command line", "Product", """
{{asset cli/terminal}}

The command line keeps the terminal's own colours, and adds only meaning:

- **Saved PDF** and **Saved Markdown** in bold green.
- **Note:** in yellow. The note itself is dimmed.
- **Errors** start with the code in bold red, then one sentence that says what to do: `PASSWORD_REQUIRED This PDF is locked. Pass --password-file with a file that holds its password.`
- Colour only when the output is a terminal. No colour with `--json`, when piped, or when `NO_COLOR` is set.
- No brand colours: terminal themes vary, and orange on a light theme is hard to read.

The agent tools (MCP server, skill) have no visual surface. Their names, `pagesplice` and "PageSplice", follow the Writing page.
"""),
("Hand-off", "Product", """
What's in the repository's `brand-kit` branch, and what's left for the code.

## Drop-ins: the app picks these up as they are

| File | Replaces |
|---|---|
| `design/tokens.css`, `design/tokens.json` | The tokens. Same variable names, plus new ones (`--font-ui`, `--text-*`, `--chrome-*`, `--step-*`, `--color-card-ink`, `--color-desk`, `--color-selection`, `--color-insertion`, `--color-find`). The renderer's values are unchanged. |
| `design/token-manifest.json`, `design/asset-manifest.json` | New SHA-256 digests, so `pnpm test` passes. |
| `apps/desktop/public/app-icon.svg`, `app-icon.png`, `favicon.svg` | The two cards. |
| `apps/desktop/public/icons.svg` | The PageSplice icons under the app's `cb-` ids. |
| `apps/desktop/src-tauri/icons/*` | macOS `.icns` (paper tile), Windows `.ico`, Linux and Store PNGs. |

## For the code

1. **Fonts.** Bundle IBM Plex Sans and IBM Plex Mono from `brand/fonts-src` in `public/fonts`. Set `font-family: var(--font-ui)` on the app root in place of Alexandria. Keep Alexandria for titles.
2. **Type scale.** Move text onto `--text-*`, with 11 px as the floor.
3. **Chrome.** Merge the document header and reader toolbar into the tab bar and toolbar (Interface).
4. **Selection, paste slot, toasts, busy.** As in `brand/ui/pagesplice.css`.
5. **Words.** One name per thing (Writing).
6. **Theme default.** System, not Light.
7. **The print style.** See Print.

## The UI audit

`brand/ui-audit.md` lists 45 problems found in the current code, each with its file and line. The screens above answer the main ones: names, the hidden primary action, deletes with no Undo, invisible insertion targets, the silent wrong password, the busy state in Pages only, and two provider menus.
"""),
]


def main():
    for old in (ROOT / "guidelines").glob("*.md"):
        old.unlink()
    for i, (title, section, body) in enumerate(PAGES, 1):
        slug = title.lower().replace(" ", "-")
        write(f"guidelines/{i:02d}-{slug}.md", f"---\ntitle: {title}\nsection: {section}\n---\n{body.strip()}\n")
    print(len(PAGES), "pages")


if __name__ == "__main__":
    main()
