"""The master logo files, outlined (plain filled shapes, no strokes, no clip paths), so they open anywhere.
    python logo_files.py        SVGs + render jobs + manifest
"""
from __future__ import annotations

import re

from shapely import affinity
from shapely.ops import unary_union

from letters import DESC, H
from logo import cards_layout, symbol_layout, walls, word_shape
from outline import shape_d
from pen import n
from ps import CHARTAAB, ENDORSE, INK, MUTED, ORANGE, PAPER, STEEL, Manifest, Renders, svg, write
from shape import Word

GUIDE = "#7C93C9"


def path(geom, fill):
    return f'<path d="{shape_d(geom)}" fill="{fill}" fill-rule="evenodd"/>'


def vb_of(b, pad=0):
    x0, y0, x1, y1 = b
    return (x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad)


# ---------------------------------------------------------------- the two-card wordmark

def cards(mode="color"):
    """mode: color (orange + ink cards), dark (orange + steel, for dark grounds), mono (one ink), mono-white."""
    L = cards_layout()
    if mode in ("color", "dark"):
        right_fill = INK if mode == "color" else STEEL
        body = path(L["left"], ORANGE) + path(L["right"], right_fill) + path(L["page"], INK) + path(L["splice"], PAPER)
    else:
        c = INK if mode == "mono" else PAPER
        body = path(L["left"].difference(L["page"]), c) + path(L["right"].difference(L["splice"]), c)
    return body, vb_of(L["bounds"]), L


# ---------------------------------------------------------------- the symbol

def symbol(S=1024, mode="color", small=False, shade=True, rim=False):
    """rim: a faint paper edge on the ink card, for OS icons that may sit on a dark taskbar or dock."""
    s = symbol_layout(S, small)
    if mode == "mono":
        return path(unary_union([s["left"], s["right"]]), INK)
    if mode == "mono-white":
        return path(unary_union([s["left"], s["right"]]), PAPER)
    right = STEEL if mode == "dark" else INK
    body = path(s["left"], ORANGE) + path(s["right"], right)
    if rim:
        body += (f'<path d="{shape_d(s["right"].difference(s["right"].buffer(-S * .014)).difference(s["left"].buffer(S * .02)))}" '
                 f'fill="#FFFFFF" fill-opacity=".30" fill-rule="evenodd"/>')
    if shade:
        body += walls(s["holes_left"], .24) + walls(s["holes_right"], .5 if mode == "color" else .4)
    return body


# ---------------------------------------------------------------- plain word, horizontal lockup, endorsement

def wordmark(color=INK):
    g, wd = word_shape()
    b = g.bounds
    return path(g, color), (b[0], -H, b[2], DESC)


def horizontal(mode="color"):
    """The symbol beside the plain word: for places where the cards would be too loud or too wide."""
    g, wd = word_shape()
    S = 372
    gap = 96
    sy = -H + (H + DESC - S) / 2 - 6
    sym = symbol(S, "dark" if mode == "white" else "color")
    color = PAPER if mode == "white" else INK
    body = f'<g transform="translate({-S - gap} {n(sy)})">{sym}</g>' + path(g, color)
    b = g.bounds
    return body, (-S - gap, sy, b[2], sy + S)


def chartaab_symbol():
    s = (CHARTAAB / "logo" / "chartaab-symbol-plain.svg").read_text(encoding="utf-8")
    return re.sub(r"<title>.*?</title>", "", s.split(">", 1)[1].rsplit("</svg>", 1)[0])


def endorsement(color=INK, size=58):
    """'A Chartaab product' beside Chartaab's own symbol, outlined. Returns (body, width, height) from (0, 0) top-left."""
    w = Word("Alexandria[wght].ttf", ENDORSE, size, {"wght": 500}, keep_dots=True)
    sym = size * 1.08
    gap = size * .42
    cap = size * .72
    y_base = sym / 2 + cap / 2
    body = (f'<g transform="scale({n(sym / 512)})">{chartaab_symbol()}</g>'
            f'<path transform="translate({n(sym + gap)} {n(y_base)})" d="{w.d}" fill="{color}"/>')
    return body, sym + gap + w.width, sym


def endorsed(mode="color"):
    body, vb, L = cards("dark" if mode == "dark" else "color")
    x0, y0, w, h = vb
    eb, ew, eh = endorsement(PAPER if mode == "dark" else INK)
    gap = 58
    body += f'<g transform="translate({n(x0)} {n(y0 + h + gap)})">{eb}</g>'
    return body, (x0, y0, max(w, ew), h + gap + eh)


def clear_space():
    """Keep the ink card's clipped corner clear on every side."""
    body, (x, y, w, h), L = cards()
    from logo import CUT
    c = CUT
    guide = (f'<rect x="{n(x - c)}" y="{n(y - c)}" width="{n(w + 2 * c)}" height="{n(h + 2 * c)}" fill="none" stroke="{GUIDE}" stroke-width="3" stroke-dasharray="12 8"/>'
             f'<rect x="{n(x + w - c)}" y="{n(y - c)}" width="{n(c)}" height="{n(c)}" fill="{GUIDE}" fill-opacity=".22"/>'
             f'<rect x="{n(x - c)}" y="{n(y)}" width="{n(c)}" height="{n(c)}" fill="{GUIDE}" fill-opacity=".22"/>')
    return body + guide, (x - c - 20, y - c - 20, w + 2 * c + 40, h + 2 * c + 40)


def anatomy():
    """The lockup with its measures drawn on: the join, the step, the shared baseline offset."""
    body, (x, y, w, h), L = cards()
    j = L["join"]
    from logo import STEP
    top = L["bounds"][1]
    g = (f'<line x1="{n(j)}" x2="{n(j)}" y1="{n(y - 60)}" y2="{n(y + h + 60)}" stroke="{GUIDE}" stroke-width="3" stroke-dasharray="10 7"/>'
         f'<line x1="{n(x - 60)}" x2="{n(x + w + 60)}" y1="0" y2="0" stroke="{GUIDE}" stroke-width="2" stroke-dasharray="6 6"/>'
         f'<line x1="{n(j)}" x2="{n(x + w + 60)}" y1="{-STEP}" y2="{-STEP}" stroke="{GUIDE}" stroke-width="2" stroke-dasharray="6 6"/>'
         f'<path d="M{n(x + w + 40)} 0V{-STEP}" stroke="{GUIDE}" stroke-width="3"/>')
    return body + g, (x - 80, y - 80, w + 200, h + 160)


# ---------------------------------------------------------------- app icons

def squircle(cx, cy, size, k=5.0, m=96):
    """Apple's continuous-corner tile, as a superellipse."""
    import math
    a = size / 2
    pts = []
    for i in range(m * 4):
        t = 2 * math.pi * i / (m * 4)
        c, s = math.cos(t), math.sin(t)
        pts.append((cx + a * (abs(c) ** (2 / k)) * (1 if c >= 0 else -1), cy + a * (abs(s) ** (2 / k)) * (1 if s >= 0 else -1)))
    return "M" + "L".join(f"{n(x)} {n(y)}" for x, y in pts) + "Z"


def macos_icon(S=1024, small=False):
    """macOS: Apple's grid puts an 824 tile in a 1024 canvas. A paper tile, the two cards standing on it.
    small: for the 16 and 32 px slots, bigger cards with one hole each."""
    tile = squircle(S / 2, S / 2 - 4, S * 824 / 1024)
    cs = S * (.62 if small else .56)
    off = (S - cs) / 2
    sym = symbol(cs, small=small)
    defs = (f'<linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#ECEDF0"/></linearGradient>'
            f'<filter id="drop" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="{n(S * .012)}" stdDeviation="{n(S * .012)}" flood-color="#000" flood-opacity=".28"/></filter>'
            f'<filter id="lift" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="{n(S * .014)}" stdDeviation="{n(S * .018)}" flood-color="#16171B" flood-opacity=".22"/></filter>')
    body = (f'<path d="{tile}" fill="url(#tile)" filter="url(#drop)"/>'
            f'<path d="{tile}" fill="none" stroke="#000" stroke-opacity=".08" stroke-width="{n(S * .003)}"/>'
            f'<g filter="url(#lift)" transform="translate({n(off)} {n(off + S * .01)})">{sym}</g>')
    return body, defs


def main():
    m, r = Manifest("logo"), Renders("logo")

    def save(rel, body, vb, label, w=1200, defs=""):
        x, y, ww, hh = vb
        write(rel, svg(w, w * hh / ww, body, label, vb=f"{n(x)} {n(y)} {n(ww)} {n(hh)}", defs=defs))

    def out(coll, rel, slug, name, desc, tags, png_w=None, png_bg=None):
        m.add(coll, rel, slug, name, desc, tags)
        if png_w:
            pr = rel.replace(".svg", ".png")
            r.add(rel, pr, png_w, png_bg)
            m.add(coll + "-png", pr, slug + "-png", name + ", PNG", f"{png_w} px wide" + (", transparent." if png_bg is None else "."), tags)

    NIGHT = "#121316"
    for mode, name, desc, bg in [
        ("color", "Two cards", "The logo. Page on Chartaab's orange card, Splice on an ink card one step higher, joined where the words meet.", None),
        ("dark", "Two cards, on dark", "For dark grounds and photos: the ink card turns steel so it stays visible; the orange card does not change.", NIGHT),
        ("mono", "Two cards, one colour", "One colour, for stamps, embossing and engraving: both cards in ink with the letters cut out. The step still shows the join.", None),
        ("mono-white", "Two cards, one colour white", "One colour reversed, on dark or coloured grounds.", NIGHT)]:
        body, vb, _ = cards(mode)
        rel = f"logo/pagesplice-cards{'' if mode == 'color' else '-' + mode}.svg"
        save(rel, body, vb, "PageSplice")
        out("logo", rel, f"cards{'' if mode == 'color' else '-' + mode}", name, desc, ["logo", "cards", mode], 1600, bg)

    for mode, color, bg, desc in [("ink", INK, None, "The word alone, in ink: for running text in documents, the About box, a README heading."),
                                  ("white", PAPER, NIGHT, "The word alone, in white, on dark grounds.")]:
        body, b = wordmark(color)
        rel = f"logo/pagesplice-wordmark-{mode}.svg"
        save(rel, body, vb_of(b, 30), "PageSplice")
        out("logo", rel, f"wordmark-{mode}", f"Wordmark, {mode}", desc, ["logo", "wordmark"], 1600, bg)

    for mode, bg, desc in [("color", None, "The symbol beside the word, for narrow headers and toolbars where the two cards would be too wide."),
                           ("white", NIGHT, "The symbol (steel card) beside a white word, on dark grounds.")]:
        body, b = horizontal(mode)
        rel = f"logo/pagesplice-horizontal{'' if mode == 'color' else '-white'}.svg"
        save(rel, body, vb_of(b, 40), "PageSplice")
        out("logo", rel, f"horizontal{'' if mode == 'color' else '-white'}", "Symbol and word" + ("" if mode == "color" else ", white"), desc, ["logo", "horizontal"], 1600, bg)

    for mode, bg in (("color", None), ("dark", NIGHT)):
        body, vb = endorsed(mode)
        rel = f"logo/pagesplice-endorsed{'' if mode == 'color' else '-dark'}.svg"
        save(rel, body, vb_of((vb[0], vb[1], vb[0] + vb[2], vb[1] + vb[3]), 50), "PageSplice, a Chartaab product")
        out("logo", rel, f"endorsed{'' if mode == 'color' else '-dark'}", "With the Chartaab line" + ("" if mode == "color" else ", on dark"),
            "The two cards with 'A Chartaab product' and Chartaab's symbol underneath: for the About box, the download page, the installer and the README.", ["logo", "endorsed"], 1600, bg)

    body, vb = clear_space()
    save("logo/pagesplice-clear-space.svg", body, vb, "Clear space")
    out("logo", "logo/pagesplice-clear-space.svg", "clear-space", "Clear space", "Keep the size of the ink card's clipped corner clear on every side.", ["logo", "rules"], 1600, "#FFFFFF")
    body, vb = anatomy()
    save("logo/pagesplice-anatomy.svg", body, vb, "Anatomy")
    out("logo", "logo/pagesplice-anatomy.svg", "anatomy", "Anatomy", "The join falls in the air between Page and Splice; the ink card and its word sit one step higher.", ["logo", "rules"], 1600, "#FFFFFF")

    for slug, mode, small, shade, name, desc in [
        ("symbol", "color", False, True, "Symbol", "Two cards made into one, each with its own row of punched holes. For avatars, toolbars and anywhere the name is already known."),
        ("symbol-dark", "dark", False, True, "Symbol, on dark", "The ink card turns steel on dark grounds."),
        ("symbol-small", "color", True, True, "Symbol, small", "For 24 px and under: one hole on each card."),
        ("symbol-flat", "color", False, False, "Symbol, print", "Flat, with no shadow inside the holes: for print, where the holes are die-cut."),
        ("symbol-mono", "mono", False, False, "Symbol, one colour", "One colour: the step is all that shows the join.")]:
        rel = f"logo/pagesplice-{slug}.svg"
        write(rel, svg(512, 512, symbol(512, mode, small, shade), "PageSplice"))
        out("logo", rel, slug, name, desc, ["logo", "symbol"], 1024, None)

    # app icons: the sources; icons.py packs them into .icns, .ico and the Tauri set
    body, defs = macos_icon(1024)
    write("app-icon/src/macos-1024.svg", svg(1024, 1024, body, "PageSplice", defs=defs))
    body, defs = macos_icon(1024, small=True)
    write("app-icon/src/macos-small-1024.svg", svg(1024, 1024, body, "PageSplice", defs=defs))
    for px in (1024, 512, 256, 128, 64):
        r.add("app-icon/src/macos-1024.svg", f"app-icon/src/macos-{px}.png", px, None)
    for px in (32, 16):
        r.add("app-icon/src/macos-small-1024.svg", f"app-icon/src/macos-{px}.png", px, None)
    write("app-icon/src/symbol-1024.svg", svg(1024, 1024, symbol(1024, rim=True), "PageSplice"))
    write("app-icon/src/symbol-small-1024.svg", svg(1024, 1024, symbol(1024, small=True, rim=True), "PageSplice"))
    for px in (1024, 512, 310, 284, 256, 150, 142, 128, 107, 89, 71, 64, 50, 48, 44):
        r.add("app-icon/src/symbol-1024.svg", f"app-icon/src/symbol-{px}.png", px, None)
    for px in (40, 32, 30, 24, 20, 16):
        r.add("app-icon/src/symbol-small-1024.svg", f"app-icon/src/symbol-{px}.png", px, None)
    m.add("app-icon", "app-icon/src/macos-1024.svg", "macos-icon-svg", "macOS icon, source", "Apple's grid: an 824 px paper tile in a 1024 canvas, the two cards standing on it with a soft shadow.", ["icon", "macos"])
    m.add("app-icon", "app-icon/src/symbol-1024.svg", "symbol-icon-svg", "Windows and Linux icon, source", "The symbol itself, free-standing: Windows and Linux icons keep their own shape.", ["icon", "windows", "linux"])
    m.save()
    r.save()


if __name__ == "__main__":
    main()
