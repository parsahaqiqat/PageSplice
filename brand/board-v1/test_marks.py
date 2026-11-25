import pathlib
import re

import marks

HERE = pathlib.Path(__file__).parent


def sized(s, w):
    return re.sub(r"<svg ", f'<svg width="{w}" ', s, count=1)


rows = []
for k in "abcd":
    ic = marks.ICONS[k]()
    small = "".join(f'<span style="display:inline-block;margin-right:14px">{sized(ic, px)}</span>' for px in (16, 24, 32, 48, 64))
    dark = "".join(f'<span style="display:inline-block;margin-right:14px">{sized(ic, px)}</span>' for px in (16, 32, 64))
    rows.append(f'<div style="display:flex;gap:30px;align-items:center;background:#fff;padding:20px">{sized(ic, 220)}'
                f'<div>{small}<div style="background:#1b1c20;padding:10px;margin-top:10px">{dark}</div></div>'
                f'<div style="width:520px">{sized(marks.LOCKUPS[k](), 520)}</div></div>')
html = f'<!doctype html><html><body style="margin:0;padding:20px;background:#ddd;display:grid;gap:14px">{"".join(rows)}</body></html>'
(HERE / "_marks.html").write_text(html, encoding="utf-8")
print("ok")
