"""Brand surfaces around the app: the Markdown-to-PDF print style, installer art, GitHub images, the terminal.
    python art.py   then   node capture.mjs build/jobs/art.json   then   python art.py pack   (BMPs, print PDF)
"""
from __future__ import annotations

import json
import re
import sys

import pdfdoc
from icons import ICONS
from logo_files import symbol
from ps import ROOT, Manifest, write
from screens import fonts_css, frame_svg, ic, th

M = Manifest("art")
JOBS = []


def lockup(dark=False, width=None):
    s = (ROOT / f"logo/pagesplice-cards{'-dark' if dark else ''}.svg").read_text(encoding="utf-8")
    s = re.sub(r'\swidth="[\d.]+"', f' width="{width}"' if width else "", s, count=1)
    return re.sub(r'\sheight="[\d.]+"', "", s, count=1)


def endorse(px=16, color="var(--color-muted)", dark=False):
    return (f'<span style="display:inline-flex;align-items:center;gap:8px;font:500 {px}px var(--font-display);color:{color}">'
            f'<svg viewBox="0 0 64 64" width="{px * 1.1:.0f}" height="{px * 1.1:.0f}">{chartaab()}</svg>A Chartaab product</span>')


def chartaab():
    s = (ROOT.parent.parent / "Chartaab" / "brand" / "logo" / "chartaab-symbol-plain.svg").read_text(encoding="utf-8")
    body = re.sub(r"<title>.*?</title>", "", s.split(">", 1)[1].rsplit("</svg>", 1)[0])
    return f'<g transform="scale(.125)">{body}</g>'


def page(name, inner, w, h, theme="light", extra_css="", scale=2):
    html = (f'<!doctype html><html data-theme="{theme}"><head><meta charset="utf-8"><title>{name}</title>'
            f'<link rel="stylesheet" href="../../tokens/tokens.css"><link rel="stylesheet" href="../../ui/pagesplice.css">'
            f'<style>{fonts_css()}{pdfdoc.PAGE_CSS}html,body{{margin:0;background:#fff}}#frame{{width:{w}px;height:{h}px;overflow:hidden;position:relative;'
            f'font-family:var(--font-ui);color:var(--color-text);background:var(--color-bg)}}{extra_css}</style></head>'
            f'<body><div id="frame">{inner}</div><script>document.fonts.ready.then(()=>document.body.dataset.ready=1)</script></body></html>')
    write(f"art/html/{name}.html", html)
    return f"art/html/{name}.html"


# ---------------------------------------------------------------- print: the Markdown-to-PDF style

PRINT_CSS = """
@page{size:A4;margin:0}
.sheet{width:794px;height:1123px;padding:64px 64px 85px;box-sizing:border-box;position:relative;background:#fff;color:#16171B;font:400 14px/1.6 'IBM Plex Sans',sans-serif;page-break-after:always}
.sheet h1{font:600 37px/1.15 Alexandria,sans-serif;margin:0 0 6px;letter-spacing:-.01em}
.sheet .sub{color:#62646C;font-size:13px;margin:0 0 26px;display:flex;gap:10px;align-items:center}
.sheet .sub i{display:inline-block;width:22px;height:4px;background:#FF5B23;border-radius:2px}
.sheet h2{font:600 23px/1.2 Alexandria,sans-serif;margin:28px 0 10px}
.sheet h3{font:600 17px/1.3 'IBM Plex Sans',sans-serif;margin:22px 0 6px}
.sheet p{margin:0 0 12px;max-width:62ch}
.sheet a{color:#B83A0C;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:2px}
.sheet ul{margin:0 0 12px;padding-left:20px}.sheet li{margin:0 0 4px}
.sheet li::marker{color:#FF5B23}
.sheet table{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 16px;font-variant-numeric:tabular-nums}
.sheet th{text-align:left;font-weight:600;border-bottom:1.5px solid #16171B;padding:6px 8px 6px 0}
.sheet td{border-bottom:1px solid #E4E4E8;padding:6px 8px 6px 0}
.sheet pre{background:#F4F4F6;border-radius:6px;padding:12px 14px;font:400 12.5px/1.55 'IBM Plex Mono',monospace;margin:0 0 14px;white-space:pre-wrap}
.sheet code{font:400 12.5px 'IBM Plex Mono',monospace;background:#F4F4F6;padding:1px 4px;border-radius:3px}
.sheet blockquote{margin:0 0 14px;padding:2px 0 2px 16px;border-left:3px solid #FF5B23;color:#3A3C44}
.sheet hr{border:0;border-top:1px solid #E4E4E8;margin:20px 0}
.sheet .foot{position:absolute;left:64px;right:64px;bottom:40px;display:flex;justify-content:space-between;font-size:10.5px;color:#62646C;border-top:1px solid #E4E4E8;padding-top:10px}
.sheet .foot b{font-weight:500;color:#16171B}
"""


def print_sample():
    p1 = ('<div class="sheet"><h1>Survey review</h1><p class="sub"><i></i>Notes from the meeting on 26 November 2026</p>'
          '<p>The team went through the autumn field survey before it goes to the council. These notes list what changed and what still needs a decision.</p>'
          '<h2>What changed</h2><ul><li>The site forms from Appendix B now sit after the results, so each reading has its form next to it.</li>'
          '<li>A one-page summary was added after the contents page.</li><li>Districts 4 and 7 are reported as one group, as the meters cannot tell them apart.</li></ul>'
          '<h2>Readings that need a second look</h2><table><thead><tr><th>Site</th><th>District</th><th>Before</th><th>After</th><th>Note</th></tr></thead>'
          '<tbody><tr><td>S-19</td><td>4</td><td>151</td><td>127</td><td>Leak repaired on 24 September</td></tr><tr><td>S-23</td><td>4</td><td>150</td><td>126</td><td>Second meter in the basement</td></tr>'
          '<tr><td>S-38</td><td>7</td><td>131</td><td>120</td><td>Two readings missing in week 3</td></tr></tbody></table>'
          '<blockquote>If a site has fewer than seven readings on either side of 20 September, leave it out and say so in the method.</blockquote>'
          '<h3>Rebuilding the report</h3><p>Put the forms back in order and export a text copy for the archive:</p>'
          '<pre>pagesplice pages insert survey.pdf --from appendix-b.pdf --pages 1-18 --after 5 -o survey-full.pdf\npagesplice convert survey-full.pdf</pre>'
          '<p>The Markdown copy keeps a marker for every page, so a quote can be traced back to its page. See the <a>conversion notes</a> for what it leaves out.</p>'
          '<div class="foot"><span><b>Survey review</b></span><span>1 of 2</span></div></div>')
    p2 = ('<div class="sheet"><h2 style="margin-top:0">Decisions</h2><ul><li>Send the report to the council on 3 December.</li><li>Keep the night supply in Districts 4 and 7 through the winter, and read the meters again in February.</li></ul>'
          '<h2>Open questions</h2><p>Should the hospitals be added next time? They use a fifth of the water in District 2, so leaving them out understates the change there.</p>'
          '<hr><p style="color:#62646C;font-size:12.5px">Made from <code>review.md</code> with PageSplice. Headings in Alexandria, text in IBM Plex Sans, code in IBM Plex Mono.</p>'
          '<div class="foot"><span><b>Survey review</b></span><span>2 of 2</span></div></div>')
    html = (f'<!doctype html><html><head><meta charset="utf-8"><title>Print sample</title><style>{fonts_css().replace("../../fonts-src/", "../fonts-src/")}html,body{{margin:0;background:#E6E7EA}}{PRINT_CSS}'
            f'#frame{{display:flex;gap:24px;padding:24px}}@media print{{html,body{{background:#fff}}#frame{{display:block;padding:0}}}}</style></head>'
            f'<body><div id="frame">{p1}{p2}</div><script>document.fonts.ready.then(()=>document.body.dataset.ready=1)</script></body></html>')
    write("print/markdown-print-sample.html", html)
    JOBS.append(dict(html="print/markdown-print-sample.html", png="print/markdown-print-sample.png", sel="#frame", scale=1.5))
    M.add("print", "print/markdown-print-sample.png", "print-sample", "Markdown to PDF, the print style", "Two A4 pages: Alexandria headings, IBM Plex Sans text, Plex Mono code, orange list marks and quote rule, a footer with the title and page count.", ["print"])
    M.add("print", "print/markdown-print-sample.pdf", "print-sample-pdf", "Markdown to PDF, sample PDF", "The same two pages as a real A4 PDF, printed by Chrome.", ["print", "pdf"])


# ---------------------------------------------------------------- installers

def dmg():
    inner = (f'<div style="position:absolute;inset:0;background:linear-gradient(180deg,#FFFFFF,#F1F1F4)"></div>'
             f'<div style="position:absolute;left:28px;top:24px">{lockup(width=150)}</div>'
             f'<div style="position:absolute;right:28px;top:30px">{endorse(12)}</div>'
             # the arrow: a paste slot laid on its side, from the app to Applications
             f'<div style="position:absolute;left:262px;top:196px;width:136px;height:4px;background:#FF5B23;border-radius:2px"></div>'
             f'<span style="position:absolute;left:257px;top:193px;width:10px;height:10px;border-radius:50%;box-shadow:inset 0 0 0 3px #FF5B23;background:#fff"></span>'
             f'<svg style="position:absolute;left:390px;top:186px" width="24" height="24" viewBox="0 0 24 24"><path d="M6 4l10 8-10 8" fill="none" stroke="#FF5B23" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
             f'<p style="position:absolute;left:0;right:0;bottom:34px;text-align:center;margin:0;font:500 14px var(--font-ui);color:#62646C">Drag PageSplice to Applications</p>')
    for s in (1, 2):
        JOBS.append(dict(html=page("dmg-background", inner, 660, 400), png=f"installer/macos/dmg-background{'@2x' if s == 2 else ''}.png", sel="#frame", scale=s))
    M.add("installer", "installer/macos/dmg-background@2x.png", "dmg-background", "macOS disk image background", "660 x 400 (and @2x). App icon at x 180, y 198; Applications at x 480, y 198: the orange slot runs between them.", ["installer", "macos"])
    # Windows: NSIS header 150x57 and sidebar 164x314; WiX banner 493x58 and dialog 493x312
    sym = lambda px, small=False: f'<svg viewBox="0 0 64 64" width="{px}" height="{px}">{symbol(64, small=small)}</svg>'
    nsis_h = f'<div style="position:absolute;right:10px;top:8px">{sym(40)}</div>'
    nsis_s = (f'<div style="position:absolute;inset:0;background:#16171B"></div><div style="position:absolute;left:0;top:0;width:88px;height:314px;background:#FF5B23"></div>'
              f'<div style="position:absolute;left:24px;top:40px">{sym(52)}</div>'
              f'<div style="position:absolute;left:18px;bottom:24px;font:600 15px/1.2 var(--font-display);color:#fff;width:130px;padding-left:80px;transform:translateX(-62px)"></div>')
    wix_b = f'<div style="position:absolute;right:12px;top:9px">{sym(40)}</div>'
    wix_d = (f'<div style="position:absolute;left:0;top:0;width:164px;height:312px;background:#16171B"></div><div style="position:absolute;left:0;top:0;width:86px;height:312px;background:#FF5B23"></div>'
             f'<div style="position:absolute;left:24px;top:36px">{sym(56)}</div>')
    for name, inner_, w, h in (("nsis-header", nsis_h, 150, 57), ("nsis-sidebar", nsis_s, 164, 314), ("wix-banner", wix_b, 493, 58), ("wix-dialog", wix_d, 493, 312)):
        JOBS.append(dict(html=page(name, inner_, w, h), png=f"installer/windows/{name}.png", sel="#frame", scale=1))
        M.add("installer", f"installer/windows/{name}.bmp", name, {"nsis-header": "NSIS header", "nsis-sidebar": "NSIS sidebar", "wix-banner": "WiX banner", "wix-dialog": "WiX dialog"}[name],
              f"{w} x {h} BMP, the size the installer expects.", ["installer", "windows"])


# ---------------------------------------------------------------- GitHub

def github():
    col = (f'<div style="display:flex;flex-direction:column;align-items:center;gap:0;transform:scale(1.25);transform-origin:50% 0">{th(4, label="4")}'
           f'<div class="ps-slot"><span class="bar"></span><span class="chip">+2</span><span class="lab">From Appendix B</span></div>{th(5, sel=True, label="5")}</div>')
    social = (f'<div style="position:absolute;inset:0;background:#FFFFFF"></div>'
              f'<div style="position:absolute;left:84px;top:150px;display:flex;flex-direction:column;gap:30px;width:640px">{lockup(width=480)}'
              f'<p style="margin:0;font:400 28px/1.4 var(--font-ui);color:#3A3C44;max-width:30ch">Read, rearrange and convert PDFs on your own computer. Desktop app, command line and tools for AI agents.</p>'
              f'{endorse(20)}</div>'
              f'<div style="position:absolute;right:0;top:0;bottom:0;width:430px;background:#F4F4F6;border-left:1px solid #E4E4E8;display:flex;justify-content:center;padding-top:40px">{col}</div>')
    JOBS.append(dict(html=page("github-social", social, 1280, 640), png="github/social-preview.png", sel="#frame", scale=1))
    M.add("github", "github/social-preview.png", "social-preview", "GitHub social preview", "1280 x 640: Settings, Social preview. The lockup, one line on what it does, and the paste slot.", ["github"])
    for theme in ("light", "dark"):
        bg = "#FFFFFF" if theme == "light" else "#0D1117"
        txt = "#3A3C44" if theme == "light" else "#C9D1D9"
        head = (f'<div style="position:absolute;inset:0;background:{bg}"></div><div style="position:absolute;left:0;top:0;bottom:0;display:flex;align-items:center;gap:40px;padding-left:8px">'
                f'{lockup(theme == "dark", 420)}<p style="margin:0;font:400 22px/1.45 var(--font-ui);color:{txt};max-width:34ch">A local PDF workspace. Read, rearrange and convert PDFs, from the app, the command line or an AI agent.</p></div>')
        JOBS.append(dict(html=page(f"readme-{theme}", head, 1600, 300, theme), png=f"github/readme-header-{theme}.png", sel="#frame", scale=1))
        M.add("github", f"github/readme-header-{theme}.png", f"readme-{theme}", f"README header, {theme}", "1600 x 300. Use both in a <picture> with prefers-color-scheme.", ["github"])


def terminal():
    t = ('<div class="term" style="font:400 15px/1.6 var(--font-mono);background:#16171B;color:#E7E8EC;height:100%;display:flex;flex-direction:column">'
         f'<div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:#202127;color:#A4A6AD;font:500 13px var(--font-ui)">'
         f'<svg viewBox="0 0 64 64" width="16" height="16">{symbol(64, small=True)}</svg>pagesplice<span style="margin-left:auto">~/survey</span></div>'
         '<pre style="margin:0;padding:18px 22px;font:inherit;white-space:pre-wrap">'
         '<span style="color:#7D808A">~/survey $</span> pagesplice pages insert survey.pdf --from appendix.pdf --pages 1-18 --after 5 -o full.pdf\n'
         '<b style="color:#86E0AA">Saved PDF</b>\n  full.pdf\n49 pages · 41 ms\n<span style="color:#FFCF66">Note:</span> <span style="color:#A4A6AD">Document-level bookmarks, tags, forms, encryption and signatures are not guaranteed to survive page import.</span>\n'
         '<span style="color:#7D808A">~/survey $</span> pagesplice convert full.pdf\n<b style="color:#86E0AA">Saved Markdown</b>\n  full.md\n49 pages · pdf_oxide · 380 ms\n'
         '<span style="color:#7D808A">~/survey $</span> pagesplice info locked.pdf\n<b style="color:#FF9AA1">PASSWORD_REQUIRED</b> <span style="color:#A4A6AD">This PDF is locked. Pass --password-file with a file that holds its password.</span>\n'
         '<span style="color:#7D808A">~/survey $</span> <span style="display:inline-block;width:9px;height:18px;background:#FF8A5E;vertical-align:-4px"></span></pre></div>')
    JOBS.append(dict(html=page("terminal", t, 1100, 520), png="cli/terminal.png", sel="#frame", scale=2))
    M.add("cli", "cli/terminal.png", "terminal", "The command line", "Proposed output colours: green for saved, yellow 'Note:', red for the error code, the rest in the terminal's own colours.", ["cli"])


def pack():
    from PIL import Image
    for name in ("nsis-header", "nsis-sidebar", "wix-banner", "wix-dialog"):
        Image.open(ROOT / f"installer/windows/{name}.png").convert("RGB").save(ROOT / f"installer/windows/{name}.bmp")
    print("BMPs written")


def print_pdf():
    """The sample as a real A4 PDF, from Chrome."""
    import subprocess
    js = ROOT / "build" / "_printpdf.mjs"
    js.write_text("""import { createRequire } from "node:module";import { pathToFileURL } from "node:url";
const require = createRequire(process.env.KS_PLAYWRIGHT_FROM ?? "C:/Users/AriaA/Desktop/All/Other/Work/Kareone/UI-UX/Archive/Pendar/ui/package.json");
const { chromium } = require("playwright");const b = await chromium.launch({ headless: true, channel: "chrome" });const p = await b.newPage();
await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForSelector("body[data-ready]");
await p.pdf({ path: process.argv[3], width: "210mm", height: "297mm", printBackground: true, preferCSSPageSize: true });await b.close();""", encoding="utf-8")
    subprocess.run(["node", str(js), str(ROOT / "print/markdown-print-sample.html"), str(ROOT / "print/markdown-print-sample.pdf")], check=True)
    print("print PDF written")


def main():
    print_sample()
    dmg()
    github()
    terminal()
    write("build/jobs/art.json", json.dumps(JOBS, indent=0))
    M.save()


if __name__ == "__main__":
    if "pack" in sys.argv:
        pack()
        print_pdf()
    else:
        main()
