"""Record reviewed zeri adapters from immutable Git blobs, retaining source goldens."""

import argparse
import base64
import difflib
import hashlib
import json
from pathlib import Path
import posixpath
import subprocess


COMMIT = "60e3b13547522cb14bcb8283111242a3d238376a"
ROOT = "web/src/platform/zeri/"
ADAPTATIONS = {
    "ZiweiCalc.js": (
        "ZiweiCalc.js",
        "Optional includeBazi snapshot reuses the existing four columns and direction; decorative glyph removals are in the same commit.",
    ),
    "liurengZeriScanV3132.js": (
        "liurengZeriScanEngine.js",
        "App-owned 3.13.2 adapter adds fenZhouYe and seHai option forwarding to the historical hourly scan framework.",
    ),
    "sanshiZeriScanV3132.js": (
        "sanshiZeriScanEngine.js",
        "App-owned adapter uses the 3.13.2 liureng adapter and forwards its four options through the historical split.",
    ),
    "baziLunarLocal.js": (
        "baziLunarLocal.js",
        "Reuse the shared identical equation of time; keep the source civil-time adapter and all rounding unchanged.",
    ),
    "../qimen/DunJiaBaGongRules.js": (
        "../qimen/DunJiaBaGongRules.js",
        "Export the existing interpretation formatter for the Qimen inspector. Its implementation is unchanged.",
    ),
}
SOURCE_COMMITS = {
    "baziLunarLocal.js": "b919d1f66321b10c4486748db04afd01e96fcad5",
    "../qimen/DunJiaBaGongRules.js": "0327c7477dee03831e99e927df4c121a1b1878ed",
}


def blob(revision, name):
    path = posixpath.normpath(ROOT + name)
    return subprocess.check_output(["git", "show", f"{revision}:{path}"], stderr=subprocess.PIPE)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def record():
    files = {}
    for name, (base, description) in ADAPTATIONS.items():
        commit = SOURCE_COMMITS.get(name, COMMIT)
        before = blob(commit + "^", base)
        after = blob(commit, name)
        old = before.splitlines(keepends=True)
        new = after.splitlines(keepends=True)
        offsets = [0]
        for line in new:
            offsets.append(offsets[-1] + len(line))
        changes = []
        for tag, i, j, x, y in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
            if tag != "equal":
                changes.append({"start": offsets[x], "end": offsets[y],
                                "before": base64.b64encode(b"".join(old[i:j])).decode(),
                                "after": base64.b64encode(b"".join(new[x:y])).decode()})
        restored = after
        for edit in reversed(changes):
            if restored[edit["start"]:edit["end"]] != base64.b64decode(edit["after"]):
                raise ValueError(f"Cannot reverse {name}")
            restored = restored[:edit["start"]] + base64.b64decode(edit["before"]) + restored[edit["end"]:]
        if restored != before:
            raise ValueError(f"Historical source differs for {name}")
        files[name] = {
            "baseFile": base,
            **({"sourceCommit": commit} if commit != COMMIT else {}),
            "description": description,
            "beforeSha256": sha(before),
            "afterSha256": sha(after),
            "changes": changes,
        }
    return {"sourceCommit": COMMIT, "files": files}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--output", type=Path, default=Path("web/tests/fixtures/zeri-owned-source-adaptations.json"))
    args = parser.parse_args()
    manifest = record()
    if args.check:
        if json.loads(args.output.read_text(encoding="utf-8")) != manifest:
            raise SystemExit("Zeri adapter record differs from the frozen Git blobs")
    else:
        with args.output.open("x", encoding="utf-8", newline="\n") as output:
            output.write(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"files": len(manifest["files"]), "checked": args.check}))


if __name__ == "__main__":
    main()
