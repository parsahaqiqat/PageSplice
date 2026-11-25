"""The four directions' marks: app icon (on Chartaab's card), wordmark lockup, and the joint treatment.

Every icon sits on the parent's silhouette: a card with round corners and the top-right corner clipped
(corner .06, clip .22 of the side, as in Chartaab's symbol). The word is drawn with Chartaab's pen.
"""
from __future__ import annotations

import math

from letters import W, H, DESC, word
from pen import n, to_path, pencil, sample

INK = "#16171B"
ORANGE = "#FF5B23"
PAPER = "#FFFFFF"
HOLE_INK = "#2E3036"

# direction colours (the one new colour each brings; ink and paper are shared)
TEAL = "#14B8A6"       # B: splicing tape
TEAL_DEEP = "#0A7D72"
MAGENTA = "#D61F69"    # C: binding thread
MAGENTA_DEEP = "#A3134E"
BLUE = "#2D5BE3"       # D: editor's blue pencil
BLUE_DEEP = "#1E45B8"


def card_d(S=1024, x=0, y=0, r=None, c=None):
    r = S * .06 if r is None else r
    c = S * .22 if c is None else c
    return (f"M{n(x + r)} {n(y)}H{n(x + S - c)}L{n(x + S)} {n(y + c)}V{n(y + S - r)}Q{n(x + S)} {n(y + S)} {n(x + S - r)} {n(y + S)}"
            f"H{n(x + r)}Q{n(x)} {n(y + S)} {n(x)} {n(y + S - r)}V{n(y + r)}Q{n(x)} {n(y)} {n(x + r)} {n(y)}Z")


def circle_d(cx, cy, r):
    return f"M{n(cx - r)} {n(cy)}A{n(r)} {n(r)} 0 1 0 {n(cx + r)} {n(cy)}A{n(r)} {n(r)} 0 1 0 {n(cx - r)} {n(cy)}Z"


def wall(cx, cy, r, op=.22):
    """The inside wall of a punched hole: the top half, closed by a flatter arc."""
    return (f'<path d="M{n(cx - r)} {n(cy)}A{n(r)} {n(r)} 0 0 1 {n(cx + r)} {n(cy)}A{n(r)} {n(r * .74)} 0 0 0 {n(cx - r)} {n(cy)}Z" '
            f'fill="#000" fill-opacity="{op}"/>')


_N = [0]


def uid(p):
    _N[0] += 1
    return f"{p}{_N[0]}"


def svg(vb, body, w=None, label="PageSplice"):
    ww = f' width="{w}"' if w else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"{ww} role="img" aria-label="{label}">{body}</svg>'


# ---------------------------------------------------------------- A: Riffle

def riffle_holes(S=1024, k=7, top=.27, bottom=.80, spread0=.15, spread1=.024, r=.05):
    out = []
    for t in range(k):
        u = t / (k - 1)
        y = S * (top + (bottom - top) * u)
        side = -1 if t % 2 == 0 else 1
        off = S * (spread0 + (spread1 - spread0) * (u ** .8))
        out.append((S * .5 + side * off, y, S * r))
    return out


A_CUT = .54     # where the two cards meet, as a share of the width
A_STEP = .045   # how far the ink card sits higher


def icon_a(S=1024, dark_half=INK):
    """One card made of two: the orange card on the left, an ink card on the right, a step where they meet.
    Each half keeps its own row of punched holes, so the rows step too."""
    u = uid("a")
    k = S / 1024
    cs = S * (1 - A_STEP)
    cut = S * A_CUT
    step = S * A_STEP
    row = cs * .74
    hl = [(x * k, row + step, 42 * k) for x in (130, 250, 370)]
    hr = [(x * k, row, 42 * k) for x in (650, 770, 890)]
    dl = card_d(cs, 0, step) + "".join(circle_d(*h) for h in hl)
    dr = card_d(cs, S - cs, 0) + "".join(circle_d(*h) for h in hr)
    body = (f'<defs><clipPath id="{u}l"><rect width="{n(cut)}" height="{S}"/></clipPath>'
            f'<clipPath id="{u}r"><rect x="{n(cut)}" width="{n(S - cut)}" height="{S}"/></clipPath></defs>'
            f'<g clip-path="url(#{u}l)"><path d="{dl}" fill="{ORANGE}" fill-rule="evenodd"/>{"".join(wall(*h, .24) for h in hl)}</g>'
            f'<g clip-path="url(#{u}r)"><path d="{dr}" fill="{dark_half}" fill-rule="evenodd"/>{"".join(wall(*h, .5) for h in hr)}</g>')
    return svg(f"0 0 {S} {S}", body)


# ---------------------------------------------------------------- B: Splice

def icon_b(S=1024):
    u = uid("b")
    k = S / 1024
    cut0 = (0, 430 * k)            # the cut runs at 45 degrees, parallel to the clipped corner
    cut1 = (594 * k, 1024 * k)
    # upper-right piece and lower-left piece of the page, nudged apart along the normal
    upper = f"M0 0H{n(S)}V{n(S)}H{n(cut1[0])}L{n(cut0[0])} {n(cut0[1])}Z"
    lower = f"M{n(cut0[0])} {n(cut0[1])}L{n(cut1[0])} {n(cut1[1])}H0Z"
    nx, ny = -9 * k, 9 * k
    lines_u = "".join(f'<rect x="{n(x * k)}" y="{n(y * k)}" width="{n(w * k)}" height="{n(30 * k)}" rx="{n(15 * k)}" fill="{INK}"/>'
                      for x, y, w in ((150, 200, 420), (150, 290, 600), (150, 380, 540), (150, 470, 640), (150, 560, 300)))
    lines_l = "".join(f'<rect x="{n(x * k)}" y="{n(y * k)}" width="{n(w * k)}" height="{n(30 * k)}" rx="{n(15 * k)}" fill="{INK}" fill-opacity=".38"/>'
                      for x, y, w in ((150, 660, 560), (150, 740, 700), (150, 820, 460)))
    # the tape: a band along the cut, a little past the page at both ends
    L = math.dist(cut0, cut1) + 150 * k
    mx, my = (cut0[0] + cut1[0]) / 2 + nx / 2, (cut0[1] + cut1[1]) / 2 + ny / 2
    tw = 170 * k
    perfs = []
    for i in range(7):
        t = -L / 2 + 70 * k + i * (L - 140 * k) / 6
        for side in (-1, 1):
            perfs.append(f'<rect x="{n(t - 17 * k)}" y="{n(side * (tw / 2 - 30 * k) - 13 * k)}" width="{n(34 * k)}" height="{n(26 * k)}" rx="{n(7 * k)}" fill="#fff" fill-opacity=".85"/>')
    tape = (f'<g transform="translate({n(mx)} {n(my)}) rotate(45)">'
            f'<rect x="{n(-L / 2)}" y="{n(-tw / 2)}" width="{n(L)}" height="{n(tw)}" fill="{TEAL}" fill-opacity=".78"/>'
            f'<rect x="{n(-L / 2)}" y="{n(-tw / 2)}" width="{n(L)}" height="{n(8 * k)}" fill="#fff" fill-opacity=".35"/>'
            f'{"".join(perfs)}</g>')
    body = (f'<defs><clipPath id="{u}c"><path d="{card_d(S)}"/></clipPath>'
            f'<clipPath id="{u}u"><path d="{upper}"/></clipPath><clipPath id="{u}l"><path d="{lower}"/></clipPath></defs>'
            f'<g clip-path="url(#{u}c)">'
            f'<g clip-path="url(#{u}u)"><rect width="{S}" height="{S}" fill="{PAPER}"/>{lines_u}</g>'
            f'<g transform="translate({n(nx)} {n(ny)})"><g clip-path="url(#{u}l)"><rect width="{S}" height="{S}" fill="#F3F4F6"/>{lines_l}</g></g>'
            f'</g>'
            f'<path d="{card_d(S)}" fill="none" stroke="{INK}" stroke-opacity=".14" stroke-width="{n(6 * k)}"/>'
            f'{tape}')
    return svg(f"0 0 {S} {S}", body)


# ---------------------------------------------------------------- C: Stitch

def stitch_holes(S=1024):
    k = S / 1024
    return [(190 * k, y * k) for y in (250, 430, 610, 790)]


def icon_c(S=1024):
    u = uid("c")
    k = S / 1024
    holes = stitch_holes(S)
    lines = "".join(f'<rect x="{n(x * k)}" y="{n(y * k)}" width="{n(w * k)}" height="{n(30 * k)}" rx="{n(15 * k)}" fill="{INK}"/>'
                    for x, y, w in ((330, 300, 470), (330, 390, 540), (330, 480, 420), (330, 600, 520), (330, 690, 380)))
    tw = 30 * k
    xs = holes[0][0]
    thread = [f'M{n(xs)} {n(holes[0][1])}V{n(holes[-1][1])}',
              f'M{n(xs)} {n(holes[0][1])}V{n(-20 * k)}',
              f'M{n(xs)} {n(holes[-1][1])}V{n(S + 20 * k)}']
    thread += [f'M{n(-20 * k)} {n(y)}H{n(x)}' for x, y in holes]
    hole_svg = "".join(f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(40 * k)}" fill="{HOLE_INK}"/>' for x, y in holes)
    body = (f'<defs><clipPath id="{u}c"><path d="{card_d(S)}"/></clipPath></defs>'
            f'<path d="{card_d(S * .96, S * .04, S * .04)}" fill="#E9EAEE"/>'
            f'<path d="{card_d(S * .98, S * .02, S * .02)}" fill="#F4F5F7"/>'
            f'<g transform="scale(.96)"><path d="{card_d(S)}" fill="{PAPER}"/>'
            f'<path d="{card_d(S)}" fill="none" stroke="{INK}" stroke-opacity=".14" stroke-width="{n(6 * k)}"/>'
            f'{lines}{hole_svg}'
            f'<g clip-path="url(#{u}c)"><path d="{"".join(thread)}" stroke="{MAGENTA}" stroke-width="{n(tw)}" stroke-linecap="round" fill="none"/></g>'
            + "".join(f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(22 * k)}" fill="{MAGENTA_DEEP}"/>' for x, y in holes)
            + '</g>')
    return svg(f"0 0 {S} {S}", body)


# ---------------------------------------------------------------- D: Proof

def caret_points(cx, base, w, h):
    """A proofreader's insertion caret: up one side to the point, down the other."""
    return [(cx - w / 2, base), (cx, base - h), (cx + w / 2, base)]


def poly(points, step=3):
    seg = [("M", *points[0])] + [("L", *p) for p in points[1:]]
    return sample(seg, step)


def bez(p0, p1, p2, p3, m=40):
    out = []
    for i in range(m + 1):
        t = i / m
        u = 1 - t
        out.append((u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
                    u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]))
    return out


def caret_hand(cx, base, w, h):
    """One quick stroke: up the left leg, a little past the point, then down the right leg with a flick."""
    a = (cx - w * .5, base)
    top = (cx + w * .03, base - h * 1.03)
    b = (cx + w * .52, base - h * .04)
    up = bez(a, (a[0] + w * .1, a[1] - h * .35), (top[0] - w * .14, top[1] + h * .25), top)
    down = bez(top, (top[0] + w * .1, top[1] + h * .2), (b[0] - w * .12, b[1] - h * .3), b)
    return up + down[1:]


def graphite(fid, scale=2.2):
    return (f'<filter id="{fid}" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/>'
            f'<feDisplacementMap in="SourceGraphic" scale="{scale}"/></filter>')


def pencil_mark(points, width, color, seed, fid):
    main = pencil(points, width, seed=seed, wobble=1.0)
    ghost = pencil([(x + width * .22, y + width * .12) for x, y in points], width * .45, seed=seed + 5, wobble=1.4)
    return (f'<g filter="url(#{fid})"><path d="{main}" fill="{color}"/>'
            f'<path d="{ghost}" fill="{color}" fill-opacity=".38"/></g>')


def icon_d(S=1024):
    u = uid("d")
    k = S / 1024
    rows = ((150, 210, 620), (150, 300, 700), (150, 390, 240), (530, 390, 300), (150, 760, 640), (150, 850, 480))
    lines = "".join(f'<rect x="{n(x * k)}" y="{n(y * k)}" width="{n(w * k)}" height="{n(30 * k)}" rx="{n(15 * k)}" fill="{INK}"/>'
                    for x, y, w in rows)
    pts = caret_hand(460 * k, 690 * k, 330 * k, 250 * k)
    body = (f'<defs>{graphite(u, 3 * k)}</defs><path d="{card_d(S)}" fill="{PAPER}"/>'
            f'<path d="{card_d(S)}" fill="none" stroke="{INK}" stroke-opacity=".14" stroke-width="{n(6 * k)}"/>'
            f'{lines}{pencil_mark(pts, 50 * k, BLUE, 4, u)}')
    return svg(f"0 0 {S} {S}", body)


ICONS = {"a": icon_a, "b": icon_b, "c": icon_c, "d": icon_d}


# ---------------------------------------------------------------- wordmarks

def word_paths(color=INK, split_gap=0, shift_right=(0, 0)):
    wd = word(split_gap=split_gap)
    parts = []
    after = False
    for ch, strokes, dots, lo, ro in wd["letters"]:
        if ch == "S":
            after = True
        t = f' transform="translate({n(shift_right[0])} {n(shift_right[1])})"' if after and shift_right != (0, 0) else ""
        g = "".join(f'<path d="{to_path(s)}"/>' for s in strokes)
        dd = "".join(f'<circle cx="{n(cx)}" cy="{n(cy)}" r="{W / 2 + 4}" stroke="none" fill="{color}"/>' for cx, cy in dots)
        parts.append(f'<g{t}>{g}{dd}</g>')
    body = f'<g fill="none" stroke="{color}" stroke-width="{W}" stroke-linecap="round" stroke-linejoin="round">{"".join(parts)}</g>'
    return body, wd


def lockup_a(dark_half=INK):
    """Two cards, one card: Page on the orange card, Splice on the ink card, the ink card a step higher."""
    wd = word(split_gap=70)
    jl, jr = wd["joint"]
    cut = (jl + jr) / 2
    step = 34
    pad_x, pad_y = 100, 92
    x0, y0 = -pad_x, -H - pad_y
    x1 = wd["width"] + pad_x
    ch = H + DESC + 2 * pad_y
    c, r = 96, 26
    left = f"M{n(x0 + r)} {n(y0)}H{n(cut)}V{n(y0 + ch)}H{n(x0 + r)}Q{n(x0)} {n(y0 + ch)} {n(x0)} {n(y0 + ch - r)}V{n(y0 + r)}Q{n(x0)} {n(y0)} {n(x0 + r)} {n(y0)}Z"
    ty = y0 - step
    right = f"M{n(cut)} {n(ty)}H{n(x1 - c)}L{n(x1)} {n(ty + c)}V{n(ty + ch - r)}Q{n(x1)} {n(ty + ch)} {n(x1 - r)} {n(ty + ch)}H{n(cut)}Z"
    pl, pr = [], []
    for ch_, strokes, dots, lo, ro in wd["letters"]:
        on_right = lo > cut
        col = PAPER if on_right else INK
        dy = -step if on_right else 0
        g = "".join(f'<path d="{to_path(s)}"/>' for s in strokes)
        dd = "".join(f'<circle cx="{n(cx)}" cy="{n(cy)}" r="{W / 2 + 4}" stroke="none" fill="{col}"/>' for cx, cy in dots)
        (pr if on_right else pl).append(f'<g transform="translate(0 {dy})" stroke="{col}">{g}{dd}</g>')
    style = f'fill="none" stroke-width="{W}" stroke-linecap="round" stroke-linejoin="round"'
    body = (f'<path d="{left}" fill="{ORANGE}"/><path d="{right}" fill="{dark_half}"/>'
            f'<g {style}>{"".join(pl)}{"".join(pr)}</g>')
    return svg(f"{n(x0)} {n(y0 - step)} {n(x1 - x0)} {n(ch + step)}", body)


def lockup_b():
    """Splice: the word cut in the joint between Page and Splice; Splice sits a hair higher; tape joins them."""
    body, wd = word_paths(split_gap=64, shift_right=(0, -12))
    jl, jr = wd["joint"]
    jx = (jl + jr) / 2
    pad = 70
    x0, y0 = -pad, -H - pad - 40
    w, h = wd["width"] + 2 * pad, H + DESC + 2 * pad + 80
    tw, L = 104, 360
    perfs = "".join(f'<rect x="{n(s * (tw / 2 - 17) - 7)}" y="{n(-L / 2 + 34 + i * (L - 68) / 5 - 9)}" width="14" height="18" rx="3.5" fill="#fff" fill-opacity=".92"/>'
                    for i in range(6) for s in (-1, 1))
    tape = (f'<g transform="translate({n(jx)} {n(-H * .42)}) rotate(9)">'
            f'<rect x="{n(-tw / 2)}" y="{n(-L / 2)}" width="{tw}" height="{L}" fill="{TEAL}" fill-opacity=".66"/>'
            f'<rect x="{n(-tw / 2)}" y="{n(-L / 2)}" width="5" height="{L}" fill="#fff" fill-opacity=".4"/>{perfs}</g>')
    return svg(f"{n(x0)} {n(y0)} {n(w)} {n(h)}", body + tape)


def lockup_c():
    """Stitch: the bound page, then the word. The thread stays in the mark; the word stays clean."""
    body, wd = word_paths()
    S = 360
    pad = 60
    gap = 90
    ic = icon_c(S).split(">", 1)[1].rsplit("</svg>", 1)[0]
    x0, y0 = -S - gap - pad, -H - pad
    w = wd["width"] + S + gap + 2 * pad
    h = H + DESC + 2 * pad
    return svg(f"{n(x0)} {n(y0)} {n(w)} {n(h)}", f'<g transform="translate({-S - gap} {n(-S * .86)})">{ic}</g>' + body)


def lockup_d():
    """Proof: an editor's caret under the joint, a line up to where Splice was written in."""
    u = uid("ld")
    body, wd = word_paths(split_gap=40)
    jl, jr = wd["joint"]
    jx = (jl + jr) / 2 - 4
    pad = 70
    x0, y0 = -pad, -H - pad
    w, h = wd["width"] + 2 * pad, H + DESC + 2 * pad + 90
    pts = caret_hand(jx, 170, 150, 196)
    return svg(f"{n(x0)} {n(y0)} {n(w)} {n(h)}", f'<defs>{graphite(u, 2.5)}</defs>' + body + pencil_mark(pts, 24, BLUE, 7, u))


LOCKUPS = {"a": lockup_a, "b": lockup_b, "c": lockup_c, "d": lockup_d}


def plain_word(color=INK):
    body, wd = word_paths(color=color)
    pad = 40
    return svg(f"{-pad} {-H - pad} {n(wd['width'] + 2 * pad)} {H + DESC + 2 * pad}", body)
