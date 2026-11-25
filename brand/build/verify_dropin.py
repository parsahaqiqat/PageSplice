"""Mirrors the repo's scripts/design-assets.test.mjs on the drop-ins, without installing the repo:
digests match the manifests, both themes are present, no @import, no url(). python verify_dropin.py"""
import hashlib
import json
import re

from ps import REPO

ok = True


def check(cond, what):
    global ok
    print(("pass " if cond else "FAIL ") + what)
    ok &= cond


def h(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


design, public = REPO / "design", REPO / "apps" / "desktop" / "public"
tm = json.loads((design / "token-manifest.json").read_text(encoding="utf-8"))
for name, v in tm["files"].items():
    check(h(design / name) == v["sha256"], f"digest {name}")
css = (design / "tokens.css").read_text(encoding="utf-8")
selectors = set(m.strip() for m in re.findall(r"([^{}]+)\{", re.sub(r"/\*.*?\*/", "", css, flags=re.S)))
check('[data-theme="light"]' in selectors, "light theme rule")
check('[data-theme="dark"]' in selectors, "dark theme rule")
check(not re.search(r"@import", re.sub(r"/\*.*?\*/", "", css, flags=re.S)), "no @import")
check(not re.search(r"\burl\s*\(", css, re.I), "no url()")
check("palette" in json.loads((design / "tokens.json").read_text(encoding="utf-8")), "tokens.json has palette")
am = json.loads((design / "asset-manifest.json").read_text(encoding="utf-8"))
check(len(am["assets"]) > 0, "asset manifest not empty")
for a in am["assets"]:
    check(h(public / a["file"]) == a["sha256"], f"digest {a['file']}")
raise SystemExit(0 if ok else 1)
