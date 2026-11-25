"""Packs the rendered icon PNGs into each platform's format. Run after render.mjs jobs/logo.json.
    app-icon/macos/PageSplice.icns         the paper tile (Apple's grid)
    app-icon/windows/PageSplice.ico        the free-standing symbol, 16-256 (one hole a card at 16 and 24)
    app-icon/linux/hicolor/<n>x<n>/apps/pagesplice.png + scalable/apps/pagesplice.svg
    app-icon/tauri/                        the file names apps/desktop/src-tauri/icons expects, ready to copy over
    app-icon/web/                          favicon.svg, favicon.ico, app-icon.svg / .png for apps/desktop/public
"""
from __future__ import annotations

import shutil

from PIL import Image

from logo_files import symbol
from ps import ROOT, Manifest, svg, write

SRC = ROOT / "app-icon" / "src"


def im(name):
    return Image.open(SRC / name).convert("RGBA")


def main():
    m = Manifest("app-icon")
    out = ROOT / "app-icon"
    for d in ("macos", "windows", "linux", "tauri", "web"):
        (out / d).mkdir(parents=True, exist_ok=True)

    # macOS
    mac = [im(f"macos-{px}.png") for px in (1024, 512, 256, 128, 64, 32, 16)]
    mac[0].save(out / "macos" / "PageSplice.icns", append_images=mac[1:])
    shutil.copy(SRC / "macos-1024.png", out / "macos" / "PageSplice-1024.png")
    m.add("app-icon", "app-icon/macos/PageSplice.icns", "macos-icns", "macOS icon (.icns)", "The paper tile with the two cards, 16 to 1024 px; 16 and 32 use the one-hole cards.", ["icon", "macos"])
    m.add("app-icon", "app-icon/macos/PageSplice-1024.png", "macos-1024", "macOS icon, 1024 px", "For the App Store and marketing.", ["icon", "macos", "png"])

    # Windows: exact images per size, the small symbol at 16 and 24
    sizes = (256, 64, 48, 32, 24, 16)
    imgs = [im(f"symbol-{px}.png") for px in sizes]
    imgs[0].save(out / "windows" / "PageSplice.ico", sizes=[(s, s) for s in sizes], append_images=imgs[1:])
    m.add("app-icon", "app-icon/windows/PageSplice.ico", "windows-ico", "Windows icon (.ico)", "The free-standing two cards with a faint paper edge on the ink card, so it holds on a dark taskbar. 16 to 256 px.", ["icon", "windows"])

    # Linux hicolor
    for px in (16, 24, 32, 48, 64, 128, 256, 512):
        d = out / "linux" / "hicolor" / f"{px}x{px}" / "apps"
        d.mkdir(parents=True, exist_ok=True)
        shutil.copy(SRC / f"symbol-{px}.png", d / "pagesplice.png")
    d = out / "linux" / "hicolor" / "scalable" / "apps"
    d.mkdir(parents=True, exist_ok=True)
    shutil.copy(SRC / "symbol-1024.svg", d / "pagesplice.svg")
    m.add("app-icon", "app-icon/linux/hicolor/scalable/apps/pagesplice.svg", "linux-svg", "Linux icon, scalable", "For the hicolor theme; PNGs from 16 to 512 px sit beside it in the kit.", ["icon", "linux"])
    m.add("app-icon", "app-icon/linux/hicolor/256x256/apps/pagesplice.png", "linux-256", "Linux icon, 256 px", "hicolor/256x256/apps/pagesplice.png", ["icon", "linux", "png"])

    # Tauri: same names as apps/desktop/src-tauri/icons
    t = out / "tauri"
    for name, px in [("32x32.png", 32), ("64x64.png", 64), ("128x128.png", 128), ("128x128@2x.png", 256), ("icon.png", 512),
                     ("Square30x30Logo.png", 30), ("Square44x44Logo.png", 44), ("Square71x71Logo.png", 71), ("Square89x89Logo.png", 89),
                     ("Square107x107Logo.png", 107), ("Square142x142Logo.png", 142), ("Square150x150Logo.png", 150),
                     ("Square284x284Logo.png", 284), ("Square310x310Logo.png", 310), ("StoreLogo.png", 50)]:
        shutil.copy(SRC / f"symbol-{px}.png", t / name)
    shutil.copy(out / "macos" / "PageSplice.icns", t / "icon.icns")
    shutil.copy(out / "windows" / "PageSplice.ico", t / "icon.ico")

    # web / the app's public folder
    w = out / "web"
    write("app-icon/web/app-icon.svg", svg(1024, 1024, symbol(1024), "PageSplice"))
    shutil.copy(SRC / "symbol-1024.png", w / "app-icon.png")
    write("app-icon/web/favicon.svg", svg(32, 32, symbol(32, small=True), "PageSplice"))
    fav = [im(f"symbol-{px}.png") for px in (48, 32, 16)]
    fav[0].save(w / "favicon.ico", sizes=[(48, 48), (32, 32), (16, 16)], append_images=fav[1:])
    m.add("app-icon", "app-icon/web/favicon.svg", "favicon-svg", "Favicon, SVG", "The one-hole cards, for the webview and the download page.", ["icon", "favicon"])
    m.add("app-icon", "app-icon/web/favicon.ico", "favicon-ico", "Favicon, ICO", "16, 32 and 48 px.", ["icon", "favicon"])
    m.add("app-icon", "app-icon/web/app-icon.svg", "in-app-icon", "In-app icon", "The symbol as the app shows it on its own home screen and About box.", ["icon"])
    m.save()


if __name__ == "__main__":
    main()
