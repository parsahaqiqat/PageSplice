"""Checks the drop-in tokens.json against the repo's: every value the PDF renderer reads must be identical.
    python verify_tokens.py"""
import json

from ps import REPO, ROOT

new = json.loads((ROOT / "tokens" / "tokens.json").read_text(encoding="utf-8"))
old = json.loads((REPO / "design" / "tokens.json").read_text(encoding="utf-8"))


def at(doc, pointer):
    for k in pointer.strip("/").split("/"):
        doc = doc[k]
    return doc


paths = ["/palette/ink/$value/components", "/palette/orange/base/$value/components", "/palette/orange/ink/$value/components",
         "/color/muted/$value/components", "/color/line/$value/components", "/color/raised/$value/components"]
paths += [f"/size/{s}/$value/value" for s in ("body", "caption", "body-large", "title-1", "title-2", "title-3", "title-4")]
paths += ["/leading/ui/$value", "/leading/tight/$value"]
bad = [p for p in paths if at(new, p) != at(old, p)]
print("renderer values unchanged" if not bad else f"CHANGED: {bad}")
raise SystemExit(1 if bad else 0)
