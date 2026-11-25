"""Test sheet for the drawn word: python test_word.py -> _word.html"""
import pathlib

from letters import W, HOLE, word, H, DESC
from pen import to_path, n

HERE = pathlib.Path(__file__).parent


def svg_word(color="#16171B", bg=None, guides=False, chartaab=False):
    wd = word()
    pad = 60
    x0, y0 = -pad, -H - pad
    w, h = wd["width"] + 2 * pad, H + DESC + 2 * pad
    parts = []
    if bg:
        parts.append(f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" fill="{bg}"/>')
    if guides:
        for y, c in ((0, "#0a0"), (-168, "#08f"), (-252, "#f80"), (-270, "#f00"), (92, "#a0a")):
            parts.append(f'<line x1="{x0}" x2="{x0 + w}" y1="{y}" y2="{y}" stroke="{c}" stroke-width="1"/>')
    for ch, strokes, dots, lo, ro in wd["letters"]:
        for s in strokes:
            parts.append(f'<path d="{to_path(s)}" fill="none" stroke="{color}" stroke-width="{W}" stroke-linecap="round" stroke-linejoin="round"/>')
        for (cx, cy) in dots:
            parts.append(f'<circle cx="{n(cx)}" cy="{n(cy)}" r="{W / 2 + 4}" fill="{color}"/>')
        if guides:
            parts.append(f'<rect x="{lo}" y="-280" width="{ro - lo}" height="380" fill="none" stroke="#f0f" stroke-width="1" opacity=".4"/>')
    return f'<svg viewBox="{n(x0)} {n(y0)} {n(w)} {n(h)}" width="{n(w / 2)}">{"".join(parts)}</svg>'


html = f"""<!doctype html><html><body style="margin:0;padding:30px;background:#eee;display:grid;gap:20px">
{svg_word(guides=True, bg="#fff")}
{svg_word(bg="#fff")}
{svg_word(bg="#FF5B23")}
{svg_word(color="#fff", bg="#16171B")}
<img src="../../../Chartaab/brand/logo/chartaab-en-card.png" style="width:640px">
</body></html>"""
(HERE / "_word.html").write_text(html, encoding="utf-8")
print("ok")
