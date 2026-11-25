"""Puts the kit into the product repository clone (../../repo), on whatever branch is checked out there:
the drop-ins the app reads today, their SHA-256 manifests, the design doc, and the whole kit under brand/.
    python dropin.py
Never run it on main: the kit goes in as a branch and a pull request."""
from __future__ import annotations

import hashlib
import json
import shutil
import subprocess

from ps import REPO, ROOT

SKIP_DIRS = {"_check", "_frames", "__pycache__", "node_modules"}


def branch():
    return subprocess.run(["git", "-C", str(REPO), "branch", "--show-current"], capture_output=True, text=True).stdout.strip()


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def copy(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def main():
    b = branch()
    if b in ("main", "master", ""):
        raise SystemExit(f"The repo is on '{b}'. Switch to the brand-kit branch first.")
    # tokens
    for f in ("tokens.css", "tokens.json", "token-manifest.json"):
        copy(ROOT / "tokens" / f, REPO / "design" / f)
    # artwork the app shows
    pub = REPO / "apps" / "desktop" / "public"
    copy(ROOT / "app-icon/web/app-icon.svg", pub / "app-icon.svg")
    copy(ROOT / "app-icon/web/app-icon.png", pub / "app-icon.png")
    copy(ROOT / "app-icon/web/favicon.svg", pub / "favicon.svg")
    copy(ROOT / "icons/icons.svg", pub / "icons.svg")
    manifest = {"brand": "pagesplice", "parent": "chartaab", "assets": [
        {"file": f, "sha256": sha(pub / f), "version": 2} for f in ("app-icon.svg", "app-icon.png", "favicon.svg", "icons.svg")]}
    (REPO / "design" / "asset-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")
    # native icons
    for f in (ROOT / "app-icon" / "tauri").iterdir():
        copy(f, REPO / "apps" / "desktop" / "src-tauri" / "icons" / f.name)
    # the kit itself
    dst = REPO / "brand"
    if dst.exists():
        shutil.rmtree(dst)
    for src in ROOT.rglob("*"):
        rel = src.relative_to(ROOT)
        if src.is_dir() or SKIP_DIRS & set(rel.parts) or rel.name.startswith("_"):
            continue
        copy(src, dst / rel)
    # the design doc
    (REPO / "docs" / "design-system.md").write_text(DOC, encoding="utf-8", newline="\n")
    print(f"drop-ins and brand/ written into {REPO} ({b})")


DOC = """# PageSplice design system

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
"""

if __name__ == "__main__":
    main()
