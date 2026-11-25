"""Product mocks for the board: the workspace window and the terminal, dressed per direction.

The PDF page inside the window is the user's document, so it is the same in every direction;
only the app around it changes.
"""
from __future__ import annotations

import pathlib
import re

import marks
from marks import INK, n

ICON_DIR = pathlib.Path(__file__).resolve().parents[3] / "Chartaab" / "brand" / "icons"
_icons: dict[str, str] = {}


def icon(name, cls="i"):
    if name not in _icons:
        s = (ICON_DIR / f"{name}.svg").read_text(encoding="utf-8")
        s = re.sub(r"<title>.*?</title>", "", s)
        s = re.sub(r'\s(width|height|role|aria-label)="[^"]*"', "", s)
        _icons[name] = s
    return _icons[name].replace("<svg ", f'<svg class="{cls}" aria-hidden="true" ', 1)


def sized(svg, w):
    return svg.replace("<svg ", f'<svg width="{w}" height="{w}" ', 1)


DIRS = {
    "a": dict(ac="#FF5B23", ac_ink="#B83A0C", on_ac=INK, ground="#ECECEF",
              ui="'IBM Plex Sans', system-ui, sans-serif", mono="'IBM Plex Mono', ui-monospace, monospace", doc=None),
    "b": dict(ac="#14B8A6", ac_ink="#0A7D72", on_ac=INK, ground="#EBEFEF",
              ui="'Instrument Sans', system-ui, sans-serif", mono="'JetBrains Mono', ui-monospace, monospace", doc=None),
    "c": dict(ac="#D61F69", ac_ink="#A3134E", on_ac="#FFFFFF", ground="#EFEEF1",
              ui="'Source Sans 3', system-ui, sans-serif", mono="'Source Code Pro', ui-monospace, monospace",
              doc="'Literata', Georgia, serif"),
    "d": dict(ac="#2D5BE3", ac_ink="#1E45B8", on_ac="#FFFFFF", ground="#ECEEF3",
              ui="'Atkinson Hyperlegible Next', 'Atkinson Hyperlegible', system-ui, sans-serif",
              mono="'Atkinson Hyperlegible Mono', ui-monospace, monospace", doc=None),
}


# ---------------------------------------------------------------- the user's PDF

CH = '<svg class="ch" viewBox="0 0 60 24" preserveAspectRatio="none" aria-hidden="true">' + ''.join(f'<rect x="{2 + i * 8.4}" y="{24 - h}" width="5.6" height="{h}" fill="#8D97A6"/>' for i, h in enumerate((19, 17, 22, 13, 18, 19, 11))) + '</svg>'


def mini(kind):
    """A thumbnail's content: grey bars standing in for text, drawn at thumbnail scale."""
    bars = {
        1: '<i class="t" style="width:70%;margin-top:30px;height:7px"></i><i class="t" style="width:45%;height:7px"></i><i style="width:30%;margin-top:28px"></i>',
        2: "".join(f'<i style="width:{w}%"></i>' for w in (40, 90, 86, 92, 60, 0, 88, 90, 82, 94, 70, 0, 86, 91, 50)),
        3: '<i class="t" style="width:55%"></i><i style="width:90%"></i><i style="width:84%"></i>' + CH + '<i style="width:88%"></i><i style="width:88%"></i><i style="width:88%"></i>',
        4: '<i class="t" style="width:48%"></i><i style="width:90%"></i><i style="width:80%"></i><b class="im"></b><i style="width:86%"></i><i style="width:64%"></i>',
        5: "".join(f'<i style="width:{w}%"></i>' for w in (50, 92, 92, 92, 92, 92, 92, 0, 80, 70)),
        "b1": '<i class="t" style="width:52%"></i><i style="width:90%"></i><i style="width:86%"></i><i style="width:92%"></i><i style="width:58%"></i>',
        "b3": '<i class="t" style="width:44%"></i>' + CH + '<i style="width:88%"></i><i style="width:76%"></i>',
    }[kind]
    return f'<div class="mn">{bars}</div>'


def pdf_page():
    data = [("1", 162), ("2", 148), ("3", 171), ("4", 128), ("5", 155), ("6", 160), ("7", 119)]
    top = 180
    bw, gap, h = 30, 14, 96
    bars = []
    for i, (d, v) in enumerate(data):
        bh = h * v / top
        x = 26 + i * (bw + gap)
        bars.append(f'<rect x="{x}" y="{n(h - bh + 6)}" width="{bw}" height="{n(bh)}" fill="#5D6A7E"/>'
                    f'<text x="{x + bw / 2}" y="{h + 20}" text-anchor="middle">{d}</text>')
    ticks = "".join(f'<line x1="22" x2="330" y1="{n(h - h * t / top + 6)}" y2="{n(h - h * t / top + 6)}" stroke="#D9DCE1" stroke-width="1"/>'
                    f'<text x="16" y="{n(h - h * t / top + 9)}" text-anchor="end">{t}</text>' for t in (0, 60, 120, 180))
    chart = (f'<svg class="pdf-chart" viewBox="-10 0 345 {h + 26}" role="img" aria-label="Bar chart of litres per household per day, districts 1 to 7">'
             f'{ticks}{"".join(bars)}</svg>')
    return f"""<div class="pdf">
  <div class="pdf-run"><span>Field survey, autumn 2026</span><span>3</span></div>
  <h4>Water use by district</h4>
  <p>Readings were taken at 42 sites between 2 September and 14 October. <mark>Districts 4 and 7 used the least water</mark> once the new pumping schedule began on 20 September.</p>
  <div class="pdf-cap">Litres per household per day</div>
  {chart}
  <table><thead><tr><th>District</th><th>Sites</th><th>Change</th></tr></thead>
  <tbody><tr><td>4</td><td>7</td><td>−14%</td></tr><tr><td>7</td><td>6</td><td>−11%</td></tr><tr><td>2</td><td>5</td><td>−3%</td></tr></tbody></table>
  <p class="pdf-fn">Change compares the four weeks before and after 20 September.</p>
</div>"""


# ---------------------------------------------------------------- what each direction draws in the app

def card_frame(w, h, c, color, sw=3):
    d = f"M{sw / 2} {sw / 2}H{w - c}L{w - sw / 2} {c}V{h - sw / 2}H{sw / 2}Z"
    return f'<svg class="frame" viewBox="0 0 {w} {h}" width="{w}" height="{h}" aria-hidden="true"><path d="{d}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linejoin="round"/></svg>'


def selection(k):
    """Extra marks drawn on the selected thumbnail."""
    if k == "a":
        return card_frame(94, 120, 16, "#FF5B23")
    if k == "b":
        perf = "".join(f'<rect x="{4 + i * 9}" y="2" width="4" height="3" rx="1" fill="#fff" fill-opacity=".9"/><rect x="{4 + i * 9}" y="13" width="4" height="3" rx="1" fill="#fff" fill-opacity=".9"/>' for i in range(5))
        tape = f'<svg viewBox="0 0 48 18" width="48" height="18" aria-hidden="true"><rect width="48" height="18" fill="#14B8A6" fill-opacity=".72"/>{perf}</svg>'
        return f'<span class="tape tl">{tape}</span><span class="tape tr">{tape}</span>'
    if k == "c":
        return '<span class="stitch"></span>'
    if k == "d":
        pts = []
        import math
        for i in range(0, 380, 8):
            a = math.radians(i - 100)
            r = 1 + .06 * math.sin(i / 40)
            pts.append((22 + 19 * r * math.cos(a) + i * .012, 13 + 11 * r * math.sin(a)))
        ring = marks.pencil(pts, 2.4, seed=3, wobble=.6, taper=True)
        return f'<svg class="ring" viewBox="0 0 46 26" width="46" height="26" aria-hidden="true"><path d="{ring}" fill="#2D5BE3"/></svg>'
    return ""


def insertion(k):
    label = '<span class="ins-l">2 pages from Appendix B</span>'
    if k == "a":
        chip = ('<svg viewBox="0 0 30 22" width="30" height="22" aria-hidden="true"><path d="M3 0H22L30 8V19Q30 22 27 22H3Q0 22 0 19V3Q0 0 3 0Z" fill="#FF5B23"/>'
                '<text x="14" y="15.5" text-anchor="middle" font-size="11" font-weight="700" fill="#16171B">+2</text></svg>')
        return f'<div class="ins ins-a"><span class="ins-bar"></span>{chip}{label}</div>'
    if k == "b":
        perf = "".join(f'<rect x="{6 + i * 12}" y="3" width="6" height="4" rx="1.2" fill="#fff" fill-opacity=".9"/><rect x="{6 + i * 12}" y="17" width="6" height="4" rx="1.2" fill="#fff" fill-opacity=".9"/>' for i in range(11))
        tape = f'<svg class="ins-tape" viewBox="0 0 136 24" width="136" height="24" aria-hidden="true"><rect width="136" height="24" fill="#14B8A6" fill-opacity=".7"/>{perf}</svg>'
        return f'<div class="ins ins-b">{tape}{label}</div>'
    if k == "c":
        return ('<div class="ins ins-c"><svg viewBox="0 0 136 10" width="136" height="10" aria-hidden="true">'
                '<path d="M8 5H128" stroke="#D61F69" stroke-width="2.6" stroke-dasharray="7 5" stroke-linecap="round"/>'
                '<circle cx="5" cy="5" r="4" fill="#2E3036"/><circle cx="131" cy="5" r="4" fill="#2E3036"/></svg>'
                f'{label}</div>')
    if k == "d":
        line = marks.pencil(marks.poly([(4, 8), (70, 7.2), (132, 8.4)], 2), 2.2, seed=5, wobble=.8)
        car = marks.pencil(marks.caret_hand(68, 24, 16, 14), 2.4, seed=2, wobble=.6)
        return (f'<div class="ins ins-d"><svg viewBox="0 0 136 28" width="136" height="28" aria-hidden="true">'
                f'<path d="{line}" fill="#2D5BE3"/><path d="{car}" fill="#2D5BE3"/></svg>{label}</div>')
    return ""


# ---------------------------------------------------------------- the window

def workspace(k):
    app_icon = sized(marks.ICONS[k](64), 16)
    sel = selection(k)
    thumbs = []
    for p in (2, 3, 4):
        on = " sel" if p == 3 else ""
        in_pg, in_num = ("", sel) if k == "d" else (sel, "")
        if p != 3:
            in_pg = in_num = ""
        thumbs.append(f'<div class="th{on}"><div class="pg">{mini(p)}{in_pg}</div><span class="num">{in_num}<span>{p}</span></span></div>')
    thumbs.append(insertion(k))
    thumbs.append(f'<div class="th"><div class="pg">{mini(5)}</div><span class="num">5</span></div>')
    tb = lambda ic, label=None, cls="": (f'<span class="tb{cls}">{icon(ic)}{label}</span>' if label else f'<span class="tb ic{cls}" title="">{icon(ic)}</span>')
    return f"""<div class="ws ws-{k}" role="img" aria-label="The PageSplice workspace, dressed in direction {k.upper()}">
  <div class="ws-title"><span class="dots"><i></i><i></i><i></i></span><span class="ws-app">{app_icon}<span>Field survey.pdf</span></span><span class="dots ghost"><i></i><i></i><i></i></span></div>
  <div class="ws-tabs">
    <span class="tab on">{icon('file')}<span class="tab-name">Field survey.pdf</span><b class="dirty" title="Unsaved changes"></b>{icon('close', 'i x')}</span>
    <span class="tab">{icon('file')}<span class="tab-name">Appendix B.pdf</span>{icon('close', 'i x')}</span>
    <span class="tab add">{icon('add')}</span>
  </div>
  <div class="ws-bar">
    <span class="grp">{tb('undo')}<span class="tb ic flip">{icon('undo')}</span></span>
    <span class="grp">{tb('copy', 'Copy')}{tb('add', 'Paste')}{tb('delete', 'Delete')}{tb('sort', 'Move')}</span>
    <span class="grp">{tb('edit', 'Highlight')}<span class="sw"><i style="background:#FFE45C"></i><i style="background:#9BE59A"></i><i style="background:#9CC7FF"></i><i style="background:#FFADD6"></i><i style="background:#CDB3FF"></i></span></span>
    <span class="sp"></span>
    <span class="grp last">{tb('search')}{tb('chat', 'Ask PDF')}<span class="tb primary">{icon('download')}Save as</span></span>
  </div>
  <div class="ws-body">
    <div class="thumbs">{"".join(thumbs)}</div>
    <div class="canvas">{pdf_page()}</div>
  </div>
  <div class="ws-status"><span>Page 3 of 31</span><span>2 pages copied</span><span>Paste goes before page 5</span><span class="grow"></span><span>100%</span><span class="unsaved"><b class="dirty"></b>Unsaved changes</span></div>
</div>"""


def terminal(k):
    app_icon = sized(marks.ICONS[k](64), 14)
    return f"""<div class="term term-{k}" role="img" aria-label="PageSplice in a terminal">
  <div class="term-bar">{app_icon}<span>pagesplice</span><span class="term-path">~/survey</span></div>
<pre><span class="pr">~/survey $</span> pagesplice pages insert survey.pdf <span class="fl">--from</span> appendix.pdf <span class="fl">--pages</span> 1,3 <span class="fl">--before</span> 5 <span class="fl">-o</span> full.pdf
<span class="ok">Saved PDF</span>
  full.pdf
33 pages · 41 ms
<span class="note">Note: Document-level bookmarks, tags, forms, encryption and signatures are not guaranteed to survive page import.</span>
<span class="pr">~/survey $</span> pagesplice convert full.pdf
<span class="ok">Saved Markdown</span>
  full.md
33 pages · pdf_oxide · 380 ms
<span class="pr">~/survey $</span> <span class="cur"></span></pre>
</div>"""


CSS = """
.ws{--line:#E4E4E8;--chrome:#F4F4F6;--muted:#62646C;font-family:var(--ui);color:#16171B;background:#fff;border-radius:12px;overflow:hidden;
  box-shadow:0 0 0 1px rgba(22,23,27,.12),0 28px 60px -28px rgba(22,23,27,.45);font-size:13px;line-height:1.3;max-width:100%}
.ws .i{width:16px;height:16px;flex:none}
.ws-title{height:32px;display:flex;align-items:center;padding:0 12px;background:var(--chrome)}
.dots{display:flex;gap:6px}.dots i{width:11px;height:11px;border-radius:50%;background:#D3D4D9}.dots.ghost{visibility:hidden}
.ws-app{flex:1;display:flex;justify-content:center;align-items:center;gap:7px;font-size:12px;font-weight:500;color:var(--muted)}
.ws-tabs{display:flex;align-items:flex-end;gap:2px;padding:0 10px;background:var(--chrome);border-bottom:1px solid var(--line)}
.tab{display:flex;align-items:center;gap:7px;height:32px;padding:0 9px 0 11px;border-radius:8px 8px 0 0;color:var(--muted);font-size:12.5px;white-space:nowrap}
.tab .x{width:13px;height:13px;opacity:.6}
.tab.on{background:#fff;color:#16171B;box-shadow:inset 1px 0 var(--line),inset -1px 0 var(--line),inset 0 1px var(--line);margin-bottom:-1px;height:33px}
.tab.add{padding:0 8px}
.ws-c .tab-name{font-family:var(--doc);font-size:13px}
.dirty{width:7px;height:7px;border-radius:50%;background:var(--ac);display:inline-block}
.ws-bar{display:flex;align-items:center;gap:4px;height:46px;padding:0 10px;background:#fff;border-bottom:1px solid var(--line);overflow:hidden}
.grp{display:flex;align-items:center;gap:1px;padding-right:6px;margin-right:2px;border-right:1px solid var(--line)}
.grp.last{border:0;margin:0;padding:0;gap:4px}
.tb{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 8px;border-radius:7px;font-weight:500;font-size:12.5px;white-space:nowrap}
.tb.ic{width:30px;padding:0;justify-content:center}
.tb.flip .i{transform:scaleX(-1)}
.tb.primary{background:var(--ac);color:var(--on-ac);font-weight:600;padding:0 12px}
.sw{display:flex;gap:4px;padding:0 4px}.sw i{width:12px;height:12px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}
.sp{flex:1}
.ws-body{display:grid;grid-template-columns:158px minmax(0,1fr);height:500px}
.thumbs{background:#F8F8FA;border-right:1px solid var(--line);padding:16px 0 0;display:flex;flex-direction:column;align-items:center;gap:8px;overflow:hidden}
.th{display:flex;flex-direction:column;align-items:center;gap:5px}
.pg{width:84px;height:110px;background:#fff;box-shadow:0 0 0 1px rgba(22,23,27,.13);border-radius:1px;position:relative}
.num{font-size:11px;color:var(--muted);height:15px;display:flex;align-items:center;justify-content:center;min-width:22px;position:relative}
.mn{position:absolute;inset:9px 9px;display:flex;flex-direction:column;gap:3.4px;overflow:hidden}
.mn i{display:block;height:2.6px;background:#C9CCD2;border-radius:1px;flex:none}
.mn i.t{background:#7E848F;height:4px;margin-bottom:2px}
.mn svg.ch{display:block;width:100%;height:24px;margin:3px 0;flex:none}
.mn b.im{display:block;height:28px;margin:3px 0;background:#D7DCE3;border-radius:1px}
.canvas{background:var(--ground);display:flex;justify-content:center;align-items:flex-start;padding:20px 16px;overflow:hidden;min-width:0}
.pdf{width:372px;max-width:100%;min-height:526px;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.1),0 14px 34px -16px rgba(0,0,0,.28);padding:30px 32px;
  font-family:Georgia,'Times New Roman',serif;color:#23262B;font-size:10.5px;line-height:1.5}
.pdf-run{display:flex;justify-content:space-between;font-size:8.5px;color:#7A7F88;letter-spacing:.02em;margin-bottom:22px}
.pdf h4{font-size:17px;font-weight:normal;margin:0 0 10px;color:#16171B}
.pdf p{margin:0 0 12px}
.pdf mark{background:#FFE45C;color:inherit;padding:0 1px}
.pdf-cap{font-size:8.5px;color:#6B717B;margin:4px 0 2px}
.pdf-chart{width:100%;height:auto;display:block;margin-bottom:10px}
.pdf-chart text{font:7.5px Georgia,serif;fill:#6B717B}
.pdf table{width:100%;border-collapse:collapse;font-size:9.5px;margin-bottom:10px;font-variant-numeric:tabular-nums}
.pdf th{text-align:left;font-weight:normal;color:#6B717B;border-bottom:1px solid #C9CCD2;padding:3px 0}
.pdf td{border-bottom:1px solid #ECEDF0;padding:3px 0}
.pdf-fn{font-size:8.5px;color:#6B717B}
.ws-status{display:flex;align-items:center;height:28px;font-size:11.5px;color:var(--muted);background:var(--chrome);border-top:1px solid var(--line);white-space:nowrap;overflow:hidden}
.ws-status span{padding:0 12px;border-right:1px solid var(--line);display:flex;align-items:center;gap:6px}
.ws-status .grow{flex:1;border:0}
.ws-status span:last-child{border:0}
.ins{width:136px;display:flex;flex-direction:column;align-items:center;gap:4px;margin:2px 0 4px;position:relative}
.ins-l{font-size:10.5px;font-weight:600;color:var(--ac-ink);white-space:nowrap}
/* A: the orange card */
.ws-a .th.sel .frame{position:absolute;left:-5px;top:-5px}
.ws-a .th.sel .num{background:#FF5B23;color:#16171B;font-weight:700;clip-path:polygon(0 0,calc(100% - 6px) 0,100% 6px,100% 100%,0 100%);border-radius:0}
.ws-a .ins{flex-direction:row;flex-wrap:wrap;justify-content:flex-start;gap:5px 6px}
.ws-a .ins-bar{width:136px;height:4px;background:#FF5B23;border-radius:2px}
.ws-a .tab.on{box-shadow:inset 1px 0 var(--line),inset -1px 0 var(--line),inset 0 3px #FF5B23}
/* B: tape */
.ws-b .tape{position:absolute;top:-4px}
.ws-b .tape.tl{left:-16px;transform:rotate(-20deg)}
.ws-b .tape.tr{right:-16px;transform:rotate(18deg)}
.ws-b .ins-tape{transform:rotate(-3deg)}
.ws-b .tab.on{box-shadow:inset 1px 0 var(--line),inset -1px 0 var(--line),inset 0 3px #14B8A6}
/* C: thread */
.ws-c .stitch{position:absolute;inset:-6px;border:2px dashed #D61F69;border-radius:3px}
.ws-c .th.sel .num{color:#A3134E;font-weight:700;margin-top:5px}
.ws-c .tab.on{box-shadow:inset 1px 0 var(--line),inset -1px 0 var(--line),inset 0 1px var(--line),inset 0 -2px #D61F69}
/* D: pencil */
.ws-d .th.sel .pg{box-shadow:0 0 0 1px rgba(22,23,27,.13),0 0 0 3px rgba(45,91,227,.35)}
.ws-d .ring{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}
.ws-d .th.sel .num{color:#1E45B8;font-weight:700;margin-top:3px}.ws-d .num>span{position:relative;z-index:1}
.ws-d .ins{gap:0}
.ws-d .tab.on{box-shadow:inset 1px 0 var(--line),inset -1px 0 var(--line),inset 0 3px #2D5BE3}
/* the selected page's number sits under the page, outside it */
.th.sel{position:relative}
.th.sel .num{z-index:1}
.ws-d .th.sel .ring{z-index:0}

.term{font-family:var(--mono);background:#16171B;color:#E7E8EC;border-radius:10px;overflow:hidden;font-size:11.5px;line-height:1.55;
  box-shadow:0 0 0 1px rgba(255,255,255,.04),0 20px 44px -24px rgba(22,23,27,.6);max-width:100%}
.term-bar{display:flex;align-items:center;gap:8px;padding:9px 12px;background:#202127;color:#A4A6AD;font-size:11.5px;font-family:var(--ui)}
.term-path{margin-left:auto}
.term pre{margin:0;padding:14px 16px 16px;white-space:pre-wrap;word-break:break-word;font:inherit}
.term .pr{color:#7D808A}.term .fl{color:#A4A6AD}.term .note{color:#8E919A}
.term .ok{color:var(--term-ok);font-weight:600}
.term .cur{display:inline-block;width:8px;height:15px;background:var(--term-ok);vertical-align:-3px}
"""


def dir_vars(k):
    d = DIRS[k]
    term_ok = {"a": "#FF8A5E", "b": "#3FD6C4", "c": "#FF6FA6", "d": "#8EA8FF"}[k]
    doc = d["doc"] or "inherit"
    return (f".ws-{k},.term-{k}{{--ac:{d['ac']};--ac-ink:{d['ac_ink']};--on-ac:{d['on_ac']};--ground:{d['ground']};"
            f"--ui:{d['ui']};--mono:{d['mono']};--doc:{doc};--term-ok:{term_ok}}}")
