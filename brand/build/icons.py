"""PageSplice's interface icons. Chartaab's grammar: a 24 px grid, 2 px round strokes in currentColor, 2 px from every
edge, solid dots only where a mark is a hole or a point. PageSplice's own rule: a page is a card, its top-right corner
clipped at 45 degrees, never a folded corner.

    python icons.py -> icons/svg/*.svg, icons/pagesplice-icons.svg (sprite, ps- ids),
                       icons/icons.svg (the same glyphs with the app's cb- ids, a drop-in for apps/desktop/public),
                       icons/icons.json, icons/overview.html
"""
from __future__ import annotations

import json

from ps import INK, MUTED, Manifest, write

dot = lambda x, y, r=1.25: f'<circle cx="{x}" cy="{y}" r="{r}" fill="currentColor" stroke="none"/>'
P = lambda d: f'<path d="{d}"/>'
C = lambda x, y, r: f'<circle cx="{x}" cy="{y}" r="{r}"/>'
R = lambda x, y, w, h, r=2: f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/>'
FILL = lambda x, y, w, h, r=2: f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="currentColor"/>'


def page(x0, y0, x1, y1, c=3.5):
    return f"M{x0} {y0}H{x1 - c}L{x1} {y0 + c}V{y1}H{x0}Z"


GROUPS = [
    ("Pages", {
        "page": ("Page", P(page(6, 3.5, 18, 20.5)) + P("M9 11h6M9 14.5h6")),
        "pages": ("Pages", P(page(4.5, 7, 15.5, 21, 3)) + P("M8.5 7V3.5h8l3 3V17h-4")),
        "copy": ("Copy pages", P(page(4.5, 7, 15.5, 21, 3)) + P("M8.5 7V3.5h8l3 3V17h-4")),
        "paste": ("Paste pages", P("M8 5H6.5A1.5 1.5 0 0 0 5 6.5v13A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 17.5 5H16") + R(8, 3, 8, 4, 1) + P("M9 11.5h6M9 15h6M9 18.5h3.5")),
        "insert": ("Insert here", P("M5 3.5V7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 7V3.5M5 20.5V17a1.5 1.5 0 0 1 1.5-1.5h11A1.5 1.5 0 0 1 19 17v3.5M8.5 12h7") + dot(5, 12, 1.4) + dot(19, 12, 1.4)),
        "move": ("Move pages", P(page(3.5, 4.5, 13, 19.5, 3)) + P("M18 4v16M15.5 6.5 18 4l2.5 2.5M15.5 17.5 18 20l2.5-2.5")),
        "extract": ("Extract pages", P("M14 9V7.5l-3.5-3.5H4v16.5h10V17") + P("M9 13h11.5M17.5 10l3 3-3 3")),
        "delete": ("Delete", P("M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 11v5.5M13.5 11v5.5")),
        "splice": ("PageSplice", P("M4 7h7.5v13.5H4z") + P("M11.5 4.5h5.5l3 3v10.5h-8.5") + dot(7.75, 16.5) + dot(15.75, 14)),
    }),
    ("Document", {
        "file": ("PDF", P(page(6, 3.5, 18, 20.5)) + P("M9 11h6M9 14.5h6M9 18h3.5")),
        "markdown": ("Markdown", R(2.5, 6, 19, 12, 2) + P("M6 15V9l2.5 3L11 9v6M16.5 9v6M14 12.5l2.5 2.5 2.5-2.5")),
        "convert": ("Convert", P("M4.5 9h12L13 5.5M19.5 15h-12l3.5 3.5")),
        "folder": ("Folder", P("M3.5 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z")),
        "open": ("Open PDF", P("M3.5 19V6.5A1.5 1.5 0 0 1 5 5h4l2 2h7a1.5 1.5 0 0 1 1.5 1.5V10M3.5 19l2.5-8h15l-2.5 8z")),
        "download": ("Save as", P("M12 4v11M7 10.5l5 5 5-5M4.5 20h15")),
        "export": ("Export", P("M14 4h6v6M20 4l-8.5 8.5M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5")),
        "upload": ("Drop files", P("M12 15.5v-11M7 9l5-5 5 5M4.5 20h15")),
        "image": ("Image", R(3.5, 4.5, 17, 15) + P("M3.5 16l5-5 4 4 2.5-2.5 5 5") + dot(15.5, 9, 1.5)),
        "text": ("Page text", P("M5 5h14M12 5v14M9.5 19h5")),
        "lock": ("Protected", R(5, 10.5, 14, 10) + P("M8 10.5V8a4 4 0 0 1 8 0v2.5") + dot(12, 15.5)),
        "unlock": ("Unlocked", R(5, 10.5, 14, 10) + P("M8 10.5V8a4 4 0 0 1 7.6-1.7") + dot(12, 15.5)),
        "signature": ("Signed", P("M3.5 16c2.5 0 3.5-8.5 6-8.5s1 6.5 3.5 6.5 2-2.5 4-2.5c1 0 1.5 1 3.5 1M3.5 20h17")),
        "scan": ("Scanned page", P("M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 12h16")),
    }),
    ("Edit", {
        "undo": ("Undo", P("M9 14 4.5 9.5 9 5M4.5 9.5h10a5 5 0 0 1 0 10H11")),
        "redo": ("Redo", P("M15 14l4.5-4.5L15 5M19.5 9.5h-10a5 5 0 0 0 0 10H13")),
        "highlight": ("Highlight", P("M14 4.5l5.5 5.5L12 17.5 6.5 12zM6.5 12 4 17.5l2.5 2.5 5.5-2.5M15 21h5.5")),
        "edit": ("Rename", P("M14.5 5.5l4 4L9 19l-5 1 1-5zM12.5 7.5l4 4")),
        "add": ("Add", P("M12 5v14M5 12h14")),
        "close": ("Close", P("M6 6l12 12M18 6 6 18")),
        "check": ("Done", P("M4.5 12.5l5 5 10-11")),
        "search": ("Find", C(11, 11, 6.5) + P("M20 20l-4.4-4.4")),
        "sort": ("Sort", P("M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5")),
        "grip": ("Drag", dot(9, 6) + dot(15, 6) + dot(9, 12) + dot(15, 12) + dot(9, 18) + dot(15, 18)),
    }),
    ("View", {
        "sidebar-left": ("Thumbnails", R(3.5, 4.5, 17, 15) + P("M9.5 4.5v15")),
        "sidebar-right": ("Side panel", R(3.5, 4.5, 17, 15) + P("M14.5 4.5v15")),
        "focus": ("Pages only", P("M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15")),
        "grid": ("Workspace", R(4, 4, 6.5, 6.5, 1.5) + R(13.5, 4, 6.5, 6.5, 1.5) + R(4, 13.5, 6.5, 6.5, 1.5) + R(13.5, 13.5, 6.5, 6.5, 1.5)),
        "layout-one": ("One page", R(7, 3.5, 10, 17, 1.5)),
        "layout-one-scroll": ("One page continuous", R(7, 3, 10, 11, 1.5) + P("M7 21v-2.5A1.5 1.5 0 0 1 8.5 17h7a1.5 1.5 0 0 1 1.5 1.5V21")),
        "layout-two": ("Two pages", R(3, 5, 8, 14, 1.5) + R(13, 5, 8, 14, 1.5)),
        "layout-two-scroll": ("Two pages continuous", R(3, 3, 8, 11, 1.5) + R(13, 3, 8, 11, 1.5) + P("M3 21v-2.5A1.5 1.5 0 0 1 4.5 17h5a1.5 1.5 0 0 1 1.5 1.5V21M13 21v-2.5a1.5 1.5 0 0 1 1.5-1.5h5a1.5 1.5 0 0 1 1.5 1.5V21")),
        "zoom-in": ("Zoom in", C(10.5, 10.5, 6.5) + P("M20 20l-4.6-4.6M7.5 10.5h6M10.5 7.5v6")),
        "zoom-out": ("Zoom out", C(10.5, 10.5, 6.5) + P("M20 20l-4.6-4.6M7.5 10.5h6")),
        "fit-width": ("Fit width", R(3.5, 5.5, 17, 13) + P("M7 12h10M9.5 9.5 7 12l2.5 2.5M14.5 9.5 17 12l-2.5 2.5")),
        "fit-page": ("Fit page", R(3.5, 3.5, 17, 17) + P(page(8.5, 7, 15.5, 17, 2.5))),
        "actual-size": ("Actual size", P("M6.5 8.5 8.5 7v10M15.5 8.5 17.5 7v10") + dot(12, 10, 1.15) + dot(12, 14.5, 1.15)),
        "first-page": ("First page", P("M6.5 6v12M17 6l-6 6 6 6")),
        "last-page": ("Last page", P("M17.5 6v12M7 6l6 6-6 6")),
        "chevron-left": ("Previous page", P("M14.5 6l-6 6 6 6")),
        "chevron-right": ("Next page", P("M9.5 6l6 6-6 6")),
        "chevron-up": ("Up", P("M6 14.5l6-6 6 6")),
        "chevron-down": ("Down", P("M6 9.5l6 6 6-6")),
        "arrow-left": ("Back", P("M19 12H5M11 6l-6 6 6 6")),
        "arrow-right": ("Go", P("M5 12h14M13 6l6 6-6 6")),
        "arrow-up": ("Up", P("M12 19V5M6 11l6-6 6 6")),
        "arrow-down": ("Down", P("M12 5v14M6 13l6 6 6-6")),
    }),
    ("Ask PDF", {
        "chat": ("Ask PDF", P("M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-7.5l-4.5 4v-4H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5z")),
        "chat-new": ("New chat", P("M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-7.5l-4.5 4v-4H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5zM12 7.5v5.5M9.25 10.25h5.5")),
        "send": ("Send", P("M12 19.5V5M6.5 10.5 12 5l5.5 5.5")),
        "stop": ("Stop", FILL(7, 7, 10, 10, 2)),
        "cite": ("Page reference", P(page(6, 3.5, 18, 20.5)) + P("M9 12.5h6M12 9.5v6")),
        "key": ("Provider token", C(8, 15.5, 4) + P("M11 12.5l8.5-8.5M16 7l2.5 2.5M14 9l2 2")),
        "server": ("Endpoint", R(4, 4, 16, 7) + R(4, 13, 16, 7) + dot(8, 7.5) + dot(8, 16.5)),
        "link": ("Link", P("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1")),
        "external": ("Opens your browser", P("M14 4h6v6M20 4l-8.5 8.5M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5")),
    }),
    ("App", {
        "home": ("Home", P("M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19z")),
        "settings": ("Settings", P("M4 7h9M17 7h3M4 17h3M11 17h9") + C(15, 7, 2) + C(9, 17, 2)),
        "help": ("Help", C(12, 12, 8.5) + P("M9.6 9.6a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.9.6-.9 1.2v.6") + dot(12, 16.8)),
        "keyboard": ("Shortcuts", R(2.5, 6, 19, 12) + dot(6.5, 10) + dot(10, 10) + dot(13.5, 10) + dot(17, 10) + P("M8 14.5h8")),
        "terminal": ("Command line", R(3, 4.5, 18, 15) + P("M7 10l3 2.5L7 15M12.5 15.5H17")),
        "code": ("Code", P("M8.5 7.5 4 12l4.5 4.5M15.5 7.5 20 12l-4.5 4.5")),
        "plug": ("Agent tools", P("M9 3.5v4M15 3.5v4M6.5 7.5h11V11a5.5 5.5 0 0 1-11 0zM12 16.5v4")),
        "clock": ("Recent", C(12, 12, 8.5) + P("M12 7.5V12l3 2")),
        "docs": ("Guide", P("M12 6.5c-2-1.6-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6-.1-8 1.5zM12 6.5V20")),
        "layers": ("Library", P("M12 4 3.5 8.5 12 13l8.5-4.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5")),
        "list": ("List", P("M9 6.5h11M9 12h11M9 17.5h11") + dot(5, 6.5) + dot(5, 12) + dot(5, 17.5)),
        "more": ("More", dot(5.5, 12, 1.6) + dot(12, 12, 1.6) + dot(18.5, 12, 1.6)),
        "sun": ("Light", C(12, 12, 3.5) + P("M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4")),
        "moon": ("Dark", P("M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a8 8 0 1 0 10 10z")),
        "monitor": ("System", R(3, 4, 18, 12.5) + P("M9 20.5h6M12 16.5v4")),
        "info": ("Note", C(12, 12, 8.5) + P("M12 11v5.5") + dot(12, 7.8)),
        "warning": ("Warning", P("M10.3 4.6 2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0zM12 9.5v4.5") + dot(12, 17)),
        "error": ("Error", C(12, 12, 8.5) + P("M9 9l6 6M15 9l-6 6")),
        "success": ("Saved", C(12, 12, 8.5) + P("M8 12.5l2.7 2.7L16 9.8")),
        "shield": ("On your device", P("M12 3.5 19 6v5.5c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6zM8.8 12.2l2.2 2.2 4.2-4.4")),
        "eye": ("Show", P("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z") + C(12, 12, 3)),
        "eye-off": ("Hide", P("M4 4l16 16M9.9 6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.7 3.4M6.6 7.6C4 9.4 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2")),
    }),
]

ICONS = {k: v for _, g in GROUPS for k, v in g.items()}
WRAP = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'


def icon_svg(key, size=24):
    label, body = ICONS[key]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="{size}" height="{size}" {WRAP} role="img" aria-label="{label}">'
            f"<title>{label}</title>{body}</svg>\n")


def inline(key, cls="ps-icon"):
    return f'<svg class="{cls}" viewBox="0 0 24 24" {WRAP} aria-hidden="true">{ICONS[key][1]}</svg>'


def main():
    m = Manifest("icons")
    for k in ICONS:
        write(f"icons/svg/{k}.svg", icon_svg(k))
        m.add("icons", f"icons/svg/{k}.svg", k, ICONS[k][0], "", ["icon"])
    sprite = "".join(f'<symbol id="ps-{k}" viewBox="0 0 24 24">{b}</symbol>' for k, (_, b) in ICONS.items())
    write("icons/pagesplice-icons.svg", f'<svg xmlns="http://www.w3.org/2000/svg" {WRAP} style="display:none">{sprite}</svg>\n')
    # the drop-in: the app asks for /icons.svg#cb-<name>; keep that prefix until the code moves to ps-
    cb = "".join(f'<symbol id="cb-{k}" viewBox="0 0 24 24">{b}</symbol>' for k, (_, b) in ICONS.items())
    write("icons/icons.svg", f'<svg xmlns="http://www.w3.org/2000/svg" {WRAP} style="display:none">{cb}</svg>\n')
    write("icons/icons.json", json.dumps({g: {k: v[0] for k, v in items.items()} for g, items in GROUPS}, indent=1))
    m.add("icon-files", "icons/pagesplice-icons.svg", "sprite", "pagesplice-icons.svg (sprite)", 'Every icon as <symbol id="ps-name">: <svg><use href="#ps-page"/></svg>. It follows the text colour.', ["icon", "sprite"])
    m.add("icon-files", "icons/icons.svg", "sprite-app", "icons.svg (drop-in for the app)", "The same glyphs under the cb- ids the desktop app asks for today, so it can replace apps/desktop/public/icons.svg as is.", ["icon", "sprite"])
    m.add("icon-files", "icons/icons.json", "names", "icons.json", "Names and labels, by group.", ["icon", "data"])

    groups = []
    for g, items in GROUPS:
        cells = "".join(f'<figure><div class="ic">{inline(k)}</div><figcaption><b>{v[0]}</b><code>{k}</code></figcaption></figure>' for k, v in items.items())
        groups.append(f"<section><h2>{g}</h2><div class='grid'>{cells}</div></section>")
    css = (f"body{{margin:0;padding:40px 48px;background:#fff;color:{INK};font:13px 'IBM Plex Sans',system-ui}}"
           "h1{font:600 26px Estedad,system-ui;margin:0 0 4px}p{margin:0 0 28px;color:" + MUTED + "}"
           "h2{font:600 15px Estedad,system-ui;margin:26px 0 12px}"
           ".grid{display:grid;grid-template-columns:repeat(8,1fr);gap:10px}figure{margin:0;border:1px solid #E4E4E8;border-radius:10px;padding:14px 8px 10px;text-align:center}"
           ".ic{height:44px;display:flex;align-items:center;justify-content:center}.ps-icon{width:28px;height:28px}"
           "figcaption{display:flex;flex-direction:column;gap:2px;margin-top:6px;line-height:1.25}figcaption b{font-weight:500}figcaption code{font:11px 'IBM Plex Mono',monospace;color:" + MUTED + "}")
    fonts = ("<style>@font-face{font-family:Estedad;src:url('../fonts-src/Estedad[wght].ttf');font-weight:100 900}"
             "@font-face{font-family:'IBM Plex Sans';src:url('../fonts-src/IBMPlexSans[wdth,wght].ttf');font-weight:100 700}"
             "@font-face{font-family:'IBM Plex Mono';src:url('../fonts-src/IBMPlexMono-Regular.ttf')}</style>")
    write("icons/overview.html", f'<!doctype html><meta charset="utf-8">{fonts}<style>{css}</style><main id="frame"><h1>PageSplice icons</h1>'
          f'<p>{len(ICONS)} icons on a 24 px grid, 2 px round strokes, in Chartaab\'s grammar. A page is a card with its corner clipped.</p>{"".join(groups)}</main>')
    m.add("icon-files", "icons/overview.png", "overview", "All icons", f"{len(ICONS)} icons, by group, with their names.", ["icon", "sheet"])
    m.save()
    print(len(ICONS), "icons")


if __name__ == "__main__":
    main()
