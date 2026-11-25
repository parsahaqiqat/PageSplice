# Chartaab design system

PageSplice bundles its light and dark themes in `design/tokens.css`. The native
PDF renderer reads print values from `design/tokens.json`. The desktop UI uses
the supplied Alexandria typeface under its bundled SIL Open Font License.

The font, app icon, favicon, and icon sprite are in `apps/desktop/public`.
Regenerate the native icon variants from the 1024-pixel source when it changes.

```sh
pnpm --dir apps/desktop tauri icon public/app-icon.png
```

When updating the tokens or artwork, update the SHA-256 digests in
`design/token-manifest.json` and `design/asset-manifest.json`. Run `pnpm test` to
check the bundled files, then review both desktop themes and a sample PDF export.

[Chartaab](https://chartaab.ir)
