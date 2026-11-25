# PageSplice design system

PageSplice is a Chartaab product with its own identity: two Chartaab cards made into one. Page sits on the orange
card and Splice on an ink card, one step higher. The full kit is in `brand/`, and its guidelines are in Specimen
under PageSplice, inside Chartaab.

## What the app reads

| File | What it is |
|---|---|
| `design/tokens.css` | Light and dark themes. The variable names the app uses are unchanged; new ones are added for the redesign (`--font-ui`, `--text-*`, `--chrome-*`, `--color-card-ink`, `--color-desk`, `--color-selection`, `--color-insertion`, `--color-find`). |
| `design/tokens.json` | The same, for the Markdown-to-PDF renderer. The values it reads (ink, orange, muted, line, raised, sizes, leading) are the same as before, so PDF output does not change. |
| `apps/desktop/public/app-icon.svg`, `app-icon.png`, `favicon.svg` | The PageSplice symbol. |
| `apps/desktop/public/icons.svg` | The PageSplice icons, under the `cb-` ids the code asks for. |
| `apps/desktop/src-tauri/icons/` | The native icons. macOS uses the paper tile; Windows and Linux use the free-standing symbol. Copy them from `brand/app-icon/tauri/`; don't regenerate them from one image with `tauri icon`. |

When a design file changes, update its SHA-256 in `design/token-manifest.json` or `design/asset-manifest.json`. `brand/build/dropin.py` does both. Then run `pnpm test`.

## The redesign

- `brand/screens/` holds every screen, light and dark.
- `brand/ui/pagesplice.css` has the components they are built from.
- `brand/ui-audit.md` lists 45 problems in the current interface, each with its file and line.
- `brand/guidelines/` has the rules (Interface, Pages and paste, Writing, Hand-off).

## Fonts

The interface is set in IBM Plex Sans and IBM Plex Mono, and titles in Alexandria. All three are under the SIL Open Font License, in `brand/fonts-src/`. Plex isn't bundled in `public/fonts` yet. Add it with the CSS change that sets `font-family: var(--font-ui)`.

[Chartaab](https://chartaab.ir)
