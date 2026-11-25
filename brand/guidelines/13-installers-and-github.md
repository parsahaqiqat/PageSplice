---
title: Installers and GitHub
section: Product
---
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
