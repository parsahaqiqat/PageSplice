# Building and releasing PageSplice

Push a version tag matching the version in `package.json`, `Cargo.toml` and
`apps/desktop/src-tauri/tauri.conf.json`:

```sh
git tag v0.1.0
git push origin v0.1.0
```

The **Release builds** workflow builds on native GitHub-hosted runners for six
targets:

| Target | Desktop downloads | CLI download |
| --- | --- | --- |
| macOS ARM64 | `.dmg` | `.tar.gz` |
| macOS x64 | `.dmg` | `.tar.gz` |
| Linux ARM64 | `.deb`, `.AppImage` | `.tar.gz` |
| Linux x64 | `.deb`, `.AppImage` | `.tar.gz` |
| Windows ARM64 | `.msi`, NSIS setup `.exe` | `.zip` |
| Windows x64 | `.msi`, NSIS setup `.exe` | `.zip` |

Each downloadable file has a `.sha256` sidecar. The release also includes the
portable PageSplice agent skill. Native PDFium is staged from the pinned,
architecture-specific artifact and the CLI package is checked by running its
bundled engine before it is collected.

After every matrix build succeeds, GitHub creates a **draft release** with all
assets. Review the downloads before publishing. The current desktop packages use
local development identifiers and are unsigned; macOS DMGs use ad-hoc signing
and are not notarized. Add publisher signing and notarization credentials and
release configuration before publishing production builds. CI package builds are
not the same as manual installation testing on every operating system and CPU.

The workflow requires no repository secrets to create draft releases. Its release
job uses the built-in `GITHUB_TOKEN` with permission to create releases and upload
assets. GitHub-hosted ARM runners are used for native ARM builds; Actions usage
limits and billing apply to this private repository.
