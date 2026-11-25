"""PageSplice drawn with Chartaab's pen: round-ended monoline strokes from lines and circle arcs.

The measures are Chartaab's (Projects/Chartaab/brand/build/letters.py): stroke W, corner radius R,
ascender H, x-height XH, bowl radius BOWL. A sub-brand written with the parent's pen reads as family.

Units: baseline y=0, y down. A stroke is a list of segments:
("M", x, y) ("L", x, y) ("A", cx, cy, r, deg0, deg1)  (angles y-down: 0 = right, 90 = straight down)
"""
from __future__ import annotations

import math

H = 270                      # ascender (Chartaab's alef)
W = 48                       # stroke
R = 44                       # corner radius on the centre line
XH = 168                     # x-height
CAP = 252                    # cap height (Chartaab's C)
DESC = 92                    # descender depth, outer edge
HOLE = 26                    # punched dot radius
GAP = 26                     # air between letters, outer edge to outer edge

TOP_X = -XH + W / 2          # centre line of a stroke whose outer edge meets the x-height
TOP_A = -H + W / 2           # ... the ascender
TOP_C = -CAP + W / 2         # ... the cap height
FOOT = -W / 2                # a stem's centre line ends here, so its round end sits on the baseline
DFOOT = DESC - W / 2         # ... on the descender line
BOWL = (XH + 8) / 2 - W / 2  # bowl radius on the centre line, overshooting the x-height by 4
CY = -XH / 2                 # bowl centre


def glyph(ch, x):
    """Strokes for one letter whose leftmost centre line is at x. Returns (strokes, right_centre, dots)."""
    dots = []
    if ch == "P":
        rb = 66
        top, mid = TOP_C, TOP_C + 2 * rb
        s = [[("M", x, top), ("L", x, FOOT)],
             [("M", x, top), ("L", x + 40, top), ("A", x + 40, top + rb, rb, -90, 90), ("L", x, mid)]]
        right = x + 40 + rb
    elif ch == "S":
        r1, r2 = 50, 56
        yt, yb = TOP_C - 4, -W / 2 + 4
        c1 = (x + r2 - 8, yt + r1)
        c2 = (x + r2, yb - r2)
        s = [[("A", c1[0], c1[1], r1, -30, -270), ("L", c2[0], c2[1] - r2), ("A", c2[0], c2[1], r2, -90, 150)]]
        right = x + 2 * r2
    elif ch == "a":
        cx = x + BOWL
        s = [[("A", cx, CY, BOWL, 0, 360)], [("M", cx + BOWL, TOP_X), ("L", cx + BOWL, FOOT)]]
        right = cx + BOWL
    elif ch == "g":
        cx = x + BOWL
        sx = cx + BOWL
        rh = 52
        s = [[("A", cx, CY, BOWL, 0, 360)],
             [("M", sx, TOP_X), ("L", sx, DFOOT - rh), ("A", sx - rh, DFOOT - rh, rh, 0, 90), ("L", cx - BOWL * .45, DFOOT)]]
        right = sx
    elif ch == "e":
        cx = x + BOWL
        s = [[("M", cx - BOWL, CY), ("L", cx + BOWL, CY), ("A", cx, CY, BOWL, 0, -306)]]
        right = cx + BOWL
    elif ch == "p":
        cx = x + BOWL
        s = [[("M", x, TOP_X), ("L", x, DFOOT)], [("A", cx, CY, BOWL, 0, 360)]]
        right = cx + BOWL
    elif ch == "l":
        s = [[("M", x, TOP_A), ("L", x, -20 - R), ("A", x + R, -20 - R, R, 180, 90), ("L", x + R + 8, -20)]]
        right = x + R + 8
    elif ch == "i":
        s = [[("M", x, TOP_X), ("L", x, FOOT)]]
        dots = [(x, TOP_X - 66)]
        right = x
    elif ch == "c":
        cx = x + BOWL
        s = [[("A", cx, CY, BOWL, -46, -314)]]
        right = cx + BOWL * math.cos(math.radians(46))
    else:
        raise ValueError(ch)
    return s, right, dots


# pairs that need a nudge (outer-edge gap is the default; these are optical)
KERN = {("P", "a"): -14, ("l", "i"): 2, ("i", "c"): 0, ("S", "p"): 0, ("e", "S"): 0, ("g", "e"): 0}


def word(text="PageSplice", gap=GAP, kern=None, split_gap=0):
    """Lay the word out. split_gap adds air between 'Page' and 'Splice' (for marks that sit in the joint).
    Returns dict(letters=[(ch, strokes, dots, left_outer, right_outer)], width, joint) with x from 0."""
    kern = KERN if kern is None else kern
    out, x, prev, joint = [], W / 2, None, None
    for i, ch in enumerate(text):
        if prev is not None:
            x += kern.get((prev, ch), 0)
        if ch == "S" and prev == "e":
            jl = out[-1][4]
            x += split_gap
            joint = (jl, None)
        s, right, dots = glyph(ch, x)
        left_outer = x - W / 2
        if ch == "S":
            left_outer = x - W / 2 + 2
            joint = (joint[0], left_outer)
        out.append((ch, s, dots, left_outer, right + W / 2))
        x = right + W + gap
        prev = ch
    width = out[-1][4]
    return dict(letters=out, width=width, joint=joint)
