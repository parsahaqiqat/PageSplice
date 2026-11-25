"""The redesigned desktop screens, built from ui/pagesplice.css on the tokens.
    python screens.py   -> screens/html/<name>.html  (+ build/jobs/screens.json for capture.mjs)
Every screen is the default window, 1320 x 860 (the macOS title bar included), unless it says otherwise.
"""
from __future__ import annotations

import json

import pdfdoc
from icons import ICONS
from logo_files import symbol
from ps import ROOT, write

W, H = 1320, 860


def ic(name, cls="ps-i"):
    return (f'<svg class="{cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
            f'stroke-linejoin="round" aria-hidden="true">{ICONS[name][1]}</svg>')


def sym(px, theme="light", small=False):
    s = symbol(64, "dark" if theme == "dark" else "color", small=small)
    return f'<svg viewBox="0 0 64 64" width="{px}" height="{px}" aria-hidden="true">{s}</svg>'


def btn(icon=None, label=None, cls="", extra=""):
    inner = (ic(icon) if icon else "") + (f"<span>{label}</span>" if label else "")
    c = "ps-btn" + (" icon" if icon and not label else "") + (f" {cls}" if cls else "")
    return f'<span class="{c}"{extra}>{inner}</span>'


SEP = '<span class="ps-sep"></span>'


# ---------------------------------------------------------------- chrome

def tabs(active="Field survey.pdf", docs=(("Field survey.pdf", True), ("Appendix B.pdf", False)), home=False, theme="light"):
    t = []
    for name, dirty in docs:
        on = " on" if name == active and not home else ""
        t.append(f'<span class="ps-tab{on}">{ic("file", "ps-i sm")}<span class="name">{name}</span>'
                 f'{"<span class=ps-dot title=\"Unsaved changes\"></span>" if dirty else ""}<span class="x">{ic("close")}</span></span>')
    return (f'<div class="ps-tabs"><span class="ps-home{" on" if home else ""}" title="Home">{sym(20, theme)}</span>{"".join(t)}'
            f'<span class="ps-btn icon" title="Open PDF">{ic("add")}</span>'
            f'<span class="end">{btn("settings", extra=" title=Settings")}{btn("help", extra=" title=Help")}</span></div>')


def toolbar(state="default", narrow=False):
    L = (lambda s: None) if narrow else (lambda s: s)
    hl_on = state == "highlight"
    find_on, ask_on = state == "find", state == "ask"
    return ('<div class="ps-toolbar">'
            + btn("sidebar-left", cls="on", extra=' aria-pressed="true" title="Thumbnails"') + SEP
            + btn("undo", extra=' title="Undo"') + btn("redo", extra=' title="Redo"') + SEP
            + btn("copy", L("Copy")) + f'<span class="ps-btn">{ic("paste")}{"" if narrow else "<span>Paste</span>"}<span class="ps-count">2</span></span>'
            + btn("move", L("Move")) + btn("delete", extra=' title="Delete pages"') + SEP
            + btn("highlight", L("Highlight"), "on" if hl_on else "") + btn("image", extra=' title="Add image"')
            + '<span class="grow"></span>'
            + f'<span class="ps-pager">{btn("chevron-left")}<span class="num">3</span><span class="of">of 31</span>{btn("chevron-right")}</span>' + SEP
            + f'<span class="ps-zoom">{btn("zoom-out")}<span class="v">100%</span>{btn("zoom-in")}</span>'
            + (btn("fit-width", "Fit width", extra=' title="Zoom to fit"') if not narrow else btn("fit-width")) + btn("layout-one-scroll", extra=' title="Layout"')
            + '<span class="grow"></span>'
            + btn("search", cls="on" if find_on else "", extra=' title="Find"') + btn("chat", L("Ask PDF"), "on" if ask_on else "") + btn("focus", extra=' title="Pages only"') + SEP
            + f'<span class="ps-btn primary">{ic("download")}<span>Save as…</span></span>' + btn("more", extra=' title="More"')
            + "</div>")


def frame_svg(w=122, h=168.4, c=13, sw=3):
    d = f"M{sw / 2} {sw / 2}H{w - c}L{w - sw / 2} {c}V{h - sw / 2}H{sw / 2}Z"
    return f'<svg class="frame" viewBox="0 0 {w} {h}" width="{w}" height="{h}" aria-hidden="true" style="top:1px"><path d="{d}" fill="none" stroke="var(--color-selection)" stroke-width="{sw}" stroke-linejoin="round"/></svg>'


def th(n, sel=False, current=False, drag=False, label=None):
    cls = "ps-th" + (" sel" if sel else "") + (" current" if current else "") + (" drag" if drag else "")
    return (f'<div class="{cls}"><div class="paper">{pdfdoc.thumb(n)}</div>{frame_svg() if sel else ""}'
            f'<span class="n">{label or n}</span></div>')


def slot(label="From Appendix B", count="+2", idle=False):
    if idle:
        return f'<div class="ps-slot idle"><span class="bar"></span><span class="lab" style="grid-column:1/-1;color:var(--color-muted);font-weight:500">{label}</span></div>'
    return f'<div class="ps-slot"><span class="bar"></span><span class="chip">{count}</span><span class="lab">{label}</span></div>'


def thumbs(items, total=31):
    return (f'<aside class="ps-thumbs" aria-label="Page thumbnails"><div class="ps-thumbs-head"><span>Pages</span><span>{total}</span></div>'
            f'<div class="ps-thumbs-list">{"".join(items)}</div></aside>')


def desk(n, mode="", zoom=1.0, extra=""):
    w, h = 595 * zoom, 842 * zoom
    return (f'<main class="ps-desk"><div class="ps-page" style="width:{w:.0f}px;height:{h:.0f}px"><div style="transform:scale({zoom});transform-origin:0 0">'
            f'{pdfdoc.page(n, mode)}</div></div>{extra}</main>')


def status(items, right=True):
    s = "".join(f"<span>{x}</span>" for x in items)
    r = f'<span class="grow"></span><span>{ic("shield")}On your device</span>' if right else ""
    return f'<footer class="ps-status">{s}{r}</footer>'


UNSAVED = f'<span class="ps-dot"></span><b>Unsaved changes</b>'


def window(name, body, theme="light", title="Field survey.pdf — PageSplice", w=W, h=H, overlay=""):
    return dict(name=name, theme=theme, w=w, h=h, html=(
        f'<div class="ps-window" style="width:{w}px;height:{h}px"><div class="ps-os"><span class="lights"><i></i><i></i><i></i></span><span class="t">{title}</span></div>'
        f'<div style="position:relative;min-height:0;display:grid">{body}{overlay}</div></div>'))


def app(*parts):
    return f'<div class="ps-app">{"".join(parts)}</div>'


# ---------------------------------------------------------------- screens

def workspace(theme="light"):
    items = [th(3, sel=True, current=True), th(4, sel=True), slot(), th(5), th(6)]
    body = app(tabs(theme=theme), toolbar(), f'<div class="ps-body">{thumbs(items)}{desk(3)}</div>',
               status([UNSAVED, "<b>2</b> pages selected", "2 pages copied from Appendix B. Paste lands before page 5"]))
    return window(f"workspace-{theme}", body, theme, "Field survey.pdf — Unsaved — PageSplice")


def drag():
    ghost = (f'<div style="position:absolute;left:140px;top:420px;z-index:30;pointer-events:none">'
             f'<div style="position:relative;width:86px;height:118px">'
             f'<div style="position:absolute;left:8px;top:-6px;width:78px;height:110px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.15)"></div>'
             f'<div style="position:absolute;left:0;top:0;width:78px;height:110px;background:#fff;overflow:hidden;box-shadow:0 0 0 2px var(--color-selection),0 14px 28px -10px rgba(0,0,0,.45)">'
             f'<div style="width:595px;transform:scale(.1311);transform-origin:0 0">{pdfdoc.page(3)}</div></div>'
             f'<span style="position:absolute;right:-14px;top:-10px;height:22px;padding:0 8px;background:var(--color-card-ink);color:#fff;font:700 12px/22px var(--font-ui);clip-path:polygon(0 0,calc(100% - 6px) 0,100% 6px,100% 100%,0 100%)">2 pages</span>'
             f'</div><svg viewBox="0 0 24 24" width="22" height="22" style="position:absolute;left:-8px;top:-10px"><path d="M5 3l14 8-6 1.5L10 19z" fill="#16171B" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg></div>')
    items = [th(3, drag=True, label="3"), th(4, drag=True, label="4"), th(5), slot("Move 2 pages here", "2"), th(6)]
    body = app(tabs(), toolbar(), f'<div class="ps-body">{thumbs(items)}{desk(3)}</div>',
               status([UNSAVED, "Moving <b>2</b> pages. Drop between thumbnails, or press Esc to cancel"]))
    return window("workspace-drag", body, "light", "Field survey.pdf — Unsaved — PageSplice", overlay=ghost)


def ask():
    cite = lambda p: f'<span style="display:inline-flex;align-items:center;gap:3px;height:20px;padding:0 6px;border-radius:5px;background:var(--color-accent-soft);color:var(--color-link);font:600 11.5px/1 var(--font-ui)">{ic("file", "ps-i sm")}p. {p}</span>'
    msg_you = lambda t: f'<div style="align-self:flex-end;max-width:86%;background:var(--color-raised);border-radius:12px 12px 2px 12px;padding:9px 12px;font-size:14px;line-height:1.45">{t}</div>'
    proposal = (f'<div style="border:1px solid var(--color-line);border-radius:10px;overflow:hidden;background:var(--color-bg)">'
                f'<div style="display:flex;gap:12px;padding:12px">'
                f'<div style="width:72px;height:102px;flex:none;box-shadow:0 0 0 1px var(--color-page-edge),0 2px 6px rgba(0,0,0,.12);overflow:hidden;background:#fff">'
                f'<div style="width:595px;transform:scale(.121);transform-origin:0 0">{pdfdoc.page("sum")}</div></div>'
                f'<div style="display:flex;flex-direction:column;gap:6px;min-width:0"><b style="font-size:14px">1 new page</b>'
                f'<span class="ps-muted" style="font-size:12px;line-height:1.4">Summary of findings, written from pages 2, 3 and 5.</span>'
                f'<span class="ps-field ps-select" style="height:28px;font-size:12.5px;margin-top:2px"><span>After page 2</span>{ic("chevron-down", "ps-i sm")}</span></div></div>'
                f'<div style="display:flex;gap:8px;justify-content:flex-end;padding:10px 12px;border-top:1px solid var(--color-line);background:var(--color-surface)">'
                f'<span class="ps-btn outline">Read it first</span><span class="ps-btn primary">{ic("add")}<span>Add page</span></span></div></div>')
    panel = (f'<aside class="ps-panel" aria-label="Ask PDF"><div class="ps-panel-head"><h2>{ic("chat")}Ask PDF</h2>'
             f'<span class="ps-btn" style="font-weight:500;color:var(--color-muted)">Water use questions{ic("chevron-down", "ps-i sm")}</span>'
             f'{btn("chat-new", extra=" title=New chat")}{btn("close", extra=" title=Close")}</div>'
             f'<div class="ps-panel-body" style="gap:14px">'
             + msg_you("Which districts used less water after the schedule changed?")
             + f'<div style="font-size:14px;line-height:1.55"><p style="margin:0 0 8px">All seven did. The biggest drops were in <b>District 4</b> (−14%) and <b>District 7</b> (−11%), the two on the new night supply {cite(3)}. District 2 changed least, −3% {cite(3)}.</p>'
             + f'<p style="margin:0;color:var(--color-muted);font-size:12.5px">Site figures are on {cite(5)}</p></div>'
             + msg_you("Add a one-page summary after page 2.")
             + f'<div style="font-size:14px;line-height:1.55">Here is a summary page. Check it, then add it.</div>' + proposal
             + '</div>'
             f'<div style="padding:10px 12px 12px;border-top:1px solid var(--color-line);display:flex;flex-direction:column;gap:8px">'
             f'<div style="display:flex;justify-content:space-between;align-items:center"><span class="ps-seg"><span class="on">Whole PDF</span><span>Selected pages (2)</span></span>'
             f'<span class="ps-btn" style="height:24px;font-size:12px;color:var(--color-muted)">{ic("server", "ps-i sm")}Anthropic</span></div>'
             f'<div style="border:1px solid var(--color-line);border-radius:10px;padding:10px 10px 10px 12px;display:flex;align-items:flex-end;gap:8px;background:var(--color-bg)">'
             f'<span class="ps-muted" style="flex:1;font-size:14px;min-height:40px">Ask about Field survey.pdf…</span>'
             f'<span style="width:30px;height:30px;display:flex;align-items:center;justify-content:center;background:var(--color-faint);color:#fff;border-radius:7px">{ic("send", "ps-i sm")}</span></div>'
             f'<span class="ps-muted" style="font-size:11px">Send shares this PDF (31 pages, with unsaved changes) with Anthropic.</span></div></aside>')
    items = [th(2), th(3, current=True), th(4), th(5)]
    body = app(tabs(), toolbar("ask"), f'<div class="ps-body panel">{thumbs(items)}{desk(3, zoom=.92)}{panel}</div>',
               status([UNSAVED, "Page 3 of 31"]))
    return window("workspace-ask", body, "light", "Field survey.pdf — Unsaved — PageSplice")


def find():
    res = lambda p, k, snip, on=False: (f'<div style="padding:9px 10px;border-radius:8px;{"background:var(--color-accent-soft);" if on else ""}display:flex;flex-direction:column;gap:3px">'
                                        f'<div style="display:flex;justify-content:space-between;font-size:12px;font-weight:600"><span>Page {p}</span><span class="ps-muted" style="font-weight:500">{k}</span></div>'
                                        f'<div style="font-size:13px;line-height:1.45;color:var(--color-muted)">{snip}</div></div>')
    mk = lambda t: f'<mark style="background:#2F6FDB2E;color:var(--color-text);border-radius:2px;padding:0 1px">{t}</mark>'
    panel = (f'<aside class="ps-panel" aria-label="Find"><div class="ps-panel-head"><h2>{ic("search")}Find</h2>{btn("close", extra=" title=Close")}</div>'
             f'<div class="ps-panel-body">'
             f'<span class="ps-field focus">{ic("search", "ps-i sm")}<span style="flex:1">pumping schedule</span><span class="ps-muted" style="font-size:12px">1 of 6</span></span>'
             f'<div style="display:flex;justify-content:space-between;align-items:center"><span class="ps-muted" style="font-size:12px">6 matches on 3 pages</span>'
             f'<span style="display:flex">{btn("chevron-up", extra=" title=Previous")}{btn("chevron-down", extra=" title=Next")}</span></div>'
             + res(3, "2 matches", f"…once the new {mk('pumping schedule')} began on 20 September.", True)
             + res(6, "3 matches", f"…readings on each side of the {mk('pumping schedule')} change, kept only if…")
             + res(12, "1 match", f"…the city published the {mk('pumping schedule')} on 2 September…")
             + '</div></aside>')
    items = [th(2), th(3, current=True), th(4), th(5)]
    body = app(tabs(), toolbar("find"), f'<div class="ps-body panel">{thumbs(items)}{desk(3, "find", .92)}{panel}</div>', status([UNSAVED, "Page 3 of 31"]))
    return window("workspace-find", body, "light", "Field survey.pdf — Unsaved — PageSplice")


def highlight():
    hl = (f'<div style="display:flex;align-items:center;gap:10px;height:40px;padding:0 12px;background:var(--color-accent-soft);border-bottom:1px solid var(--color-line);font-size:13px">'
          f'{ic("highlight", "ps-i sm")}<span>Drag across text to highlight it. Highlights print and are saved into the new PDF.</span><span class="grow" style="flex:1"></span>'
          f'<span class="ps-swatches" role="radiogroup" aria-label="Highlight colour"><i class="on" style="background:#FFD840"></i><i style="background:#5BD28B"></i><i style="background:#5AAEFF"></i><i style="background:#FF84B3"></i><i style="background:#B48EFF"></i></span>'
          f'<span class="ps-btn outline">Done</span></div>')
    items = [th(2), th(3, current=True), th(4), th(5)]
    body = (f'<div class="ps-app" style="grid-template-rows:auto auto auto minmax(0,1fr) auto">{tabs()}{toolbar("highlight")}{hl}'
            f'<div class="ps-body">{thumbs(items)}{desk(3, "highlight")}</div>{status([UNSAVED, "Highlighting in yellow. Press Esc when you are done"])}</div>')
    return window("workspace-highlight", body, "light", "Field survey.pdf — Unsaved — PageSplice")


def home(theme="light"):
    rec = [("Field survey.pdf", "~/Documents/Survey", "Today, 14:20", "31 pages", 1), ("Appendix B.pdf", "~/Documents/Survey", "Today, 14:12", "18 pages", "b1"),
           ("Board pack, November.pdf", "~/Downloads", "Yesterday", "64 pages", 2), ("Lease, signed.pdf", "~/Documents/Office", "21 Nov", "12 pages", 6)]
    rows = "".join(f'<div style="display:flex;gap:12px;align-items:center;padding:8px 10px;border-radius:8px;{"background:var(--color-raised);" if i == 0 else ""}">'
                   f'<div style="width:36px;height:51px;flex:none;background:#fff;box-shadow:0 0 0 1px var(--color-page-edge);overflow:hidden"><div style="width:595px;transform:scale(.0605);transform-origin:0 0">{pdfdoc.page(p)}</div></div>'
                   f'<div style="min-width:0;display:flex;flex-direction:column;gap:2px"><b style="font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{n}</b>'
                   f'<span class="ps-muted" style="font-size:12px">{when} · {pages}</span><span class="ps-mono ps-muted" style="font-size:11px">{folder}</span></div></div>'
                   for i, (n, folder, when, pages, p) in enumerate(rec))
    card = lambda icn, t, sub: (f'<div style="display:flex;gap:12px;align-items:flex-start;padding:16px;border:1px solid var(--color-line);border-radius:10px;background:var(--color-surface)">'
                                f'<span style="width:36px;height:36px;border-radius:8px;background:var(--color-raised);display:flex;align-items:center;justify-content:center;flex:none">{ic(icn)}</span>'
                                f'<span style="display:flex;flex-direction:column;gap:3px"><b style="font-weight:600;font-size:14px">{t}</b><span class="ps-muted" style="font-size:12.5px;line-height:1.4">{sub}</span></span></div>')
    lockup = (ROOT / ("logo/pagesplice-cards-dark.svg" if theme == "dark" else "logo/pagesplice-cards.svg")).read_text(encoding="utf-8")
    lockup = lockup.replace('width="1200"', 'width="210"').split("?>")[-1]
    import re
    lockup = re.sub(r'height="[\d.]+"', "", lockup, count=1)
    main = (f'<div style="display:grid;grid-template-columns:300px minmax(0,1fr);min-height:0">'
            f'<aside style="border-right:1px solid var(--color-line);padding:18px 12px;display:flex;flex-direction:column;gap:4px;background:var(--color-bg)">'
            f'<div style="display:flex;justify-content:space-between;align-items:center;padding:0 10px 8px"><b style="font-size:12px;color:var(--color-muted);font-weight:600">Recent</b><span class="ps-btn" style="height:24px;font-size:12px;color:var(--color-muted)">Clear</span></div>{rows}'
            f'<div style="margin-top:auto;padding:12px 10px 0;border-top:1px solid var(--color-line);display:flex;flex-direction:column;gap:8px">'
            f'<span style="display:flex;gap:8px;align-items:center;font-size:12px;color:var(--color-muted)">{ic("shield", "ps-i sm")}Files stay on this computer.</span>'
            f'<span class="ps-muted" style="font-size:11.5px">PageSplice 0.3.0</span></div></aside>'
            f'<main style="padding:44px clamp(32px,5vw,72px);display:flex;flex-direction:column;gap:28px;background:var(--color-bg);overflow:hidden">'
            f'<div style="display:flex;justify-content:space-between;align-items:flex-start">{lockup}'
            f'<span style="display:flex;gap:6px;align-items:center;font:500 12px var(--font-display);color:var(--color-muted)">{sym(14, theme)}A Chartaab product</span></div>'
            f'<div style="border:2px dashed var(--color-line);border-radius:14px;padding:40px;display:flex;align-items:center;gap:36px;background:var(--color-surface)">'
            f'<div style="display:flex;flex-direction:column;gap:10px;flex:1"><h1 class="ps-title" style="font-size:32px;line-height:1.15;margin:0">Put your PDFs in order.</h1>'
            f'<p class="ps-muted" style="margin:0;font-size:15px;line-height:1.5;max-width:46ch">Open a PDF to read it, move and copy pages between files, highlight text, and save a new copy. The original is never changed.</p>'
            f'<div style="display:flex;gap:12px;align-items:center;margin-top:10px"><span class="ps-btn primary lg">{ic("open")}<span>Open PDF</span></span>'
            f'<span class="ps-muted" style="font-size:13px">or drop PDFs anywhere in this window</span><kbd>⌘ O</kbd></div></div>'
            f'<div style="position:relative;width:200px;height:170px;flex:none">'
            f'<div style="position:absolute;left:0;top:24px;width:104px;height:147px;background:#fff;box-shadow:0 0 0 1px var(--color-page-edge),0 8px 20px -8px rgba(0,0,0,.3);overflow:hidden;transform:rotate(-4deg)"><div style="width:595px;transform:scale(.1748);transform-origin:0 0">{pdfdoc.page(3)}</div></div>'
            f'<div style="position:absolute;left:92px;top:0;width:104px;height:147px;background:#fff;box-shadow:0 0 0 1px var(--color-page-edge),0 8px 20px -8px rgba(0,0,0,.3);overflow:hidden;transform:rotate(3deg)"><div style="width:595px;transform:scale(.1748);transform-origin:0 0">{pdfdoc.page("b1")}</div></div>'
            f'<span style="position:absolute;left:84px;top:58px;width:4px;height:92px;background:var(--color-accent);border-radius:2px"></span></div></div>'
            f'<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">'
            + card("markdown", "PDF to Markdown", "Text with page references, for notes and AI agents.")
            + card("file", "Markdown to PDF", "A clean A4 PDF with selectable text.")
            + card("page", "Try the sample PDF", "Five pages to practise on.")
            + '</div>'
            f'<div style="display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:10px;background:var(--color-raised)">'
            f'{ic("terminal")}<span style="font-size:13px"><b style="font-weight:600">The same tools in your terminal and AI agents.</b> <span class="ps-muted">Run</span> <span class="ps-mono" style="padding:2px 6px;border-radius:4px;background:var(--color-bg);box-shadow:inset 0 0 0 1px var(--color-line)">pagesplice convert report.pdf</span></span>'
            f'<span style="margin-left:auto" class="ps-btn outline">Set up command line</span></div>'
            f'</main></div>')
    body = (f'<div class="ps-app" style="grid-template-rows:auto minmax(0,1fr)">{tabs(docs=(), home=True, theme=theme)}{main}</div>')
    return window(f"home-{theme}", body, theme, "PageSplice")


def pages_only(theme="light"):
    bar = (f'<div class="ps-float">{btn("grid", extra=" title=Workspace")}{btn("sidebar-left", extra=" title=Thumbnails")}{SEP}'
           f'<span class="ps-pager">{btn("chevron-left")}<span class="num">2–3</span><span class="of">of 31</span>{btn("chevron-right")}</span>{SEP}'
           f'<span class="ps-zoom" style="box-shadow:none">{btn("zoom-out")}<span class="v">72%</span>{btn("zoom-in")}</span>{btn("layout-two", extra=" title=Layout")}{SEP}'
           f'{btn("highlight", extra=" title=Highlight")}<span class="ps-btn primary">{ic("download")}<span>Save as…</span></span></div>')
    busy = f'<div class="ps-chip-busy"><span class="ps-busy"><i></i><i></i><i></i></span>Saving and checking the new PDF…</div>'
    z = .72
    pages = "".join(f'<div class="ps-page" style="width:{595 * z:.0f}px;height:{842 * z:.0f}px"><div style="transform:scale({z});transform-origin:0 0">{pdfdoc.page(p)}</div></div>' for p in (2, 3))
    body = (f'<div class="ps-app" style="grid-template-rows:minmax(0,1fr)"><main class="ps-desk" style="padding-top:72px;gap:2px;background:var(--color-sunken)">{pages}{bar}{busy}</main></div>')
    return window(f"pages-only-{theme}", body, theme, "Field survey.pdf — Unsaved — PageSplice")


def base_ws(theme="light", panel=""):
    items = [th(3, current=True), th(4), th(5), th(6)]
    return app(tabs(theme=theme), toolbar(), f'<div class="ps-body">{thumbs(items)}{desk(3)}</div>', status([UNSAVED, "Page 3 of 31"]))


def dialog(name, inner, theme="light", title="Field survey.pdf — Unsaved — PageSplice"):
    return window(name, base_ws(theme), theme, title, overlay=f'<div class="ps-scrim">{inner}</div>')


def dlg(title, body, foot, wide=False, icon=None):
    head_icon = f'<span style="color:var(--color-status-bad-mark);margin-top:2px">{ic(icon, "ps-i lg")}</span>' if icon else ""
    return (f'<div class="ps-dialog{" wide" if wide else ""}" role="dialog"><div class="ps-dialog-head">{head_icon}<h2>{title}</h2>{btn("close", extra=" title=Close")}</div>'
            f'<div class="ps-dialog-body">{body}</div><div class="ps-dialog-foot">{foot}</div></div>')


def d_unsaved():
    return dialog("dialog-unsaved", dlg("Save changes to Field survey.pdf?",
                  "<p>You moved 2 pages and added 1 highlight. If you close without saving, those changes are lost. The original file is not changed either way.</p>",
                  '<span class="ps-btn outline left">Close without saving</span><span class="ps-btn outline">Cancel</span>'
                  f'<span class="ps-btn primary">{ic("download")}<span>Save as…</span></span>'))


def d_password():
    return dialog("dialog-password", dlg("Lease, signed.pdf is locked",
                  '<p style="margin-bottom:14px">Enter the PDF\'s password to open it. PageSplice doesn\'t keep it.</p>'
                  f'<label class="ps-label">Password</label><span class="ps-field focus err">{ic("lock", "ps-i sm")}<span>••••••••</span></span>'
                  f'<p class="ps-error-text">{ic("error", "ps-i sm")}That password didn\'t open the file. Check it and try again.</p>',
                  f'<span class="ps-btn outline">Cancel</span><span class="ps-btn primary">{ic("unlock")}<span>Open PDF</span></span>'))


def d_error():
    return dialog("dialog-error", dlg("Couldn't save Field survey.pdf",
                  "<p>The source file changed on disk after you opened it, so PageSplice stopped before writing anything. Your changes are still here.</p>"
                  '<p style="margin:0">Reopen the file to start from the new version, or save your changes under a new name.</p>'
                  '<p class="ps-code" style="margin:14px 0 0">SOURCE_CHANGED</p>',
                  '<span class="ps-btn outline left">Copy details</span><span class="ps-btn outline">Reopen file</span>'
                  f'<span class="ps-btn primary">{ic("download")}<span>Save as a new file…</span></span>', icon="warning"))


def d_convert():
    opt = lambda icn, t, sub, on: (f'<div style="display:flex;gap:12px;padding:14px;border-radius:10px;border:{"2px solid var(--color-accent)" if on else "1px solid var(--color-line)"};'
                                   f'background:{"var(--color-accent-soft)" if on else "var(--color-bg)"};flex:1">{ic(icn, "ps-i lg")}'
                                   f'<span style="display:flex;flex-direction:column;gap:3px"><b style="font-size:14px">{t}</b><span class="ps-muted" style="font-size:12.5px;line-height:1.4">{sub}</span></span></div>')
    body = (f'<div style="display:flex;gap:10px;margin-bottom:16px">{opt("markdown", "PDF to Markdown", "Text with page references. Scanned pages have no text.", True)}'
            f'{opt("file", "Markdown to PDF", "A4, selectable text, tables kept together.", False)}</div>'
            f'<label class="ps-label">File</label><span class="ps-field">{ic("file", "ps-i sm")}<span style="flex:1">Board pack, November.pdf</span><span class="ps-btn" style="height:24px">Change…</span></span>'
            f'<p class="ps-help">A new file, Board pack, November.md, is saved next to it. Nothing is overwritten.</p>')
    return dialog("dialog-convert", dlg("Convert a file", body, f'<span class="ps-btn outline">Cancel</span><span class="ps-btn primary">{ic("convert")}<span>Convert</span></span>'))


def d_convert_done():
    body = (f'<div style="display:flex;gap:12px;align-items:center;margin-bottom:14px"><span style="color:var(--color-status-ok-mark)">{ic("success", "ps-i lg")}</span>'
            f'<span><b>Board pack, November.md</b><br><span class="ps-muted ps-mono" style="font-size:11.5px">~/Downloads · 64 pages · 412 ms</span></span></div>'
            f'<div class="ps-callout wait">{ic("scan")}<span>Pages 41 and 42 are scans with no text, so they are empty in the Markdown.</span></div>')
    return dialog("dialog-convert-done", dlg("Converted", body, '<span class="ps-btn outline left">Convert another</span><span class="ps-btn outline">Show in folder</span><span class="ps-btn primary"><span>Done</span></span>'))


def d_move():
    body = ('<p style="margin-bottom:14px">Move pages 3 and 4 so they start at:</p><div style="display:flex;gap:8px;align-items:center">'
            '<span class="ps-field focus" style="width:90px">7</span><span class="ps-muted" style="font-size:13px">of 29 positions</span><span style="flex:1"></span>'
            '<span class="ps-seg"><span>Start</span><span>End</span></span></div><p class="ps-help">Positions count the pages left after the two you are moving.</p>')
    return dialog("dialog-move", dlg("Move 2 pages", body, f'<span class="ps-btn outline">Cancel</span><span class="ps-btn primary">{ic("move")}<span>Move pages</span></span>'))


def settings(section="general"):
    nav = [("settings", "General", "general"), ("chat", "Ask PDF", "ai"), ("terminal", "Command line and agents", "cli"), ("shield", "Privacy", "privacy")]
    navh = "".join(f'<span class="ps-btn" style="justify-content:flex-start;height:32px;{"background:var(--color-accent-soft);" if k == section else ""}">{ic(i)}<span>{t}</span></span>' for i, t, k in nav)
    row = lambda t, sub, ctl: (f'<div style="display:flex;gap:20px;align-items:center;padding:14px 0;border-bottom:1px solid var(--color-line)">'
                               f'<div style="flex:1"><b style="font-size:13.5px;font-weight:600">{t}</b><div class="ps-muted" style="font-size:12.5px;line-height:1.4;margin-top:2px">{sub}</div></div>{ctl}</div>')
    if section == "general":
        content = (row("Appearance", "Follows your system unless you choose.", f'<span class="ps-seg"><span>{ic("sun", "ps-i sm")}Light</span><span>{ic("moon", "ps-i sm")}Dark</span><span class="on">{ic("monitor", "ps-i sm")}System</span></span>')
                   + row("Open PDFs in", "Pages only hides everything but the pages. Esc brings the workspace back.", '<span class="ps-seg"><span class="on">Workspace</span><span>Pages only</span></span>')
                   + row("Reading layout", "For newly opened PDFs.", f'<span class="ps-field ps-select" style="width:210px"><span>One page continuous</span>{ic("chevron-down", "ps-i sm")}</span>')
                   + row("Default PDF app", "Open PDFs in PageSplice when you double-click them. Your system asks you to confirm.", '<span class="ps-btn outline">Make default</span>'))
    else:
        content = (f'<p class="ps-muted" style="font-size:13px;margin:0 0 6px;line-height:1.5">Optional. Your PDF is sent only when you press Send, and only to the provider you choose here.</p>'
                   + row("Provider", "", f'<span class="ps-field ps-select" style="width:240px"><span>Anthropic</span>{ic("chevron-down", "ps-i sm")}</span>')
                   + row("Model", "Must read PDFs or call tools.", f'<span class="ps-field ps-select" style="width:240px"><span class="ps-mono">claude-sonnet-5-5</span>{ic("chevron-down", "ps-i sm")}</span>')
                   + row("Provider token", f'<span style="display:inline-flex;gap:6px;align-items:center;color:var(--color-status-ok-text)">{ic("success", "ps-i sm")}Saved in your system keychain</span>',
                         '<span style="display:flex;gap:8px"><span class="ps-btn outline">Replace</span><span class="ps-btn outline">Remove</span></span>')
                   + row("Endpoint", "Change only for a proxy or a local server.", '<span class="ps-mono ps-muted" style="font-size:12px">https://api.anthropic.com</span>')
                   + f'<p class="ps-muted" style="font-size:12px;margin:14px 0 0;line-height:1.5">API use is billed by your provider. A ChatGPT or Claude subscription doesn\'t include it. {ic("external", "ps-i sm")} Open your Anthropic account</p>')
    inner = (f'<div class="ps-dialog wide" role="dialog" style="display:grid;grid-template-columns:220px minmax(0,1fr);height:520px">'
             f'<nav style="background:var(--color-bg);border-right:1px solid var(--color-line);padding:18px 10px;display:flex;flex-direction:column;gap:2px">'
             f'<h2 class="ps-title" style="font-size:17px;margin:0 10px 12px">Settings</h2>{navh}</nav>'
             f'<div style="padding:18px 24px;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;font:600 15px var(--font-ui)">{dict((k, t) for _, t, k in nav)[section]}</h3>{btn("close")}</div>{content}</div></div>')
    return dialog(f"dialog-settings-{section}", inner)


def drop():
    items = [th(3, current=True), th(4), slot("3 images go here", "+3"), th(5)]
    body = app(tabs(), toolbar(), f'<div class="ps-body">{thumbs(items)}{desk(3)}</div>', status([UNSAVED, "Page 3 of 31"]))
    ov = (f'<div class="ps-drop" style="left:212px;top:92px;bottom:38px">{ic("image", "ps-i")}<h2>Add 3 images as pages</h2>'
          f'<p>They go after page 4, one image to a page. Undo takes them out again.</p></div>')
    return window("workspace-drop", body, "light", "Field survey.pdf — Unsaved — PageSplice", overlay=ov)


def empty():
    items = [slot("Paste or drop pages here", idle=True)]
    em = (f'<main class="ps-desk" style="align-items:center;justify-content:center;padding:0"><div style="display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;max-width:360px">'
          f'<div style="position:relative;width:96px;height:120px"><div style="position:absolute;inset:0;border:2px dashed var(--color-faint);clip-path:polygon(0 0,calc(100% - 20px) 0,100% 20px,100% 100%,0 100%)"></div></div>'
          f'<h2 class="ps-title" style="font-size:22px;margin:8px 0 0">No pages left</h2><p class="ps-muted" style="margin:0;font-size:14px;line-height:1.5">You deleted all 31 pages. Undo to bring them back, or paste pages from another PDF.</p>'
          f'<div style="display:flex;gap:8px;margin-top:6px"><span class="ps-btn outline lg">{ic("paste")}<span>Paste 2 pages</span></span><span class="ps-btn primary lg">{ic("undo")}<span>Undo</span></span></div></div></main>')
    body = app(tabs(), toolbar(), f'<div class="ps-body">{thumbs(items, 0)}{em}</div>', status([UNSAVED, "0 pages"]))
    toast = (f'<div class="ps-toasts"><div class="ps-toast"><span class="ok">{ic("delete")}</span><span>31 pages deleted</span>'
             f'<span class="act">Undo</span><span class="x">{ic("close", "ps-i sm")}</span></div></div>')
    return window("workspace-empty", body, "light", "Field survey.pdf — Unsaved — PageSplice", overlay=toast)


def narrow():
    items = [th(3, sel=True, current=True), th(4, sel=True), slot()]
    body = app(tabs(), toolbar(narrow=True), f'<div class="ps-body">{thumbs(items)}{desk(3, zoom=.8)}</div>',
               status([UNSAVED, "<b>2</b> selected", "Paste lands before page 5"], right=False))
    return window("workspace-narrow", body, "light", "Field survey.pdf — PageSplice", w=880, h=620)


SCREENS = [workspace("light"), workspace("dark"), drag(), ask(), find(), highlight(), home("light"), home("dark"), pages_only("light"), pages_only("dark"),
           d_unsaved(), d_password(), d_error(), d_convert(), d_convert_done(), d_move(), settings("general"), settings("ai"), drop(), empty(), narrow()]


def fonts_css():
    f = "../../fonts-src/"
    return (f"@font-face{{font-family:'IBM Plex Sans';src:url('{f}IBMPlexSans[wdth,wght].ttf') format('truetype');font-weight:100 700;font-stretch:85% 100%}}"
            f"@font-face{{font-family:'IBM Plex Mono';src:url('{f}IBMPlexMono-Regular.ttf');font-weight:400}}"
            f"@font-face{{font-family:'IBM Plex Mono';src:url('{f}IBMPlexMono-Medium.ttf');font-weight:500}}"
            f"@font-face{{font-family:'IBM Plex Mono';src:url('{f}IBMPlexMono-SemiBold.ttf');font-weight:600}}"
            f"@font-face{{font-family:'Alexandria';src:url('{f}Alexandria[wght].ttf') format('truetype');font-weight:100 900}}")


def page_html(s):
    bg = "#121316" if s["theme"] == "dark" else "#E9EAED"
    return (f'<!doctype html><html data-theme="{s["theme"]}"><head><meta charset="utf-8"><title>{s["name"]}</title>'
            f'<link rel="stylesheet" href="../../tokens/tokens.css"><link rel="stylesheet" href="../../ui/pagesplice.css">'
            f'<style>{fonts_css()}{pdfdoc.PAGE_CSS}html,body{{margin:0;background:{bg}}}#frame{{padding:40px;display:inline-block}}</style></head>'
            f'<body><div id="frame">{s["html"]}</div><script>document.fonts.ready.then(()=>document.body.dataset.ready=1)</script></body></html>')


def main():
    jobs = []
    for s in SCREENS:
        write(f"screens/html/{s['name']}.html", page_html(s))
        jobs.append(dict(html=f"screens/html/{s['name']}.html", png=f"screens/{s['name']}.png", sel="#frame"))
    write("build/jobs/screens.json", json.dumps(jobs, indent=0))
    print(len(SCREENS), "screens")


if __name__ == "__main__":
    main()
