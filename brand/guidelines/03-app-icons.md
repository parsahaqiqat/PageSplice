---
title: App icons
section: Brand
---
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
