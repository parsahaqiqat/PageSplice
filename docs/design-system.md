# Design integration

Authenticated `GET /brands` resolved `chartaab` as the available brand.
the exported `--color-*`, palette, spacing, radius, elevation and motion tokens.
Both theme variants are supplied by the API. The font is the user-provided
Alexandria variable TTF, licensed under OFL; all UI text uses Alexandria as requested,
overriding the brand guideline's Vazirmatn body-font recommendation.

Bearer authentication, checks MIME types, parses CSS, rejects remote imports and
URL declarations, and validates both formats before replacing any snapshots.
The manifest stores per-file ETags, content versions and deterministic SHA-256
digests. A 304 is accepted only when the matching cached file exists and its hash
matches. Credential errors, rate limits and network failures preserve good data.
The ten stubbed HTTP tests cover these paths. Release builds need no API calls.

`asset-manifest.json` pins versioned API paths and upstream hashes for the original
before writing. Tauri desktop icon variants are generated from the 1024px original
using `pnpm --dir apps/desktop tauri icon public/app-icon.png`.

Brand artwork is bundled at the owner's request. Permission and attribution for
public redistribution are a release gate, not assumed from authenticated access.
