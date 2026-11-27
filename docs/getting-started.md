# Install, run, or build PageSplice

## Install a GitHub release

Open **Assets** on the [Releases page](https://github.com/parsahaqiqat/PageSplice/releases).
Choose `arm64` for Apple silicon or another ARM64 system, and `x64` for a
64-bit Intel or AMD system.

| Platform | Desktop | CLI |
| --- | --- | --- |
| macOS | Open the `.dmg`, drag PageSplice into Applications, then launch it from there. | Extract the CLI `.tar.gz` and run `./install.sh` from the extracted folder. |
| Windows | Run `.setup.exe` or `.msi`, then open PageSplice from Start. | Extract the CLI `.zip` and run `.\install.ps1` from the extracted folder in PowerShell. |
| Linux | Install the `.deb` with your package manager, or use `chmod +x` on the `.AppImage` and open it. | Extract the CLI `.tar.gz` and run `./install.sh` from the extracted folder. |

Each download has a matching `.sha256` file. Keep it next to the download and
pass its name to `shasum -a 256 -c` on macOS or `sha256sum -c` on Linux. On
Windows, run `Get-FileHash -Algorithm SHA256 -Path $download` with `$download`
set to the downloaded file's path. Compare its hash with the first value in the
checksum file.

Current GitHub packages are development prereleases. macOS builds use ad hoc
signing and lack notarization. Windows installers are unsigned. If a release
is missing your platform, build from source below.

After installing, open the sample PDF from the desktop home screen or run
`pagesplice doctor` in a new terminal. If the shell can't find the CLI, add
the installer's printed `bin` directory to PATH. The CLI package also includes
uninstall scripts. [CLI commands](cli.md) · [Agent setup](agents.md)

## Run from source

Use Node.js 24, pnpm 11.25.0, stable Rust, and Git. Install Apple's Xcode
Command Line Tools on macOS, Visual Studio C++ Build Tools and WebView2 on
Windows, or the native WebKitGTK development packages on Linux. The
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) list the
platform commands. On macOS and Linux, CLI packaging also uses `tar` and `zip`.
On Windows it uses `tar.exe`.

If you need pnpm, run `npm install --global pnpm@11.25.0` after installing
Node.js. Then clone and run the app:

```sh
git clone https://github.com/parsahaqiqat/PageSplice.git
cd PageSplice
pnpm install --frozen-lockfile
pnpm pdfium:stage
pnpm desktop
```

`pnpm pdfium:stage` downloads and verifies the pinned native PDF engine for
your machine. Run it again when you change the target architecture. The desktop
UI and exported PDFs use the design files bundled in the repo.

Use `pnpm dev` for a browser preview of the UI. PDF operations use the native
app started by `pnpm desktop`. To run the CLI directly from the checkout:

```sh
cargo run --locked -p pagesplice-cli -- doctor
cargo run --locked -p pagesplice-cli -- --help
```

## Build an installable package

Run these from the repo root after installing dependencies and staging PDFium.
Build on the target platform and use Node and Rust for the same CPU architecture.

| Package | Command | Output |
| --- | --- | --- |
| macOS desktop | `pnpm package:desktop` | `artifacts/PageSplice-<version>-macos-<arch>.dmg` and `target/release/bundle/macos/PageSplice.app` |
| Windows desktop | `pnpm --dir apps/desktop tauri build --bundles msi,nsis` | `target/release/bundle/msi/` and `target/release/bundle/nsis/` |
| Linux desktop | `pnpm --dir apps/desktop tauri build --bundles deb,appimage` | `target/release/bundle/deb/` and `target/release/bundle/appimage/` |
| CLI | `pnpm package:cli` | Installable archive under `artifacts/` |
| Agent skill | `pnpm package:agents` | Uploadable ZIP under `artifacts/` |

Before building an MSI, see the [Tauri Windows installer prerequisites](https://v2.tauri.app/distribute/windows-installer/).
Install the resulting file using the steps above. On macOS, quit any running
copy before replacing the app in Applications.

[Native PDFium setup](native.md) · [GitHub release workflow](releasing.md)
