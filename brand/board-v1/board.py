"""Round 1 board for PageSplice: python board.py -> board.html"""
from __future__ import annotations

import pathlib
import re

import marks
import mocks

HERE = pathlib.Path(__file__).parent
CHARTAAB = pathlib.Path(__file__).resolve().parents[3] / "Chartaab" / "brand"


def sized(svg, w, h=None):
    s = re.sub(r'\s(width|height)="[^"]*"', "", svg.split(">", 1)[0]) + ">" + svg.split(">", 1)[1]
    hh = f' height="{h}"' if h else ""
    return s.replace("<svg ", f'<svg width="{w}"{hh} ', 1)


def chartaab_symbol(px):
    s = (CHARTAAB / "logo" / "chartaab-symbol-plain.svg").read_text(encoding="utf-8")
    s = re.sub(r"<title>.*?</title>", "", s)
    return sized(s, px, px).replace('role="img" aria-label="Chartaab"', 'aria-hidden="true"')


def endorse():
    return f'<span class="endorse">{chartaab_symbol(16)}A Chartaab product</span>'


DIRS = [
    dict(k="a", name="Two cards",
         idea="Two Chartaab cards made into one. Page is the orange card and Splice the ink card, joined where the words meet, "
              "with the ink card a step higher. The rows of holes step at the join, the way pages from two files meet in a new one.",
         palette=[("Card orange", "#FF5B23", "Chartaab’s orange: the accent and the Save button"), ("Ink card", "#16171B", "the second card, text"),
                  ("Orange ink", "#B83A0C", "links and focus rings on white"), ("Paper", "#FFFFFF", "surfaces"), ("Steel", "#3A3C44", "the ink card on dark grounds")],
         type=("IBM Plex Sans", "IBM Plex Mono", "Plex came out of IBM, the company that made the punched card; it runs the interface and the terminal."),
         notes=["The closest of the four to Chartaab: the parent’s orange and ink, with a new mark.",
                "The selected page gets an orange frame with the clipped corner.",
                "Copied pages land in an orange slot, with the count on a small card.",
                "On dark grounds the ink card turns steel, so it never disappears."]),
    dict(k="b", name="Splice tape",
         idea="A film editor’s join: cut the strip, butt the ends together, and tape over the cut. In the mark the cut runs at 45°, "
              "the angle of Chartaab’s clipped corner, and the tape carries perforations, the card’s holes in film form.",
         palette=[("Tape", "#14B8A6", "translucent fills: selection, the drop strip"), ("Tape ink", "#0A7D72", "text, links and focus rings"),
                  ("Ink", "#16171B", "text"), ("Paper", "#FFFFFF", "surfaces"), ("Cut grey", "#F3F4F6", "the second piece, quiet surfaces")],
         type=("Instrument Sans", "JetBrains Mono", "A narrow grotesque keeps a busy toolbar short; JetBrains Mono for the terminal."),
         notes=["The tape is translucent, so the page under it always shows.",
                "Selected pages are held at the corners with tape.",
                "Copied pages wait on a strip of tape between thumbnails.",
                "Teal fills; the deeper teal carries text and focus rings."]),
    dict(k="c", name="Bound",
         idea="Chartaab punches the holes and PageSplice threads them. Japanese stab binding, four holes along the spine and one thread, "
              "turns loose pages into a book.",
         palette=[("Thread", "#D61F69", "the one colour: selection, seams, Save"), ("Thread deep", "#A3134E", "text, links and focus rings"),
                  ("Ink", "#16171B", "text"), ("Hole", "#2E3036", "punched holes (Chartaab’s hole colour)"), ("Paper", "#FFFFFF", "surfaces")],
         type=("Source Sans 3", "Source Code Pro", "Document names are set in Literata, a typeface made for reading on screens; Source Sans runs the rest."),
         notes=["The thread is the only colour; everything else stays ink on paper.",
                "Selection is a stitched outline. Where pages will go is a seam with a hole at each end.",
                "The wordmark stays clean; the stitching lives in the mark.",
                "Document names in tabs and titles are set like book titles."]),
    dict(k="d", name="Proof marks",
         idea="An editor’s blue pencil. The caret is the proofreader’s mark for “insert here”, which is what PageSplice does with pages. "
              "The marks are drawn by hand, with pencil grain; everything else in the app stays crisp.",
         palette=[("Blue pencil", "#2D5BE3", "hand marks and the Save button"), ("Pencil deep", "#1E45B8", "text, links and focus rings"),
                  ("Ink", "#16171B", "text"), ("Paper", "#FFFFFF", "surfaces"), ("Margin", "#ECEEF3", "the desk under the page")],
         type=("Atkinson Hyperlegible Next", "Atkinson Hyperlegible Mono", "Drawn by the Braille Institute for low-vision readers: an editor’s tool should be easy to read."),
         notes=["Where pages will go is a pencil caret under a pencil line.",
                "The current page number is circled, the way an editor picks frames on a contact sheet.",
                "Hand marks appear only where the user has made a decision.",
                "Blue pencil is the editor’s colour; it never means an error."]),
]


def sizes_row(k):
    light = "".join(f'<span class="sz">{sized(marks.ICONS[k](256), px, px)}<small>{px}</small></span>' for px in (16, 24, 32, 48, 64))
    dk = marks.ICONS[k](256) if k != "a" else marks.icon_a(256, dark_half="#3A3C44")
    dark = "".join(f'<span class="sz">{sized(dk if k == "a" else marks.ICONS[k](256), px, px)}<small>{px}</small></span>' for px in (16, 24, 32, 48, 64))
    return f'<div class="sizes"><div class="band light">{light}</div><div class="band dark">{dark}</div></div>'


def palette(items):
    return '<ul class="pal">' + "".join(
        f'<li><span class="chip" style="background:{hx}"></span><span class="pal-t"><b>{name}</b><code>{hx}</code><small>{role}</small></span></li>'
        for name, hx, role in items) + "</ul>"


def type_block(k, t):
    ui, mono, why = t
    d = mocks.DIRS[k]
    doc = f'<p class="ty-doc" style="font-family:{d["doc"]}">Field survey, autumn 2026</p>' if d["doc"] else ""
    return (f'<div class="ty"><p class="ty-title">Put pages in order</p>{doc}'
            f'<p class="ty-ui" style="font-family:{d["ui"]}">Paste 2 pages before page 5</p>'
            f'<p class="ty-mono" style="font-family:{d["mono"]}">pagesplice convert survey.pdf</p>'
            f'<p class="ty-why"><b>Alexandria</b> for titles, as in Chartaab. <b>{ui}</b> and <b>{mono}</b>. {why}</p></div>')


def section(d):
    k = d["k"]
    big = sized(marks.ICONS[k](1024), 210, 210)
    lock = sized(marks.LOCKUPS[k](), 560)
    notes = "".join(f"<li>{x}</li>" for x in d["notes"])
    return f"""
<section class="dir" id="dir-{k}" aria-labelledby="h-{k}">
  <header class="dir-head"><span class="dir-letter">{k.upper()}</span><div><h2 id="h-{k}">{d['name']}</h2><p class="idea">{d['idea']}</p></div></header>
  <div class="marks">
    <figure class="stage icon-stage">{big}<figcaption>App icon, on Chartaab’s card</figcaption></figure>
    <figure class="stage lock-stage"><div class="lock">{lock}</div><figcaption>{endorse()}</figcaption></figure>
  </div>
  <div class="specs">
    <div class="spec"><h3>Small sizes</h3>{sizes_row(k)}</div>
    <div class="spec"><h3>Colour</h3>{palette(d['palette'])}</div>
    <div class="spec"><h3>Type</h3>{type_block(k, d['type'])}</div>
  </div>
  <div class="shot"><div class="shot-in">{mocks.workspace(k)}</div></div>
  <div class="foot">
    <div class="shot term-wrap">{mocks.terminal(k)}</div>
    <div class="notes"><h3>In the app</h3><ul>{notes}</ul></div>
  </div>
</section>"""


def shared():
    cw = sized((CHARTAAB / "logo" / "chartaab-en-ink.svg").read_text(encoding="utf-8").replace("<title>Chartaab</title>", ""), 230)
    pw = sized(marks.plain_word(), 260)
    card = f'<svg viewBox="0 0 100 100" width="64" height="64" aria-hidden="true"><path d="{marks.card_d(100)}" fill="none" stroke="currentColor" stroke-width="3"/></svg>'
    today = sized((HERE.parent.parent / "repo" / "apps" / "desktop" / "public" / "app-icon.svg").read_text(encoding="utf-8").replace("<title>Chartaab</title>", ""), 56, 56)
    return f"""
<section class="shared" aria-labelledby="h-shared">
  <h2 id="h-shared" class="vh">What all four keep from Chartaab</h2>
  <div class="keep">
    <div class="keep-i"><div class="keep-art pens">{cw}{pw}</div><p><b>The pen.</b> The word is drawn with Chartaab’s stroke, corners and x‑height, so the two names sit together.</p></div>
    <div class="keep-i"><div class="keep-art">{card}</div><p><b>The card.</b> Every icon sits on the card with the clipped corner. Next to Chartaab’s icon it reads as family.</p></div>
    <div class="keep-i"><div class="keep-art inks"><span style="background:#16171B"></span><span style="background:#FFFFFF"></span></div><p><b>Ink on paper.</b> The same ink and white. Each direction adds one colour of its own.</p></div>
    <div class="keep-i"><div class="keep-art">{today}</div><p><b>Today</b> the app ships with Chartaab’s own icon and colours. Whichever direction you pick replaces both.</p></div>
  </div>
</section>"""


CSS = """
:root{--bg:#F2F3F5;--fg:#16171B;--muted:#5E616B;--card:#FFFFFF;--line:#DFE1E6;--stage:#FFFFFF;--band-dark:#1B1C20;
  --display:'Alexandria','Segoe UI',system-ui,sans-serif;--text:system-ui,'Segoe UI',Roboto,sans-serif;--code:ui-monospace,'Cascadia Mono',Consolas,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121316;--fg:#F1F1F3;--muted:#A4A6AD;--card:#1B1C20;--line:#2C2E33;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#121316;--fg:#F1F1F3;--muted:#A4A6AD;--card:#1B1C20;--line:#2C2E33;color-scheme:dark}
body{background:var(--bg);color:var(--fg);font-family:var(--text);font-size:15px;line-height:1.55}
.wrap{max-width:1180px;margin:0 auto;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:40px 80px}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.top{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px 56px;align-items:end;margin-bottom:34px}
.top h1{font-family:var(--display);font-weight:600;font-size:clamp(30px,4.4vw,48px);line-height:1.1;margin:0;text-wrap:balance;letter-spacing:-.01em}
.top p{margin:0;max-width:60ch;color:var(--muted)}
.top p b{color:var(--fg);font-weight:600}
.shared{margin-bottom:56px}
.keep{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.keep-i{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:12px}
.keep-i p{margin:0;font-size:13.5px;color:var(--muted)}.keep-i b{color:var(--fg)}
.keep-art{height:72px;display:flex;align-items:center;gap:10px;color:var(--fg)}
.keep-art.pens{flex-direction:column;align-items:flex-start;justify-content:center;gap:6px;background:#fff;border-radius:8px;padding:6px 10px;height:auto}
.keep-art.pens svg{max-width:100%;height:auto}
.keep-art.inks span{width:44px;height:44px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(127,127,127,.35)}
.dir{border-top:1px solid var(--line);padding-top:36px;margin-top:56px;display:flex;flex-direction:column;gap:18px}
.dir-head{display:grid;grid-template-columns:auto minmax(0,1fr);gap:20px;align-items:start}
.dir-letter{font-family:var(--display);font-weight:700;font-size:64px;line-height:.9;color:var(--fg)}
.dir h2{font-family:var(--display);font-weight:600;font-size:28px;margin:0 0 6px;line-height:1.15}
.idea{margin:0;max-width:72ch;font-size:16px}
.marks{display:grid;grid-template-columns:260px minmax(0,1fr);gap:12px}
.stage{margin:0;background:var(--stage);border-radius:14px;border:1px solid var(--line);padding:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;min-width:0}
.stage figcaption{font-size:12.5px;color:#5E616B}
.lock{width:100%;display:flex;justify-content:center}
.lock svg{max-width:100%;height:auto}
.endorse{display:inline-flex;align-items:center;gap:8px;font-family:var(--display);font-size:13px;color:#16171B;font-weight:500}
.specs{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr) minmax(0,1fr);gap:12px}
.spec{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;min-width:0}
.spec h3,.notes h3{font-family:var(--display);font-size:14px;font-weight:600;margin:0 0 12px}
.sizes{display:flex;flex-direction:column;gap:8px}
.band{display:flex;align-items:flex-end;gap:14px;padding:12px;border-radius:8px;flex-wrap:wrap}
.band.light{background:#fff;box-shadow:inset 0 0 0 1px #E4E4E8}.band.dark{background:var(--band-dark)}
.sz{display:flex;flex-direction:column;align-items:center;gap:4px}.sz small{font-size:10.5px;color:#8A8D96;font-variant-numeric:tabular-nums}
.pal{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.pal li{display:grid;grid-template-columns:30px minmax(0,1fr);gap:10px;align-items:center}
.chip{width:30px;height:30px;border-radius:7px;box-shadow:inset 0 0 0 1px rgba(127,127,127,.3)}
.pal-t{display:flex;flex-wrap:wrap;gap:0 8px;align-items:baseline;font-size:13px;line-height:1.35}
.pal-t code{font-family:var(--code);font-size:12px;color:var(--muted)}
.pal-t small{flex-basis:100%;color:var(--muted);font-size:12px}
.ty p{margin:0 0 8px}
.ty-title{font-family:var(--display);font-weight:600;font-size:22px;line-height:1.2}
.ty-doc{font-size:17px}
.ty-ui{font-size:15px}
.ty-mono{font-size:13px;color:var(--muted)}
.ty-why{font-size:12.5px;color:var(--muted);margin-top:12px!important}
.ty-why b{color:var(--fg);font-weight:600}
.shot{overflow-x:auto;min-width:0;border-radius:12px}
.shot-in{min-width:940px;padding:2px 2px 30px}
.foot{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:start}
.term-wrap{border-radius:10px}
.notes{padding:4px 4px}
.notes ul{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px}
.notes li{max-width:60ch}
.next{margin-top:64px;border-top:1px solid var(--line);padding-top:28px;max-width:72ch}
.next h2{font-family:var(--display);font-weight:600;font-size:22px;margin:0 0 8px}
.next p{margin:0 0 10px;color:var(--muted)}
@media (max-width:900px){.top{grid-template-columns:1fr}.keep{grid-template-columns:repeat(2,minmax(0,1fr))}.specs{grid-template-columns:1fr}.foot{grid-template-columns:1fr}}
@media (max-width:620px){.marks{grid-template-columns:1fr}.keep{grid-template-columns:1fr}.dir-letter{font-size:44px}.dir h2{font-size:23px}}
"""

FONTS = ("https://fonts.googleapis.com/css2?family=Alexandria:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700"
         "&family=IBM+Plex+Mono:wght@400;600&family=Instrument+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600"
         "&family=Literata:opsz,wght@7..72,400;7..72,500&family=Source+Sans+3:wght@400;500;600;700&family=Source+Code+Pro:wght@400;600"
         "&family=Atkinson+Hyperlegible+Next:wght@400;500;600;700&family=Atkinson+Hyperlegible+Mono:wght@400;600&display=swap")


def build():
    dvars = "".join(mocks.dir_vars(k) for k in "abcd")
    body = "".join(section(d) for d in DIRS)
    html = f"""<title>PageSplice Directions</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{FONTS}">
<style>{CSS}{mocks.CSS}{dvars}</style>
<div class="wrap">
  <header class="top">
    <h1>PageSplice, four directions</h1>
    <p><b>PageSplice</b> is Chartaab’s PDF workspace: read, rearrange and convert PDFs on your own computer, from the desktop app, the command line or an AI agent. Each direction below is a full sketch: the drawn wordmark, the app icon at real sizes, colour, type, and the workspace and terminal dressed in it. Pick one, or name the parts to combine.</p>
  </header>
  {shared()}
  {body}
  <section class="next" aria-labelledby="h-next">
    <h2 id="h-next">After the pick</h2>
    <p>The chosen direction becomes the full kit: logo files and app icons for macOS, Windows and Linux, tokens for light and dark, the icon set, the Markdown‑to‑PDF print style, the desktop screens redrawn (welcome, workspace, Ask PDF, settings, errors), the terminal and agent look, motion for the paste moment, and the guidelines in Specimen.</p>
    <p>The kit then goes to the PageSplice repository on a branch, as a pull request.</p>
  </section>
</div>"""
    (HERE / "board.html").write_text(html, encoding="utf-8")
    print("board.html", round(len(html) / 1024), "KB")


if __name__ == "__main__":
    build()
