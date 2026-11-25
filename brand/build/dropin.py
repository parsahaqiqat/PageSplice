"""Refresh the application assets from the checked-in PageSplice kit."""
import hashlib
import json
import shutil

from ps import REPO, ROOT


def copy(source, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / source, destination)


def main():
    design = REPO / "design"
    desktop = REPO / "apps" / "desktop"
    public = desktop / "public"
    native = desktop / "src-tauri"
    web = {
        "app-icon.svg": "app-icon/web/app-icon.svg",
        "app-icon.png": "app-icon/web/app-icon.png",
        "favicon.svg": "app-icon/web/favicon.svg",
        "icons.svg": "icons/icons.svg",
        "pagesplice-cards.svg": "logo/pagesplice-cards.svg",
        "pagesplice-cards-dark.svg": "logo/pagesplice-cards-dark.svg",
        "fonts/IBMPlexSans.ttf": "fonts-src/IBMPlexSans[wdth,wght].ttf",
        "fonts/IBMPlexMono.ttf": "fonts-src/IBMPlexMono-Regular.ttf",
        "fonts/IBMPlexSans-OFL.txt": "fonts-src/IBMPlexSans-OFL.txt",
        "fonts/IBMPlexMono-OFL.txt": "fonts-src/IBMPlexMono-OFL.txt",
    }
    for name, source in web.items():
        copy(source, public / name)
    for name in ("tokens.css", "tokens.json", "token-manifest.json"):
        copy(f"tokens/{name}", design / name)
    for source in (ROOT / "app-icon" / "tauri").iterdir():
        if source.is_file():
            copy(source, native / "icons" / source.name)
    for source in (ROOT / "installer" / "windows").glob("*.bmp"):
        copy(source, native / "installer" / source.name)
    manifest = {
        "brand": "pagesplice",
        "parent": "chartaab",
        "assets": [
            {"file": name, "sha256": hashlib.sha256((public / name).read_bytes()).hexdigest(), "version": 2}
            for name in web
        ],
    }
    (design / "asset-manifest.json").write_bytes(
        (json.dumps(manifest, indent=2) + "\n").encode("utf-8")
    )


if __name__ == "__main__":
    main()
