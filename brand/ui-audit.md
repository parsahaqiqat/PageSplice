# PageSplice UI audit

These are UX problems in the desktop UI as of v0.2.0 (`1171004`), found by reading `apps/desktop/src`. Each one names its file and line. The redesign in `brand/screens` and the guidelines answer the main ones; the answer is in the last column.

| # | Problem | Where | Redesign |
|---|---|---|---|
| 1 | The dirty state has four names: "Edited", "Modified", "Unsaved changes", and "— Edited" in the window title. | App.tsx:1368, :1447, :325; Reader.tsx:445; ReadingControls.tsx:147 | Always "Unsaved changes" (Writing) |
| 2 | Search has four names: "Search PDF text", "Find in document", "Find embedded text", "Find in PDF…". | App.tsx:1692, :1829, :2385 | "Find" |
| 3 | Help has three names: "Help and keyboard shortcuts", "CLI guide", and a dialog titled "Shortcuts". | App.tsx:1331, :1404, :1502, :2380 | "Help" |
| 4 | Saving has four wordings, and Export and Save as are two routes to the same save. | App.tsx:1718, :2384, :918, :2097 | "Save as…" for PDF, "Export Markdown…" for Markdown |
| 5 | "Save as" loses its accent in the workspace, so the toolbar has no primary action. | app.css:2061-2065 | Save as is the one orange card |
| 6 | Redo is the undo icon mirrored. Highlight and Rename share the `edit` icon. | App.tsx:1589-1592, :1681; AiPanel.tsx:136 | New `redo` and `highlight` icons |
| 7 | Convert and Export share the `export` icon. Open PDF uses `add` in one place and `folder` in another, and Paste also uses `add`. | App.tsx:1344, :1411, :1711, :1352, :1424, :1534, :1607 | `convert`, `open`, `paste` icons |
| 8 | One toolbar group mixes icon-only and labelled buttons. | App.tsx:1583-1702 | Labels on the page actions; they fold to icons only when the window is narrow |
| 9 | The Search and Text toggles have no aria-pressed and ignore the PDF's extraction permission. | App.tsx:1691-1702 vs :1100, :1149 | — (code) |
| 10 | Selecting an image swaps toolbar buttons, so the toolbar jumps. | App.tsx:1656-1704 | Keep the toolbar fixed; image actions go in a contextual bar |
| 11 | Deleting pages has no confirmation and no Undo toast. | App.tsx:1253-1260, :1618-1625 | Toast with Undo |
| 12 | Copy, paste and delete keys work only when the thumbnails have focus, and nothing shows that. | App.tsx:1211, :1236-1260 | Focus ring on the thumbnail column; make the keys work from the desk too |
| 13 | Esc clears the page selection everywhere, but does nothing in the search box. | App.tsx:1278-1281, :1201-1209 | — (code) |
| 14 | {mod}F toggles search even with no document open. | App.tsx:1227-1231 | — (code) |
| 15 | A wrong password reopens the same dialog with no message, no Cancel and no file name. | App.tsx:430-432, :2040-2071 | Error line, Cancel, file name in the title |
| 16 | Move and page-jump ignore invalid numbers without saying so. | App.tsx:2229-2234, :1953-1963 | Inline error under the field |
| 17 | The error dialog is always "Action failed", shows the raw code first and has no retry. | App.tsx:2027, :2032 | Title names what failed; code last; actions |
| 18 | Every toast shows a success check, warnings and failures too. | App.tsx:2004 | Typed toasts |
| 19 | Dropping images with no PDF open shows the overlay, then an error dialog as well. | App.tsx:2021, :526-529 | One message, in the overlay |
| 20 | Pages only has no busy indicator, no zoom buttons, and its controls hide with no hint. | App.tsx:1920; Reader.tsx:437; ReadingControls.tsx:78-86 | Floating bar with zoom; busy chip |
| 21 | The insertion targets are invisible 20 px buttons, and "Insert at {n}" is jargon. | ThumbnailPanel.tsx:254-260; App.tsx:1765, :1940-1942 | Visible paste slot; "Paste lands before page 5" |
| 22 | The Paste tooltip says "Paste 0 pages" when the clipboard is empty. | App.tsx:1606 | Disabled Paste with no count |
| 23 | The thumbnails' empty state says "undo" but has no Undo button. | ThumbnailPanel.tsx:335-341 | Undo and Paste in the empty state |
| 24 | The `list` icon in the thumbnail heading looks clickable but isn't. | ThumbnailPanel.tsx:230 | Heading is "Pages" and the count |
| 25 | A highlight can only be removed from a hover "×" in highlight mode. | Annotations.tsx:56-71 | Select a highlight to remove it, in any mode |
| 26 | The shortcut list is incomplete and mixes notations. | App.tsx:2382-2393 | — (content) |
| 27 | The native menu exists only on macOS, so Windows users lose those shortcuts. | src-tauri/src/main.rs:55-56 | — (code) |
| 28 | Zoom limits disagree (0.1 vs 0.25), and the % button has no label. | Reader.tsx:451, :234; App.tsx:1158, :1273 | — (code) |
| 29 | The page position shows twice in the workspace. | Reader.tsx:443; App.tsx:1944-1966 | Once, in the toolbar |
| 30 | Most text is 7 to 10 px. | app.css:707, :734, :344, :366, :385, :834, :1059 | `--text-*` scale, 11 px floor |
| 31 | The 850 px breakpoint never applies, because the minimum window is 880 px. | app.css:1788 | Design for 880 |
| 32 | The fake "My workspace" item, "Local PDF" under every file, "DEV" always on. | App.tsx:1471, :1490, :1508 | Removed from Home |
| 33 | "Try a sample PDF" sits under "Convert files", and aria-labels hide the card subtitles. | App.tsx:1540-1566 | Own card |
| 34 | "Waiting for macOS…" appears on every platform. | App.tsx:2348 | — (code) |
| 35 | "{n} pages copied." has no singular. | App.tsx:2361 | Plurals rule |
| 36 | The Convert fine print uses jargon, changing the format clears the file, and the picker opens before the dialog. | App.tsx:2205, :2181-2184, :974 | New Convert dialog |
| 37 | Export puts the Markdown engine above the PDF option, and its text repeats the title. | App.tsx:2074-2088 | Export Markdown only |
| 38 | The long save warning appears on every save. | App.tsx:917 | Only when the PDF has bookmarks, forms or signatures |
| 39 | Opening search closes Ask PDF without saying so, and the other way round. | App.tsx:130-132, :1376-1380 | One side panel, switched by its button |
| 40 | Search has no per-page count and no next/previous match. | App.tsx:1876-1880; api.ts:63 | Count per page, Previous and Next |
| 41 | Ask PDF has no empty state, and its links open Settings at the top. | AiPanel.tsx:611-700, :533, :734 | Placeholder names the PDF; opens Settings at Ask PDF |
| 42 | Two provider menus that don't stay in sync; Load models is manual. | AiPanel.tsx:539-608; AiSettings.tsx:16-18, :109-115 | Setup only in Settings |
| 43 | The two chat-limit messages are worded differently, "Chat deleted. Undo" never goes away, and New chat is disabled with no reason given. | AiPanel.tsx:358, :744, :145-164, :530 | — (content) |
| 44 | The password and error dialogs can both be open. | App.tsx:2026, :2040 | — (code) |
| 45 | The theme defaults to Light, not System. The workspace thumbnail setting isn't saved. | App.tsx:81, :106-110 | System by default |
