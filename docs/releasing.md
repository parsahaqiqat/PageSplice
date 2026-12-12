# Building and releasing PageSplice

Find installers under **Assets** on the [Releases page](https://github.com/parsahaqiqat/PageSplice/releases).
For local builds and installation, follow the [setup guide](getting-started.md).

Update the version in both package manifests, `Cargo.toml`, `Cargo.lock`, and
`apps/desktop/src-tauri/tauri.conf.json`. Commit those changes, then push the
matching version tag. For example:

```sh
git tag v1.0.0
git push origin v1.0.0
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
publishes it as the **latest release** after verifying all 34 download assets
and checksums, including GitHub upload digests. The superseded v0.1.0, v0.2.0,
and v0.3.0 releases are removed only after successful publication; their Git
tags remain in the repository. Desktop packages use development identifiers.
macOS DMGs are signed ad hoc and require notarization for production distribution.
Windows installers are unsigned.

Before publishing, run the checks in the README and review `cargo audit`
(install with `cargo install cargo-audit --locked`). CI checks the Rust lockfile
for known vulnerabilities as well as auditing JavaScript dependencies. Audit
warnings also need review: the Linux desktop dependency tree currently includes
GLib 0.18.5 with the `VariantStrIter` soundness advisory RUSTSEC-2024-0429,
alongside upstream maintenance warnings. A passing vulnerability check does not
clear those warnings or replace native Windows/Linux acceptance testing.

The workflow requires no repository secrets. Its release job uses the built-in
`GITHUB_TOKEN` with permission to create releases and upload
assets. GitHub-hosted ARM runners are used for native ARM builds. GitHub
standard runners are free for this public repository. No paid runners are used.
An account-level billing restriction can still prevent GitHub from starting jobs;
inspect the failed job annotations if a run fails without executing any steps.
