"""Variants for direction A, side by side: python test_a.py -> _a.html"""
import pathlib
import re

from marks import card_d, circle_d, wall, svg, INK, ORANGE, n

HERE = pathlib.Path(__file__).parent


def sized(s, w):
    return re.sub(r"<svg ", f'<svg width="{w}" ', s, count=1)


def holes_d(holes):
    return "".join(circle_d(x, y, r) for x, y, r in holes)


def a1(S=1024):
    """An ink card slid into the deck: it shows at the right edge and through the holes."""
    k = S / 1024
    fs = 880 * k
    back = f'<path d="{card_d(fs, 144 * k, 72 * k)}" fill="{INK}"/>'
    holes = [(x * k, y * k, 46 * k) for x, y in ((610, 560), (610, 700), (470, 700), (610, 840), (470, 840), (330, 840))]
    d = card_d(fs, 0, 0) + holes_d(holes)
    return svg(f"0 0 {S} {S}", back + f'<path d="{d}" fill="{ORANGE}" fill-rule="evenodd"/>' + "".join(wall(x, y, r, .3) for x, y, r in holes))


def a2(S=1024):
    """One card made of two: orange on the left, ink on the right, the row of holes running through both."""
    k = S / 1024
    cut = 560 * k
    clip_l = f'<clipPath id="a2l"><rect width="{n(cut)}" height="{S}"/></clipPath>'
    clip_r = f'<clipPath id="a2r"><rect x="{n(cut)}" width="{n(S - cut)}" height="{S}"/></clipPath>'
    holes = [(x * k, y * k, 48 * k) for x, y in ((250, 520), (390, 520), (530 + 70, 520), (740, 520), (250, 700), (740, 700))]
    holes = [(x * k, y * k, 48 * k) for x, y in ((240, 640), (380, 640), (520, 520), (660, 520), (800, 520))]
    d = card_d(S) + holes_d(holes)
    return svg(f"0 0 {S} {S}",
               f'<defs>{clip_l}{clip_r}</defs>'
               f'<g clip-path="url(#a2l)"><path d="{d}" fill="{ORANGE}" fill-rule="evenodd"/></g>'
               f'<g clip-path="url(#a2r)" transform="translate(0 {n(-24 * k)})"><path d="{d}" fill="{INK}" fill-rule="evenodd"/></g>'
               + "".join(wall(x, y, r, .3) for x, y, r in holes[:2]))


def a3(S=1024):
    """A deck seen from the corner: three cards, the middle one ink and pulled half out."""
    k = S / 1024
    cs = 760 * k
    b = f'<path d="{card_d(cs, 264 * k, 0)}" fill="{ORANGE}" fill-opacity=".55"/>'
    m = f'<path d="{card_d(cs, 132 * k, 132 * k)}" fill="{INK}"/>'
    holes = [(x * k, y * k, 40 * k) for x, y in ((250, 700), (370, 700), (370, 580), (490, 700), (490, 580), (490, 460))]
    holes = [(x * k, y * k, 40 * k) for x, y in ((150, 840), (270, 840), (390, 840), (510, 840))]
    f = f'<path d="{card_d(cs, 0, 264 * k) + holes_d(holes)}" fill="{ORANGE}" fill-rule="evenodd"/>'
    return svg(f"0 0 {S} {S}", b + m + f + "".join(wall(x, y, r, .3) for x, y, r in holes))


rows = []
for fn in (a1, a2, a3):
    ic = fn()
    small = "".join(f'<span style="display:inline-block;margin-right:14px">{sized(ic, px)}</span>' for px in (16, 24, 32, 64))
    rows.append(f'<div style="display:flex;gap:30px;align-items:center;background:#fff;padding:20px">{sized(ic, 240)}<div>{small}'
                f'<div style="background:#1b1c20;padding:10px;margin-top:10px">{small}</div></div></div>')
(HERE / "_a.html").write_text(f'<!doctype html><body style="margin:0;padding:20px;background:#ddd;display:grid;gap:14px">{"".join(rows)}</body>', encoding="utf-8")
print("ok")
