"""The user's documents in the mockups: 'Field survey.pdf' (31 pages) and 'Appendix B.pdf'. Plain HTML at A4 points
(595 x 842). They are the user's PDFs, so they carry none of PageSplice's brand. Thumbnails are scaled copies."""
from __future__ import annotations

PAGE_CSS = """
.pdf{width:595px;height:842px;padding:56px 60px;font:12.5px/1.55 Georgia,'Times New Roman',serif;color:#23262B;background:#fff;position:relative;box-sizing:border-box}
.pdf .run{display:flex;justify-content:space-between;font-size:9.5px;color:#7A7F88;letter-spacing:.02em;margin-bottom:30px}
.pdf h1{font-size:34px;line-height:1.1;font-weight:normal;margin:0 0 14px;color:#16171B}
.pdf h2{font-size:21px;font-weight:normal;margin:0 0 12px;color:#16171B}
.pdf h3{font-size:13px;font-weight:bold;margin:18px 0 6px;color:#16171B}
.pdf p{margin:0 0 11px}
.pdf .cap{font-size:10px;color:#6B717B;margin:6px 0 4px}
.pdf table{width:100%;border-collapse:collapse;font-size:11px;font-variant-numeric:tabular-nums;margin:6px 0 12px}
.pdf th{text-align:left;font-weight:normal;color:#6B717B;border-bottom:1px solid #C9CCD2;padding:4px 0}
.pdf td{border-bottom:1px solid #ECEDF0;padding:4px 0}
.pdf .fn{font-size:10px;color:#6B717B}
.pdf .foot{position:absolute;left:60px;right:60px;bottom:34px;display:flex;justify-content:space-between;font-size:9.5px;color:#7A7F88}
.pdf mark{background:#FFD84066;color:inherit;mix-blend-mode:multiply}
.pdf .hl-g{background:#5BD28B66}
.pdf .find{background:#2F6FDB33;outline:1.5px solid #2F6FDB;outline-offset:1px;border-radius:1px}
.pdf .find.cur{background:#FF5B2333;outline:2px solid #FF5B23}
.pdf .sel{background:#5AAEFF59}
.pdf .cover{height:100%;display:flex;flex-direction:column;justify-content:space-between}
.pdf .band{height:8px;background:#5D6A7E;width:90px;margin-bottom:26px}
.pdf .scan{position:absolute;inset:0;background:linear-gradient(180deg,#f7f5ef,#f1eee6);}
.pdf .form{position:relative;transform:rotate(-.6deg);font-family:'Courier New',monospace;font-size:12px;color:#2b2a27}
.pdf .form .row{display:flex;gap:10px;border-bottom:1px solid #bdb7a8;padding:9px 0}
.pdf .form .row b{width:130px;font-weight:normal;color:#6b665b}
.pdf .stamp{position:absolute;right:70px;top:420px;transform:rotate(-12deg);border:3px solid #4F6FB0;color:#4F6FB0;font:bold 15px/1.2 'Courier New',monospace;padding:8px 12px;opacity:.8;text-align:center}
"""


def chart(h=118):
    data = [("1", 162), ("2", 148), ("3", 171), ("4", 128), ("5", 155), ("6", 160), ("7", 119)]
    top, bw, gap = 180, 40, 22
    bars, ticks = [], []
    for t in (0, 60, 120, 180):
        y = h - h * t / top + 6
        ticks.append(f'<line x1="26" x2="470" y1="{y:.1f}" y2="{y:.1f}" stroke="#D9DCE1"/><text x="20" y="{y + 3:.1f}" text-anchor="end">{t}</text>')
    for i, (d, v) in enumerate(data):
        bh = h * v / top
        x = 40 + i * (bw + gap)
        fill = "#3F4A5C" if d in ("4", "7") else "#8F9AAB"
        bars.append(f'<rect x="{x}" y="{h - bh + 6:.1f}" width="{bw}" height="{bh:.1f}" fill="{fill}"/><text x="{x + bw / 2}" y="{h + 22}" text-anchor="middle">District {d}</text>')
    return (f'<svg viewBox="-6 0 480 {h + 30}" style="width:100%;height:auto;display:block;font:9px Georgia,serif;fill:#6B717B">'
            f'{"".join(ticks)}{"".join(bars)}</svg>')


def page(n, mode=""):
    """mode: '', 'find', 'highlight', 'select' — how the page is marked up on screen."""
    foot = f'<div class="foot"><span>Field survey, autumn 2026</span><span>{n}</span></div>'
    if n == 1:
        return ('<div class="pdf"><div class="cover"><div><div class="band"></div><h1>Field survey<br>Autumn 2026</h1>'
                '<p style="font-size:16px;color:#4A4F58">Water use in seven districts, before and after the new pumping schedule</p></div>'
                '<div style="font-size:11px;color:#6B717B">Prepared by the survey team<br>November 2026</div></div></div>')
    if n == 2:
        return ('<div class="pdf"><div class="run"><span>Field survey, autumn 2026</span><span>Summary</span></div><h2>Summary</h2>'
                '<p>Between 2 September and 14 October the team read meters at 42 sites in seven districts. The new pumping schedule began on 20 September, halfway through the survey, so every site has four weeks of readings on each side of the change.</p>'
                '<p>Use fell in every district. It fell most in Districts 4 and 7, which are also the two districts on the new night supply. District 2 changed least.</p>'
                '<h3>Contents</h3><table><tbody><tr><td>Water use by district</td><td style="text-align:right">3</td></tr><tr><td>Where the sites are</td><td style="text-align:right">4</td></tr>'
                '<tr><td>Readings by site</td><td style="text-align:right">5</td></tr><tr><td>Method</td><td style="text-align:right">6</td></tr><tr><td>Appendix A, meter list</td><td style="text-align:right">24</td></tr></tbody></table>'
                f'{foot}</div>')
    if n == 3:
        p1 = 'Readings were taken at 42 sites between 2 September and 14 October. '
        p2 = 'Districts 4 and 7 used the least water'
        p3 = ' once the new pumping schedule began on 20 September.'
        if mode == "highlight":
            body = f'<p>{p1}<mark>{p2}</mark>{p3}</p><p>Both districts moved to the night supply in the same week. <span class="sel">The difference between them is within the meters\' error</span>, so the table treats them as one group.</p>'
        elif mode == "find":
            body = (f'<p>{p1}{p2} once the new <span class="find cur">pumping schedule</span> began on 20 September.</p>'
                    '<p>Both districts moved to the night supply in the same week as the <span class="find">pumping schedule</span>. The difference between them is within the meters\' error, so the table treats them as one group.</p>')
        else:
            body = f'<p>{p1}<mark>{p2}</mark>{p3}</p><p>Both districts moved to the night supply in the same week. The difference between them is within the meters\' error, so the table treats them as one group.</p>'
        return (f'<div class="pdf"><div class="run"><span>Field survey, autumn 2026</span><span>Results</span></div><h2>Water use by district</h2>{body}'
                f'<div class="cap">Litres per household per day, four weeks after 20 September</div>{chart()}'
                '<table><thead><tr><th>District</th><th>Sites</th><th>Before</th><th>After</th><th>Change</th></tr></thead><tbody>'
                '<tr><td>4</td><td>7</td><td>149</td><td>128</td><td>−14%</td></tr><tr><td>7</td><td>6</td><td>134</td><td>119</td><td>−11%</td></tr>'
                '<tr><td>1</td><td>6</td><td>171</td><td>162</td><td>−5%</td></tr><tr><td>2</td><td>5</td><td>153</td><td>148</td><td>−3%</td></tr></tbody></table>'
                f'<p class="fn">Change compares the four weeks before and after 20 September.</p>{foot}</div>')
    if n == 4:
        blocks = "".join(f'<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;background:{c};border:1px solid #fff"></div>'
                         for x, y, w, h, c in ((0, 0, 150, 120, "#C9CFD8"), (150, 0, 160, 90, "#B7BFCB"), (310, 0, 165, 140, "#C9CFD8"), (0, 120, 120, 150, "#B7BFCB"),
                                               (120, 90, 190, 180, "#8F9AAB"), (310, 140, 165, 130, "#3F4A5C"), (0, 270, 260, 90, "#C9CFD8"), (260, 270, 215, 90, "#3F4A5C")))
        dots = "".join(f'<i style="position:absolute;left:{x}px;top:{y}px;width:7px;height:7px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px #23262B"></i>'
                       for x, y in ((40, 40), (210, 30), (380, 60), (60, 190), (200, 160), (400, 200), (90, 300), (330, 310), (250, 120), (150, 220)))
        return (f'<div class="pdf"><div class="run"><span>Field survey, autumn 2026</span><span>Sites</span></div><h2>Where the sites are</h2>'
                '<p>Each dot is a site. Darker districts are on the night supply.</p>'
                f'<div style="position:relative;height:360px;margin:16px 0 10px">{blocks}{dots}</div><p class="fn">Map not to scale. District boundaries from the 2025 city plan.</p>{foot}</div>')
    if n == 5:
        rows = "".join(f'<tr><td>{s}</td><td>{d}</td><td>{a}</td><td>{b}</td></tr>' for s, d, a, b in
                       (("S-01", 1, 172, 165), ("S-02", 1, 168, 160), ("S-07", 2, 151, 149), ("S-11", 2, 155, 147), ("S-14", 3, 180, 174), ("S-19", 4, 151, 127),
                        ("S-20", 4, 147, 129), ("S-23", 4, 150, 126), ("S-26", 5, 158, 154), ("S-31", 6, 163, 159), ("S-35", 7, 136, 118), ("S-38", 7, 131, 120),
                        ("S-40", 7, 135, 119), ("S-42", 7, 133, 121)))
        return (f'<div class="pdf"><div class="run"><span>Field survey, autumn 2026</span><span>Readings</span></div><h2>Readings by site</h2>'
                f'<table><thead><tr><th>Site</th><th>District</th><th>Before</th><th>After</th></tr></thead><tbody>{rows}</tbody></table>'
                f'<p class="fn">Litres per household per day. Full list in Appendix A.</p>{foot}</div>')
    if n == 6:
        return ('<div class="pdf"><div class="run"><span>Field survey, autumn 2026</span><span>Method</span></div><h2>Method</h2>'
                '<p>Meters were read every Monday and Thursday between 07:00 and 09:00. A site was kept only if it had at least seven readings on each side of 20 September.</p>'
                '<p>Household counts come from the 2025 city register. Where a building had more than one meter, readings were summed before dividing.</p>'
                '<h3>What the figures leave out</h3><p>Commercial users and the two hospitals are not in the survey. Leaks repaired during the survey are noted on the site forms in Appendix B.</p>'
                f'{foot}</div>')
    if n in ("b1", "b2"):
        site = "S-19" if n == "b1" else "S-23"
        return (f'<div class="pdf" style="padding:0"><div class="scan"></div><div class="form" style="padding:70px 64px">'
                f'<div style="font-size:18px;margin-bottom:18px">SITE RECORD FORM</div>'
                f'<div class="row"><b>Site</b>{site}</div><div class="row"><b>District</b>4</div><div class="row"><b>Meter no.</b>{"W-118204" if n == "b1" else "W-118266"}</div>'
                f'<div class="row"><b>Reader</b>M. Karimi</div><div class="row"><b>Leak found</b>{"Yes, repaired 24 Sep" if n == "b1" else "No"}</div>'
                f'<div class="row"><b>Notes</b>{"Pressure low before 06:00." if n == "b1" else "Second meter in basement."}</div></div>'
                f'<div class="stamp">CHECKED<br>{"26 SEP" if n == "b1" else "30 SEP"}</div></div>')
    if n == "sum":
        return ('<div class="pdf"><div class="run"><span>Field survey, autumn 2026</span><span>Summary of findings</span></div><h2>Summary of findings</h2>'
                '<p>Water use fell in all seven districts after the new pumping schedule began on 20 September.</p>'
                '<p>The largest drops were in District 4 (−14%) and District 7 (−11%), the two districts on the night supply. District 2 changed least (−3%).</p>'
                '<p>Results exclude commercial users and the two hospitals.</p></div>')
    raise ValueError(n)


def thumb(n, width=112):
    s = width / 595
    return f'<div style="width:595px;height:842px;transform:scale({s:.5f});transform-origin:0 0">{page(n)}</div>'
