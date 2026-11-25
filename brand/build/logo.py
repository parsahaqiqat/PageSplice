"""The PageSplice mark, as shapes: the two-card wordmark, the symbol, the plain wordmark.

Measures (letter units, from letters.py): the word is drawn with Chartaab's pen. On the cards:
  PAD_X   air from the card edge to the first and last letter
  PAD_Y   air above the ascender and below the descender
  STEP    how much higher the ink card (and Splice) sits
  CUT     the ink card's clipped corner, Chartaab's 72 scaled to this card
  SPLIT   the extra air between Page and Splice, so the join falls between them
Symbol (share of its side): two cards of side 1 - S_STEP, the join at S_CUT, a row of three holes on each.
"""
from __future__ import annotations

import math

from shapely import affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

from letters import DESC, H, W, word
from outline import stroke_shape

PAD_X, PAD_Y, STEP, CUT, SPLIT = 84, 62, 36, 84, 72
S_STEP, S_CUT, S_ROW, S_HOLE = .045, .54, .74, .041
S_HOLES_L, S_HOLES_R = (.127, .244, .361), (.635, .752, .869)


def _quad(p0, p1, p2, m=10):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1])
            for t in (i / m for i in range(1, m + 1))]


def card(x0, y0, x1, y1, cut=0, r=0, clip_corner=True):
    """A card: round corners of radius r (Chartaab draws them as quadratic curves), the top right cut at 45 degrees."""
    pts = [(x0 + r, y0)]
    if clip_corner and cut:
        pts += [(x1 - cut, y0), (x1, y0 + cut)]
    else:
        pts += [(x1 - r, y0)] + (_quad((x1 - r, y0), (x1, y0), (x1, y0 + r)) if r else [(x1, y0)])
    pts += [(x1, y1 - r)] + (_quad((x1, y1 - r), (x1, y1), (x1 - r, y1)) if r else [])
    pts += [(x0 + r, y1)] + (_quad((x0 + r, y1), (x0, y1), (x0, y1 - r)) if r else [(x0, y1)])
    pts += [(x0, y0 + r)] + (_quad((x0, y0 + r), (x0, y0), (x0 + r, y0)) if r else [])
    return Polygon(pts).buffer(0)


def hole(x, y, r):
    return Point(x, y).buffer(r, quad_segs=32)


# ---------------------------------------------------------------- the word

def letters_shape(split_gap=0):
    """(page_geom, splice_geom, layout) for the word, outlined, baseline y=0."""
    wd = word(split_gap=split_gap)
    page, splice = [], []
    for ch, strokes, dots, lo, ro in wd["letters"]:
        g = stroke_shape(strokes, W)
        for cx, cy in dots:
            g = unary_union([g, Point(cx, cy).buffer(W / 2 + 4, quad_segs=24)])
        (splice if lo >= wd["joint"][1] - 1 else page).append(g)
    return unary_union(page), unary_union(splice), wd


def word_shape():
    p, s, wd = letters_shape()
    return unary_union([p, s]), wd


def cards_layout():
    """Geometry of the primary lockup. Returns dict of shapes and the bounds."""
    page, splice, wd = letters_shape(SPLIT)
    jl, jr = wd["joint"]
    join = (jl + jr) / 2
    x0, x1 = -PAD_X, wd["width"] + PAD_X
    top, bottom = -H - PAD_Y, DESC + PAD_Y
    left = card(x0, top, join, bottom)
    right = card(join, top - STEP, x1, bottom - STEP, CUT)
    splice = affinity.translate(splice, 0, -STEP)
    return dict(left=left, right=right, page=page, splice=splice, bounds=(x0, top - STEP, x1, bottom), join=join)


# ---------------------------------------------------------------- the symbol

def symbol_layout(S=1024.0, small=False):
    """Two cards of side cs, the orange one a step lower, cut at the join. small: one hole each (for 24 px and under)."""
    cs = S * (1 - S_STEP)
    step = S * S_STEP
    cut = S * S_CUT
    r, c = cs * .06, cs * .22
    left_card = card(0, step, cs, step + cs, c, r)
    right_card = card(S - cs, 0, S, cs, c, r)
    left = left_card.intersection(box(-1, -1, cut, S + 1))
    right = right_card.intersection(box(cut, -1, S + 1, S + 1))
    row = cs * S_ROW
    if small:
        hr = S * .085
        hl = [(S * .27, row + step, hr)]
        hrr = [(S * .77, row, hr)]
    else:
        hl = [(S * x, row + step, S * S_HOLE) for x in S_HOLES_L]
        hrr = [(S * x, row, S * S_HOLE) for x in S_HOLES_R]
    left = left.difference(unary_union([hole(*h) for h in hl]))
    right = right.difference(unary_union([hole(*h) for h in hrr]))
    return dict(left=left, right=right, holes_left=hl, holes_right=hrr, S=S)


def walls(holes, op=.24, color="#000"):
    """The inside wall of each punched hole: a crescent along the top, for screens only."""
    from pen import n
    return "".join(f'<path d="M{n(x - r)} {n(y)}A{n(r)} {n(r)} 0 0 1 {n(x + r)} {n(y)}A{n(r)} {n(r * .74)} 0 0 0 {n(x - r)} {n(y)}Z" '
                   f'fill="{color}" fill-opacity="{op}"/>' for x, y, r in holes)
