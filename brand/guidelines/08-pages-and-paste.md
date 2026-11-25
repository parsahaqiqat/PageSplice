---
title: Pages and paste
section: Product
---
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
