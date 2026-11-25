"""PageSplice's tokens (DTCG 2025.10). Chartaab's palette and measures, plus what a desktop PDF workspace needs:
a desktop type scale, the desk under the pages, selection and the paste slot, the steel card, chrome sizes.

    python tokens.py ->
      tokens/pagesplice.{foundations,light,dark}.tokens.json   for Specimen (modes)
      tokens/tokens.json, tokens/tokens.css                     drop-ins for the repo's design/ folder: the same
                                                               names the app and the PDF renderer read today
      tokens/contrast.txt                                       every promised pair, measured

Compatibility rule: the renderer (crates/pagesplice-markdown/src/render.rs) reads /palette/ink, /palette/orange/base,
/palette/orange/ink, /color/muted, /color/line, /color/raised, size.{body,caption,body-large,title-1..4} and
leading.{ui,tight}. Those keep Chartaab's values, so Markdown-to-PDF output does not move. The print restyle is a
separate proposal (print/).
"""
from __future__ import annotations

import hashlib
import json

from ps import (FAINT, HOLE, INK, LINE, MUTED, N_FAINT, N_GROUND, N_LINE, N_MUTED, N_RAISED, N_SUNKEN, N_SURFACE, N_TEXT, ORANGE,
                ORANGE_INK, ORANGE_LIGHT, ORANGE_SOFT, PAPER, RAISED, STEEL, SUNKEN, Manifest, write)

GREEN, GREEN_SOFT, GREEN_INK = "#1E9E5A", "#E1F5EA", "#13703F"
AMBER, AMBER_SOFT, AMBER_INK = "#F2A100", "#FFF3D6", "#855700"
RED, RED_SOFT, RED_INK = "#D92D3A", "#FCE5E7", "#A91E2A"
BLUE, BLUE_SOFT, BLUE_INK = "#2F6FDB", "#E4EDFC", "#1F55B5"
SERIES = ["#16171B", "#FF5B23", "#1A9C8C", "#3D6FD8", "#8A63D2", "#B08A1E"]
HIGHLIGHT = [("yellow", "#FFD840"), ("green", "#5BD28B"), ("blue", "#5AAEFF"), ("pink", "#FF84B3"), ("purple", "#B48EFF")]


def colour(hexv, desc=None):
    """DTCG colour: six-digit hex, and alpha in its own field when there is one (#RRGGBBAA in, never out)."""
    h = hexv.lstrip("#").lower()
    v = {"colorSpace": "srgb", "components": [round(int(h[i:i + 2], 16) / 255, 4) for i in (0, 2, 4)], "hex": "#" + h[:6]}
    if len(h) == 8:
        v["alpha"] = round(int(h[6:], 16) / 255, 4)
    t = {"$type": "color", "$value": v}
    if desc:
        t["$description"] = desc
    return t


def px(v, desc=None):
    t = {"$type": "dimension", "$value": {"value": v, "unit": "px"}}
    if desc:
        t["$description"] = desc
    return t


def ms(v, desc=None):
    t = {"$type": "duration", "$value": {"value": v, "unit": "ms"}}
    if desc:
        t["$description"] = desc
    return t


def num(v, desc=None):
    t = {"$type": "number", "$value": v}
    if desc:
        t["$description"] = desc
    return t


def bez(p, desc=None):
    t = {"$type": "cubicBezier", "$value": p}
    if desc:
        t["$description"] = desc
    return t


def shadow(alpha, y, blur, desc=None):
    t = {"$type": "shadow", "$value": {"color": {"colorSpace": "srgb", "components": [0, 0, 0], "alpha": alpha, "hex": "#000000"},
                                       "offsetX": {"value": 0, "unit": "px"}, "offsetY": {"value": y, "unit": "px"},
                                       "blur": {"value": blur, "unit": "px"}, "spread": {"value": 0, "unit": "px"}}}
    if desc:
        t["$description"] = desc
    return t


# ---------------------------------------------------------------- desktop measures (px)
TEXT = dict(caption=11, small=12, ui=13, body=14, title=17, heading=22, display=32, mono=12.5)
CHROME = dict(titlebar=40, tabs=36, toolbar=44, status=26, thumbnails=200, panel=360, thumb=112, target=28, control=32)

foundations = {
    "$description": "PageSplice, a Chartaab product: two Chartaab cards made into one. Page is the orange card, Splice the ink card, one step higher.",
    "palette": {
        "orange": {"$description": "The Page card: Chartaab's orange.",
                   "base": colour(ORANGE, "The Page card, the primary button, selection and the paste slot. Ink on it, never white text."),
                   "soft": colour(ORANGE_SOFT, "Quiet fills: a selected thumbnail's ground, a tag."),
                   "print": colour("#FF8A5E", "Marks printed on orange."),
                   "ink": colour(ORANGE_INK, "Orange that can be text on white: links, focus. 5:1."),
                   "light": colour(ORANGE_LIGHT, "Orange as text and focus on dark grounds.")},
        "ink": colour(INK, "The Splice card, and text."),
        "steel": colour(STEEL, "The Splice card on dark grounds, where ink would vanish."),
        "paper": colour(PAPER, "Surfaces."),
        "raised": colour(RAISED, "Quiet surfaces: inputs, toolbars, hover."),
        "line": colour(LINE, "Dividers and borders. Never carries meaning alone."),
        "muted": colour(MUTED, "Secondary text."),
        "faint": colour(FAINT, "Disabled marks. Not for text."),
        "hole": colour(HOLE, "A punched hole, on screen."),
        "green": {"$description": "Saved, verified.", "base": colour(GREEN), "soft": colour(GREEN_SOFT), "ink": colour(GREEN_INK, "Text-safe.")},
        "amber": {"$description": "Check this: a scanned page, a signature that saving will break.", "base": colour(AMBER), "soft": colour(AMBER_SOFT), "ink": colour(AMBER_INK, "Text-safe.")},
        "red": {"$description": "Failed. Kept clear of the brand's orange.", "base": colour(RED), "soft": colour(RED_SOFT), "ink": colour(RED_INK, "Text-safe.")},
        "blue": {"$description": "Information, and search matches on the page.", "base": colour(BLUE), "soft": colour(BLUE_SOFT), "ink": colour(BLUE_INK, "Text-safe.")},
        "series": {f"{i + 1}": colour(c) for i, c in enumerate(SERIES)},
        "highlight": {"$description": "The five printable highlight colours. They are written into the PDF, so they never change with the theme.",
                      **{k: colour(v) for k, v in HIGHLIGHT}},
        "night": {"$description": "The dark theme's neutrals.", "ground": colour(N_GROUND), "raised": colour(N_SURFACE), "line": colour(N_LINE),
                  "text": colour(N_TEXT), "muted": colour(N_MUTED)},
    },
    "font": {
        "display": {"$type": "fontFamily", "$value": ["Alexandria", "IBM Plex Sans", "system-ui", "sans-serif"], "$description": "Titles: the home screen, dialog titles, empty states. As in Chartaab."},
        "ui": {"$type": "fontFamily", "$value": ["IBM Plex Sans", "system-ui", "sans-serif"], "$description": "The interface. Plex came out of IBM, the company that made the punched card."},
        "mono": {"$type": "fontFamily", "$value": ["IBM Plex Mono", "ui-monospace", "monospace"], "$description": "Paths, commands, page ranges, error codes, model IDs."},
        "text": {"$type": "fontFamily", "$value": ["IBM Plex Sans", "system-ui", "sans-serif"], "$description": "Kept for the app's existing --font-text: the interface face."},
        "weight": {"regular": {"$type": "fontWeight", "$value": 400}, "medium": {"$type": "fontWeight", "$value": 500},
                   "semibold": {"$type": "fontWeight", "$value": 600}, "bold": {"$type": "fontWeight", "$value": 700}},
    },
    "size": {"$description": "The document scale: Markdown-to-PDF reads it (px x 0.75 = pt). Chartaab's values, unchanged.",
             "caption": px(12), "small": px(13), "body": px(15), "body-large": px(17), "title-4": px(19), "title-3": px(23), "title-2": px(29),
             "title-1": px(37), "display": px(54), "hero": px(76)},
    "text": {"$description": "The desktop scale, for the app's interface. 11 px is the floor: nothing smaller.",
             **{k: px(v) for k, v in TEXT.items()}},
    "leading": {"tight": num(1.2, "Titles."), "ui": num(1.6, "Paragraphs in the interface; the renderer's body leading."),
                "control": num(1.3, "Single-line controls."), "long": num(1.5, "Chat answers and help text.")},
    "space": {f"{k}": px(v) for k, v in {1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64, 24: 96}.items()},
    "radius": {"$description": "Small and quiet. The card's clipped corner is the brand's shape, not round corners.",
               "small": px(6), "medium": px(8), "large": px(12), "pill": px(999)},
    "cut": {"$description": "Chartaab's clipped corner, top right: on the brand's own surfaces (the selected page's frame, the paste slot's count, the home screen's card), never on every input.",
            "small": px(6), "medium": px(10), "large": px(16)},
    "step": {"$description": "The Splice card sits one step higher than the Page card. In the interface: how far a selected thumbnail rises, and the offset of the paste slot's count.",
             "small": px(2), "medium": px(4), "large": px(8)},
    "hole": {"$description": "Punched holes: progress, the paste slot's ends, the busy indicator.", "small": px(6), "medium": px(8), "large": px(12), "gap": px(5)},
    "layout": {"page": px(1240), "measure": px(700), "sidebar": px(264), "top-bar": px(60), "row": px(48), "target": px(44)},
    "chrome": {"$description": "Desktop chrome. The window's minimum is 880 x 620.",
               **{k: px(v) for k, v in CHROME.items()}},
    "shadow": {"$description": "Only for things that float, and for PDF pages on the desk.",
               "card": shadow(.10, 10, 24), "menu": shadow(.14, 8, 24), "dialog": shadow(.22, 20, 48),
               "page": shadow(.16, 2, 8, "A PDF page lying on the desk.")},
    "breakpoint": {"compact": px(720), "wide": px(1024), "page": px(1240)},
    "layer": {"bar": num(20), "menu": num(40), "scrim": num(49), "dialog": num(50), "toast": num(60)},
    "icon": {"small": px(16), "medium": px(20), "large": px(24), "feature": px(40)},
    "motion": {
        "fast": ms(120, "Hover, press."), "base": ms(180, "Menus, panels, theme."), "punch": ms(260, "A hole opening."),
        "stagger": ms(200, "Between holes."), "slide": ms(320, "A card sliding into place: pages landing at the paste slot."),
        "join": ms(420, "The two cards meeting: pages pasted, a file saved."),
        "ease": bez([0.2, 0.8, 0.2, 1], "Everything that answers a click."),
        "ease-punch": bez([0.3, 1.6, 0.5, 1], "A punch: quick, with a small overshoot."),
    },
}

SEM = {
    "light": dict(bg=PAPER, surface=PAPER, raised=RAISED, sunken=SUNKEN, line=LINE, text=INK, muted=MUTED, faint=FAINT,
                  accent=ORANGE, on_accent=INK, accent_soft=ORANGE_SOFT, link=ORANGE_INK, focus=ORANGE_INK, hole=HOLE, chad=ORANGE,
                  card_ink=INK, on_card_ink=PAPER, desk="#E6E7EA", page_edge="#00000024", chrome=RAISED,
                  selection=ORANGE, selection_soft=ORANGE_SOFT, insertion=ORANGE, find="#2F6FDB", find_fill="#2F6FDB33", text_select="#5AAEFF59",
                  ok_bg=GREEN_SOFT, ok_mark=GREEN, ok_text=GREEN_INK, wait_bg=AMBER_SOFT, wait_mark=AMBER, wait_text=AMBER_INK,
                  bad_bg=RED_SOFT, bad_mark=RED, bad_text=RED_INK, info_bg=BLUE_SOFT, info_mark=BLUE, info_text=BLUE_INK),
    "dark": dict(bg=N_GROUND, surface=N_SURFACE, raised=N_RAISED, sunken=N_SUNKEN, line=N_LINE, text=N_TEXT, muted=N_MUTED, faint=N_FAINT,
                 accent=ORANGE, on_accent=INK, accent_soft="#3A2117", link=ORANGE_LIGHT, focus=ORANGE_LIGHT, hole="#08090A", chad=ORANGE,
                 card_ink=STEEL, on_card_ink=PAPER, desk="#0B0C0E", page_edge="#FFFFFF1F", chrome=N_SURFACE,
                 selection=ORANGE, selection_soft="#3A2117", insertion=ORANGE, find="#5B8FEA", find_fill="#5B8FEA40", text_select="#5AAEFF59",
                 ok_bg="#15301F", ok_mark="#3DBE76", ok_text="#86E0AA", wait_bg="#33280F", wait_mark=AMBER, wait_text="#FFCF66",
                 bad_bg="#3A171B", bad_mark="#F0545F", bad_text="#FF9AA1", info_bg="#16243D", info_mark="#5B8FEA", info_text="#9DBDF7"),
}
DESC = dict(bg="The window.", surface="Panels, dialogs.", sunken="Wells: code, the thumbnail column.", faint="Not for text.",
            accent="The orange card, the same in both modes. Ink on it.", focus="2 px ring, 2 px offset.", hole="A punched hole, on screen.",
            card_ink="The Splice card: ink in light mode, steel in dark.", desk="Under the PDF pages. Never the page itself.",
            page_edge="The hairline round a PDF page.", chrome="Title bar, tabs, toolbar.",
            selection="Selected pages: an orange frame with the clipped corner. The thumbnail column is bg in light mode so the frame reaches 3:1.", insertion="The paste slot between thumbnails.",
            find="Search matches on the page: outline.", find_fill="Search matches: fill.", text_select="Selected PDF text.")


def mode(name):
    c = SEM[name]
    st = lambda k: {"bg": colour(c[f"{k}_bg"]), "mark": colour(c[f"{k}_mark"]), "text": colour(c[f"{k}_text"])}
    col = {}
    for k, v in c.items():
        if k.split("_")[0] in ("ok", "wait", "bad", "info"):
            continue
        col[k.replace("_", "-")] = colour(v, DESC.get(k))
    col["status"] = {"ok": st("ok"), "wait": st("wait"), "bad": st("bad"), "info": st("info")}
    return {"$description": f"PageSplice, {name} mode.", "color": col}


def css_name(group, key):
    return f"--{group}-{key}"


def flatten(prefix, node, out):
    for k, v in node.items():
        if k.startswith("$"):
            continue
        if isinstance(v, dict) and "$value" in v:
            out.append((f"{prefix}-{k}", v))
        elif isinstance(v, dict):
            flatten(f"{prefix}-{k}", v, out)


def css_value(t):
    v, typ = t["$value"], t.get("$type")
    if typ == "color":
        return v["hex"] + (f"{round(v['alpha'] * 255):02x}" if "alpha" in v else "")
    if typ in ("dimension", "duration"):
        return f'{v["value"]:g}{v["unit"]}'
    if typ == "fontFamily":
        return ", ".join(f'"{f}"' if " " in f or f[0].isupper() else f for f in v)
    if typ == "cubicBezier":
        return f"cubic-bezier({', '.join(f'{x:g}' for x in v)})"
    if typ == "shadow":
        c = v["color"]
        a = c.get("alpha", 1)
        return f'{v["offsetX"]["value"]}px {v["offsetY"]["value"]}px {v["blur"]["value"]}px {v["spread"]["value"]}px rgba(0, 0, 0, {a:g})'
    return f"{v:g}" if isinstance(v, (int, float)) else str(v)


def color_block(name, indent="  "):
    out = []
    flatten("--color", mode(name)["color"], out)
    return "\n".join(f"{indent}{k}: {css_value(v)};" for k, v in out)


def build_css():
    out = []
    for group in ("palette", "font", "size", "text", "leading", "space", "radius", "cut", "step", "hole", "layout", "chrome", "shadow", "breakpoint", "layer", "icon", "motion"):
        flatten(f"--{group}", foundations[group], out)
    root = "\n".join(f"  {k}: {css_value(v)};" for k, v in out)
    return f"""/*
 * PageSplice design tokens, version 1: a Chartaab product.
 * Generated by brand/build/tokens.py; edit there.
 * Modes: light (the default), dark. Switch with data-theme="dark" on any element; the dark mode also follows the system setting.
 * Use: @import "tokens.css"; then var(--name).
 */
:root {{
{root}
{color_block("light")}
}}

[data-theme="light"] {{
{color_block("light")}
}}

[data-theme="dark"] {{
{color_block("dark")}
}}

@media (prefers-color-scheme: dark) {{
  :root:not([data-theme]) {{
{color_block("dark", "    ")}
  }}
}}
"""


def lum(h):
    h = h.lstrip("#")[:6]
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    v = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]


def ratio(a, b):
    x, y = sorted((lum(a), lum(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)


def contrast():
    lines, failed = [], 0
    for name, c in SEM.items():
        pairs = [("text", "bg", 4.5), ("muted", "bg", 4.5), ("text", "raised", 4.5), ("muted", "raised", 4.5), ("muted", "surface", 4.5),
                 ("muted", "sunken", 4.5), ("text", "chrome", 4.5), ("muted", "chrome", 4.5), ("link", "bg", 4.5), ("link", "surface", 4.5),
                 ("focus", "bg", 3), ("focus", "sunken", 3), ("on_accent", "accent", 4.5), ("text", "accent_soft", 4.5),
                 ("on_card_ink", "card_ink", 4.5), ("selection", "bg", 3), ("insertion", "bg", 3), ("selection", "surface", 3), ("text", "desk", 4.5) if name == "dark" else ("muted", "desk", 4.5),
                 ("ok_text", "ok_bg", 4.5), ("wait_text", "wait_bg", 4.5), ("bad_text", "bad_bg", 4.5), ("info_text", "info_bg", 4.5),
                 ("ok_text", "bg", 4.5), ("bad_text", "bg", 4.5), ("ok_mark", "bg", 3), ("bad_mark", "bg", 3), ("accent", "bg", 3)]
        for fg, bg, need in pairs:
            r = ratio(c[fg], c[bg])
            ok = r >= need
            failed += not ok
            lines.append(f"{name:5} {fg:12} on {bg:14} {r:5.2f}:1  needs {need}  {'pass' if ok else 'FAIL'}")
    lines.append(f"both  white        on orange        {ratio(PAPER, ORANGE):5.2f}:1  so text on the Page card is always ink")
    return lines, failed


def main():
    docs = {"foundations": foundations, "light": mode("light"), "dark": mode("dark")}
    for k, doc in docs.items():
        write(f"tokens/pagesplice.{k}.tokens.json", json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
    repo_doc = {"$description": "PageSplice design tokens, version 1, light mode. A Chartaab product."}
    repo_doc.update({k: v for k, v in foundations.items() if not k.startswith("$")})
    repo_doc["color"] = mode("light")["color"]
    jtxt = json.dumps(repo_doc, indent=2, ensure_ascii=False) + "\n"
    css = build_css()
    write("tokens/tokens.json", jtxt)
    write("tokens/tokens.css", css)
    manifest = {"brand": "pagesplice", "parent": "chartaab", "files": {n: {"sha256": hashlib.sha256(b.encode()).hexdigest()} for n, b in (("tokens.css", css), ("tokens.json", jtxt))}}
    write("tokens/token-manifest.json", json.dumps(manifest, indent=2) + "\n")
    lines, failed = contrast()
    write("tokens/contrast.txt", "\n".join(lines) + "\n")
    print("\n".join(l for l in lines if "FAIL" in l) or "contrast: all pass")
    if failed:
        raise SystemExit(f"{failed} colour pairs fail")
    m = Manifest("tokens")
    for k in docs:
        m.add("data", f"tokens/pagesplice.{k}.tokens.json", f"tokens-{k}", f"pagesplice.{k}.tokens.json", "DTCG 2025.10. Also published as Specimen tokens.", ["tokens"])
    m.add("data", "tokens/tokens.css", "tokens-css", "tokens.css", "CSS variables, light and dark: a drop-in for the repo's design/tokens.css, with the names the app uses today.", ["tokens", "css"])
    m.add("data", "tokens/tokens.json", "tokens-json", "tokens.json", "A drop-in for the repo's design/tokens.json. The values the PDF renderer reads are unchanged.", ["tokens"])
    m.add("data", "tokens/contrast.txt", "contrast", "contrast.txt", "Every promised colour pair, measured, both modes.", ["accessibility"])
    m.save()


if __name__ == "__main__":
    main()
