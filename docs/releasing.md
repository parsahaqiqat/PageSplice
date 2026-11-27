# Building and releasing PageSplice

Find installers under **Assets** on the [Releases page](https://github.com/parsahaqiqat/PageSplice/releases).
For local builds and installation, follow the [setup guide](getting-started.md).

Update the version in both package manifests, `Cargo.toml`, `Cargo.lock`, and
`apps/desktop/src-tauri/tauri.conf.json`. Commit those changes, then push the
matching version tag. For example:

```sh
git tag v0.2.0
git push origin v0.2.0
```

You can also run **Release builds** from the Actions tab on `main`. The workflow
reads the version from the repository and creates the tag at publication.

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

After all six matrix builds succeed, GitHub uploads the assets to a draft and
publishes it as a **prerelease**. Desktop packages use development identifiers.
macOS DMGs are signed ad hoc and require notarization for production distribution.
Windows installers are unsigned.

The workflow requires no repository secrets. Its release job uses the built-in
`GITHUB_TOKEN` with permission to create releases and upload
assets. GitHub-hosted ARM runners are used for native ARM builds; Actions usage
limits and billing apply to this private repository.
