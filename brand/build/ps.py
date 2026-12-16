"""What every PageSplice generator shares: colour, type, files.

The idea, "Two cards": PageSplice is made of two Chartaab cards. Page is the orange card, Splice the ink card,
joined where the words meet, the ink card one step higher. Each card keeps its own row of punched holes, so the
rows step at the join, the way pages from two files meet in a new one.
"""
from __future__ import annotations

import json
import pathlib

from pen import n  # noqa: F401  (re-exported)

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent                      # brand/
REPO = ROOT.parent / "repo"             # the product repository (a clone)
# Chartaab's own kit, wherever this product's folder sits under Projects
CHARTAAB = next((p / "Chartaab" / "brand" for p in ROOT.parents if (p / "Chartaab" / "brand").is_dir()), ROOT.parent.parent / "Chartaab" / "brand")

# ---------------------------------------------------------------- colour
# Chartaab's colours, unchanged: a Chartaab product carries the parent's orange and ink.
ORANGE = "#FF5B23"        # the Page card. Ink on it, never white text (white is 3.1:1)
ORANGE_SOFT = "#FFE6DC"
ORANGE_INK = "#B83A0C"    # orange as text on white: links, focus (5.0:1)
ORANGE_LIGHT = "#FF8A5E"  # orange as text on dark (6.6:1)
INK = "#16171B"           # the Splice card, and text
STEEL = "#3A3C44"         # the Splice card on dark grounds, where ink would vanish
PAPER = "#FFFFFF"
RAISED = "#F4F4F6"
SUNKEN = "#ECECEF"
LINE = "#E4E4E8"
MUTED = "#62646C"
FAINT = "#B8BAC1"
HOLE = "#2E3036"          # Chartaab's hole colour

# the dark theme
N_GROUND, N_SURFACE, N_RAISED, N_SUNKEN, N_LINE, N_TEXT, N_MUTED, N_FAINT = (
    "#121316", "#1B1C20", "#24262B", "#0D0E10", "#2C2E33", "#F1F1F3", "#A4A6AD", "#55575E")

# ---------------------------------------------------------------- type
DISPLAY = "Estedad"        # titles, as in Chartaab
UI = "IBM Plex Sans"       # the interface
MONO = "IBM Plex Mono"     # paths, commands, code, page ranges
NAME = "PageSplice"
ENDORSE = "A Chartaab product"
TAGLINE = "Your PDFs, in order. On your own computer."


# ---------------------------------------------------------------- files

def svg(w, h, body, title, vb=None, defs="", extra=""):
    vb = vb or f"0 0 {n(w)} {n(h)}"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{n(w)}" height="{n(h)}" role="img" aria-label="{title}"{extra}>'
            f"<title>{title}</title>{'<defs>' + defs + '</defs>' if defs else ''}{body}</svg>\n")


def write(rel, content):
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(content, bytes):
        p.write_bytes(content)
    else:
        p.write_text(content, encoding="utf-8", newline="\n")
    return p


class Manifest:
    """Each generator lists what it made; load.mjs reads the lists."""

    def __init__(self, name):
        self.name, self.items = name, []

    def add(self, collection, file, slug, name, description="", tags=()):
        self.items.append(dict(collection=collection, file=file, slug=slug, name=name, description=description, tags=list(tags)))

    def save(self):
        write(f"build/manifest/{self.name}.json", json.dumps(self.items, indent=1, ensure_ascii=False))
        print(f"{self.name}: {len(self.items)} assets")


class Renders:
    """PNG jobs for render.mjs: svg file -> png at a width."""

    def __init__(self, name):
        self.name, self.jobs = name, []

    def add(self, svg_rel, png_rel, width, background=None):
        self.jobs.append(dict(svg=svg_rel, png=png_rel, width=width, background=background))

    def save(self):
        write(f"build/jobs/{self.name}.json", json.dumps(self.jobs, indent=0))
