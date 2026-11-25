"""Contact sheets for checking the kit by eye: python check.py logo|icons -> build/_check/<name>.html"""
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent
OUT = HERE / "_check"


def rel(p):
    return "../../" + p


def logo():
    items = [("logo/pagesplice-cards.png", "#fff"), ("logo/pagesplice-cards-dark.png", "#121316"), ("logo/pagesplice-cards-mono.png", "#fff"),
             ("logo/pagesplice-cards-mono-white.png", "#FF5B23"), ("logo/pagesplice-wordmark-ink.png", "#fff"), ("logo/pagesplice-wordmark-white.png", "#121316"),
             ("logo/pagesplice-horizontal.png", "#fff"), ("logo/pagesplice-horizontal-white.png", "#121316"), ("logo/pagesplice-endorsed.png", "#fff"),
             ("logo/pagesplice-endorsed-dark.png", "#121316"), ("logo/pagesplice-clear-space.png", "#fff"), ("logo/pagesplice-anatomy.png", "#fff")]
    cells = "".join(f'<div style="background:{bg};padding:24px;display:flex;align-items:center;justify-content:center"><img src="{rel(p)}" style="max-width:100%;max-height:260px"></div>' for p, bg in items)
    syms = "".join(f'<div style="background:{bg};padding:16px;display:flex;align-items:center;justify-content:center"><img src="{rel("logo/pagesplice-" + s + ".png")}" style="width:160px"></div>'
                   for s, bg in [("symbol", "#fff"), ("symbol-dark", "#121316"), ("symbol-small", "#fff"), ("symbol-flat", "#fff"), ("symbol-mono", "#fff")])
    sizes = "".join(f'<img src="{rel(f"app-icon/src/symbol-{px}.png")}" style="width:{px}px;height:{px}px;image-rendering:pixelated">' for px in (16, 20, 24, 30, 32, 44, 48, 64))
    mac = "".join(f'<img src="{rel(f"app-icon/src/macos-{px}.png")}" style="width:{px}px">' for px in (16, 32, 64, 128, 256))
    html = (f'<!doctype html><body style="margin:0;padding:20px;background:#ccc;font:13px system-ui">'
            f'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">{cells}</div>'
            f'<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-top:10px">{syms}</div>'
            f'<div style="display:flex;gap:16px;align-items:flex-end;background:#fff;padding:16px;margin-top:10px">{sizes}</div>'
            f'<div style="display:flex;gap:16px;align-items:flex-end;background:#1b1c20;padding:16px">{sizes}</div>'
            f'<div style="display:flex;gap:16px;align-items:flex-end;background:linear-gradient(#5a6b8c,#a9b3c9);padding:16px">{mac}</div></body>')
    return html


if __name__ == "__main__":
    name = sys.argv[1]
    OUT.mkdir(exist_ok=True)
    (OUT / f"{name}.html").write_text(globals()[name](), encoding="utf-8")
    print(OUT / f"{name}.html")
