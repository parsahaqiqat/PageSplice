"""Motion: the two cards join. Animated SVG (SMIL: plays in an <img>), the loader, the in-app paste moment (HTML+CSS),
and build/jobs/motion.json for frames.mjs (MP4 and GIF).

    python motion.py   then   node frames.mjs build/jobs/motion.json

Timing (seconds): the Page card arrives 0-.45; the Splice card arrives .15-.6 level with it; at .6 it steps up
(.6-.85, a small overshoot); holes punch from .9, 120 ms apart. keySplines stay inside 0..1 and keyTimes end at 1:
SMIL drops a whole animation silently otherwise.
"""
from __future__ import annotations

import json

from shapely.geometry import box
from shapely.ops import unary_union

import pdfdoc
from logo import STEP, card, cards_layout, hole, symbol_layout
from logo_files import path
from pen import n
from ps import INK, N_GROUND, ORANGE, PAPER, STEEL, Manifest, svg, write

EASE = "0.2 0.8 0.2 1"


def slide(dx, dy, begin, dur, loop_total=None):
    """Arrive from (dx, dy). Once: starts at 0 and holds until `begin`, so the start value shows before it moves."""
    if loop_total is None:
        if begin <= 0:
            return (f'<animateTransform attributeName="transform" type="translate" dur="{dur}s" values="{n(dx)} {n(dy)};0 {n(dy)}" '
                    f'calcMode="spline" keyTimes="0;1" keySplines="{EASE}" fill="freeze"/>')
        T = begin + dur
        return (f'<animateTransform attributeName="transform" type="translate" dur="{T:.3f}s" values="{n(dx)} {n(dy)};{n(dx)} {n(dy)};0 {n(dy)}" '
                f'calcMode="spline" keyTimes="0;{begin / T:.4f};1" keySplines="0 0 1 1;{EASE}" fill="freeze"/>')
    T = loop_total
    k0, k1 = max(begin, .001) / T, (begin + dur) / T
    return (f'<animateTransform attributeName="transform" type="translate" dur="{T}s" repeatCount="indefinite" '
            f'values="{n(dx)} {n(dy)};{n(dx)} {n(dy)};0 {n(dy)};0 {n(dy)}" keyTimes="0;{k0:.4f};{k1:.4f};1" calcMode="spline" '
            f'keySplines="0 0 1 1;{EASE};0 0 1 1"/>')


def step_up(s, begin=.6, dur=.25, loop_total=None):
    """The Splice card rising one step: level (s) until `begin`, a little past home, then home (0)."""
    T = loop_total or (begin + dur)
    k0, k1, k2 = begin / T, (begin + dur * .7) / T, (begin + dur) / T
    if loop_total is None:
        return (f'<animateTransform attributeName="transform" type="translate" additive="sum" dur="{T:.3f}s" '
                f'values="0 {n(s)};0 {n(s)};0 {n(-s * .18)};0 0" keyTimes="0;{k0:.4f};{k1:.4f};1" calcMode="linear" fill="freeze"/>')
    return (f'<animateTransform attributeName="transform" type="translate" additive="sum" dur="{T}s" repeatCount="indefinite" '
            f'values="0 {n(s)};0 {n(s)};0 {n(-s * .18)};0 0;0 0" keyTimes="0;{k0:.4f};{k1:.4f};{k2:.4f};1" calcMode="linear"/>')


def fade(begin, dur, loop_total=None, out_at=None):
    if loop_total is None:
        if begin <= 0:
            return f'<animate attributeName="opacity" dur="{dur}s" values="0;1" fill="freeze"/>'
        T = begin + dur
        return f'<animate attributeName="opacity" dur="{T:.3f}s" values="0;0;1" keyTimes="0;{begin / T:.4f};1" fill="freeze"/>'
    T = loop_total
    k = [0, max(begin, .001) / T, (begin + dur) / T, out_at / T, (out_at + .35) / T, 1]
    return (f'<animate attributeName="opacity" dur="{T}s" repeatCount="indefinite" values="0;0;1;1;0;0" '
            f'keyTimes="{";".join(f"{x:.4f}" for x in k)}"/>')

def lockup_scene(dark=False, loop=False):
    L = cards_layout()
    x0, y0, x1, y1 = L["bounds"]
    m = 120
    vb = (x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m)
    T = 3.4 if loop else None
    right_fill = STEEL if dark else INK
    # the Splice card is drawn at its final (stepped) place; the animation starts it level (+STEP) and to the right
    left = f'<g>{slide(-260, 0, 0, .45, T)}<g>{fade(0, .2, T, 2.9) if loop else fade(0, .2)}{path(L["left"], ORANGE)}{path(L["page"], INK)}</g></g>'
    right = (f'<g>{slide(260, 0, .15, .45, T)}<g>{step_up(STEP, .6, .25, T)}<g>{fade(.15, .2, T, 2.9) if loop else fade(.15, .2)}'
             f'{path(L["right"], right_fill)}{path(L["splice"], PAPER)}</g></g></g>')
    bg = f'<rect x="{n(vb[0])}" y="{n(vb[1])}" width="{n(vb[2])}" height="{n(vb[3])}" fill="{N_GROUND}"/>' if dark else ""
    w = 1200
    return svg(w, w * vb[3] / vb[2], bg + left + right, "PageSplice", vb=" ".join(n(v) for v in vb)), vb


def symbol_scene(S=512, loop=False, dark=False):
    s = symbol_layout(S)
    cs = S * (1 - .045)
    step = S * .045
    cut = S * .54
    r, c = cs * .06, cs * .22
    lc = card(0, step, cs, step + cs, c, r).intersection(box(-1, -1, cut, S + 1))
    rc = card(S - cs, 0, S, cs, c, r).intersection(box(cut, -1, S + 1, S + 1))
    holes = s["holes_left"] + s["holes_right"]
    T = 3.6 if loop else None
    m = S * .12
    vb = (-m, -m, S + 2 * m, S + 2 * m)
    mask = ""
    for i, (x, y, hr) in enumerate(holes):
        b = .9 + i * .12
        if T:
            k0, k1, k2 = b / T, (b + .18) / T, (b + .26) / T
            a = (f'<animate attributeName="r" dur="{T}s" repeatCount="indefinite" keyTimes="0;{k0:.4f};{k1:.4f};{k2:.4f};1" '
                 f'values="0;0;{n(hr * 1.2)};{n(hr)};{n(hr)}"/>')
        else:
            T1 = b + .26
            a = (f'<animate attributeName="r" dur="{T1:.3f}s" keyTimes="0;{b / T1:.4f};{(b + .18) / T1:.4f};1" '
                 f'values="0;0;{n(hr * 1.2)};{n(hr)}" fill="freeze"/>')
        mask += f'<circle cx="{n(x)}" cy="{n(y)}" r="0" fill="#000">{a}</circle>'
    defs = (f'<mask id="h" maskUnits="userSpaceOnUse" x="{n(vb[0])}" y="{n(vb[1])}" width="{n(vb[2])}" height="{n(vb[3])}">'
            f'<rect x="{n(vb[0])}" y="{n(vb[1])}" width="{n(vb[2])}" height="{n(vb[3])}" fill="#fff"/>{mask}</mask>')
    right_fill = STEEL if dark else INK
    bg = f'<rect x="{n(vb[0])}" y="{n(vb[1])}" width="{n(vb[2])}" height="{n(vb[3])}" fill="{N_GROUND}"/>' if dark else ""
    # left half sits a step lower than the right; the right half starts level with it
    left = f'<g>{slide(-S * .5, 0, 0, .45, T)}{path(lc, ORANGE)}</g>'
    right = f'<g>{slide(S * .5, 0, .15, .45, T)}<g>{step_up(step, .6, .25, T)}{path(rc, right_fill)}</g></g>'
    body = f'{bg}<g mask="url(#h)">{left}{right}</g>'
    if T:
        body = f'{bg}<g mask="url(#h)"><g>{fade(0, .2, T, 3.1)}{left}{right}</g></g>'
    return svg(512, 512 * vb[3] / vb[2], body, "PageSplice", vb=" ".join(n(v) for v in vb), defs=defs), vb


def loader(color=ORANGE):
    """Three holes punched in turn: the busy indicator. 1.2 s loop."""
    T = 1.2
    out = ""
    for i in range(3):
        b = i * .2 / T
        out += (f'<circle cx="{8 + i * 14}" cy="8" r="5" fill="{color}" fill-opacity="0" stroke="{color}" stroke-width="1.6">'
                f'<animate attributeName="fill-opacity" dur="{T}s" repeatCount="indefinite" keyTimes="0;{b:.3f};{b + .12:.3f};{b + .6:.3f};{min(b + .7, .99):.3f};1" values="0;0;1;1;0;0"/>'
                f'<animate attributeName="r" dur="{T}s" repeatCount="indefinite" keyTimes="0;{b:.3f};{b + .08:.3f};{b + .14:.3f};1" values="5;5;5.8;5;5"/></circle>')
    return svg(44, 16, out, "Working")


PASTE_CSS = """
body{margin:0;background:#E9EAED;font-family:'IBM Plex Sans',system-ui}
#frame{width:640px;height:520px;display:grid;grid-template-columns:200px 1fr;overflow:hidden;background:var(--color-desk);position:relative}
.col{background:var(--color-bg);border-right:1px solid var(--color-line);display:flex;flex-direction:column;align-items:center;padding-top:14px;overflow:hidden}
.ps-th{padding:5px 0}
.open{height:0;overflow:visible;display:flex;flex-direction:column;align-items:center}
.new{opacity:0}
.ps-slot{transform-origin:50% 50%}
.ps-toasts{opacity:0}
"""

# One timeline in plain JS: seek(t) sets every style for time t. The page plays itself in a loop; frames.mjs calls
# seek() frame by frame. (Paused CSS animations are drawn stale by Chrome's compositor in screenshots.)
PASTE_JS = """
const bez=(x1,y1,x2,y2)=>t=>{let a=0,b=1,u=t;for(let i=0;i<30;i++){u=(a+b)/2;const x=3*(1-u)*(1-u)*u*x1+3*(1-u)*u*u*x2+u*u*u;x<t?a=u:b=u}return 3*(1-u)*(1-u)*u*y1+3*(1-u)*u*u*y2+u*u*u};
const ease=bez(.2,.8,.2,1),punch=bez(.3,1.6,.5,1),P=(t,b,d)=>Math.min(1,Math.max(0,(t-b)/d));
const $=s=>[...document.querySelectorAll(s)];
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
window.seek=t=>{
  if(reduce)t=9;
  const s=ease(P(t,.2,.3));$('.ps-slot').forEach(e=>{e.style.opacity=1-s;e.style.transform=`scaleX(${1-.4*s})`});
  $('.open').forEach(e=>e.style.height=392*ease(P(t,.35,.42))+'px');
  $('.new').forEach((e,i)=>{const p=P(t,.55+i*.12,.3);e.style.opacity=Math.min(1,p/.6);e.style.transform=`translateY(${-14*(1-punch(p))}px)`});
  const f=P(t,1.7,.4);
  $('.new .frame').forEach(e=>e.style.opacity=1-f);
  $('.new .n').forEach(e=>{e.style.background=`rgba(255,91,35,${1-f})`;e.style.color=f>.5?'var(--color-muted)':'var(--color-on-accent)';e.style.fontWeight=f>.5?400:700});
  const k=ease(P(t,1.15,.32));$('.ps-toasts').forEach(e=>{e.style.opacity=k;e.style.transform=`translate(-50%,${16*(1-k)}px)`});
};
seek(0);
if(!navigator.webdriver){const T=3.6,t0=performance.now();const go=n=>{seek(((n-t0)/1000)%T);requestAnimationFrame(go)};requestAnimationFrame(go)}
"""


def paste_html():
    from screens import fonts_css, frame_svg, ic, th
    newp = "".join(f'<div class="ps-th sel new"><div class="paper">{pdfdoc.thumb(p)}</div>{frame_svg()}<span class="n">{k}</span></div>' for p, k in (("b1", 5), ("b2", 6)))
    col = (f'<div class="col">{th(4, label="4")}<div class="ps-slot"><span class="bar"></span><span class="chip">+2</span><span class="lab">From Appendix B</span></div>'
           f'<div class="open">{newp}</div>{th(5, label="7")}</div>')
    toast = (f'<div class="ps-toasts" style="bottom:22px;left:420px"><div class="ps-toast"><span class="ok">{ic("success")}</span><span>2 pages pasted before page 7</span>'
             f'<span class="act">Undo</span></div></div>')
    return (f'<!doctype html><html data-theme="light"><head><meta charset="utf-8"><title>The paste moment</title><link rel="stylesheet" href="../tokens/tokens.css">'
            f'<link rel="stylesheet" href="../ui/pagesplice.css"><style>{fonts_css().replace("../../fonts-src/", "../fonts-src/")}{pdfdoc.PAGE_CSS}{PASTE_CSS}</style></head>'
            f'<body><div id="frame" class="ps-app" style="display:grid">{col}<div class="desk"></div>{toast}</div>'
            f'<script>{PASTE_JS}document.fonts.ready.then(()=>document.body.dataset.ready=1)</script></body></html>')

def main():
    m = Manifest("motion")
    jobs = []
    for dark in (False, True):
        for loop in (False, True):
            s, vb = lockup_scene(dark, loop)
            name = f"pagesplice-join{'-loop' if loop else ''}{'-dark' if dark else ''}"
            write(f"motion/{name}.svg", s)
            m.add("motion", f"motion/{name}.svg", name, f"Logo, the cards join{' (loop)' if loop else ''}{', on dark' if dark else ''}",
                  "Animated SVG: Page arrives, Splice arrives level with it, then steps up. Plays in an <img>.", ["motion", "logo"])
            if not loop:
                jobs.append(dict(src=f"motion/{name}.svg", kind="svg", dur=1.4, fps=60, width=1200, out=f"motion/{name}", bg=N_GROUND if dark else "#FFFFFF"))
    for loop in (False, True):
        s, vb = symbol_scene(loop=loop)
        name = f"symbol-join{'-loop' if loop else ''}"
        write(f"motion/{name}.svg", s)
        m.add("motion", f"motion/{name}.svg", name, f"Symbol, join and punch{' (loop)' if loop else ''}", "The two cards meet, the ink card steps up, then six holes punch through.", ["motion", "symbol"])
    jobs.append(dict(src="motion/symbol-join.svg", kind="svg", dur=1.9, fps=60, width=640, out="motion/symbol-join", bg="#FFFFFF"))
    write("motion/loader.svg", loader())
    m.add("motion", "motion/loader.svg", "loader", "Busy indicator", "Three holes punched in turn, 1.2 s loop. In CSS: .ps-busy.live.", ["motion", "loader"])
    write("motion/paste.html", paste_html())
    jobs.append(dict(src="motion/paste.html", kind="js", dur=2.3, fps=60, width=640, out="motion/paste", sel="#frame"))
    m.add("motion", "motion/paste.html", "paste-demo", "The paste moment (HTML)", "Pages land in the slot: it opens, two pages drop in a step, their orange frames fade, a toast offers Undo.", ["motion", "ui"])
    for j in jobs:
        for ext in ("mp4", "gif"):
            m.add("motion-video", f"{j['out']}.{ext}", j["out"].split("/")[-1] + "-" + ext, j["out"].split("/")[-1] + f" ({ext.upper()})", "", ["motion", ext])
    write("build/jobs/motion.json", json.dumps(jobs, indent=0))
    spec = {"join": {"page_in": [0, .45], "splice_in": [.15, .6], "step_up": [.6, .85], "punch_first": .9, "punch_gap": .12, "punch_dur": .26, "ease": [0.2, 0.8, 0.2, 1]},
            "paste": {"slot_out": [.2, .5], "open": [.35, .77], "drop": [.55, .85], "drop_stagger": .12, "frames_fade": [1.7, 2.1], "toast_in": [1.15, 1.47], "ease_drop": [0.3, 1.6, 0.5, 1]},
            "reduced_motion": "Show the end state at once: no slide, no step, no punch. Keep the toast."}
    write("motion/motion-spec.json", json.dumps(spec, indent=1))
    m.add("motion", "motion/motion-spec.json", "motion-spec", "motion-spec.json", "Every timing, for the app's code.", ["motion", "data"])
    m.save()


if __name__ == "__main__":
    main()
