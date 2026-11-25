---
title: Hand-off
section: Product
---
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
