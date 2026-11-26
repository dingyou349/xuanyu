"""Record reversible display edits from Git blobs without changing source goldens."""

import argparse
import difflib
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys


def git(*args):
    return subprocess.check_output(["git", *args], stderr=subprocess.PIPE)


def display_text(text):
    return re.sub(r"[\U0001F000-\U0001FAFF\u2705\u274c\uFE0F]", "", text.replace("星阙", "玄语"))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def record(commit, paths=None):
    if paths is None:
        paths = git("diff", "--name-only", commit + "^", commit, "--", "web/src/platform", "web/src/ai/original", "web/src/renderers/astroEgypt/egyptianData.js").decode().splitlines()
    files = {}
    glyphs = set()
    for name in paths:
        if not name.endswith((".js", ".jsx", ".ts", ".tsx")):
            continue
        try:
            before = git("show", commit + "^:" + name)
            after = git("show", commit + ":" + name)
        except subprocess.CalledProcessError:
            continue
        original = before.decode("utf-8").splitlines(keepends=True)
        updated = after.decode("utf-8").splitlines(keepends=True)
        if len(original) != len(updated):
            continue
        edits = []
        offset = 0
        valid = True
        for old, new in zip(original, updated):
            if old != new:
                for tag, i, j, x, y in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
                    if tag == "equal":
                        continue
                    if display_text(old[i:j]) != new[x:y]:
                        valid = False
                        break
                    edits.append({"start": offset + len(new[:x].encode("utf-8")), "from": old[i:j], "to": new[x:y]})
                if not valid:
                    break
            offset += len(new.encode("utf-8"))
        if not valid or not edits:
            continue
        restored = after
        for edit in reversed(edits):
            start = edit["start"]
            end = start + len(edit["to"].encode("utf-8"))
            if restored[start:end] != edit["to"].encode("utf-8"):
                raise ValueError("Display edit differs: " + name)
            restored = restored[:start] + edit["from"].encode("utf-8") + restored[end:]
        if restored != before:
            raise ValueError("Original Git bytes cannot be restored: " + name)
        for edit in edits:
            glyphs.update(char for char in edit["from"] if display_text(char) == "")
        files[name] = {"beforeSha256": sha(before), "afterSha256": sha(after), "operations": edits}
    return {
        "sourceCommit": commit,
        "description": "Only branding and decorative glyph removals from this recorded commit. Byte offsets refer to post-change UTF-8. Reverse these exact edits before checking unchanged historical source oracles; other releases have separate migration records.",
        "removedDisplayGlyphs": sorted(glyphs),
        "files": files,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--commit", default="60e3b135")
    parser.add_argument("--output", type=Path, default=Path("web/tests/fixtures/project-display-source-adaptations.json"))
    parser.add_argument("--check", action="store_true", help="Compare the existing record with the original Git blobs")
    args = parser.parse_args()
    manifest = record(git("rev-parse", args.commit).decode().strip())
    # This earlier display-only edit did not change again in the main commit.
    earlier_commit = "d2c296b55939761b76cc42b9a38b9eed5b9ffe5c"
    earlier_paths = [
        "web/src/platform/zeri/qizhengZeriSnapshot.js",
        "web/src/platform/fengshui/charts/EightPalaceDisk.jsx",
    ]
    earlier = record(earlier_commit, earlier_paths)
    for earlier_path in earlier_paths:
        if earlier_path in manifest["files"]:
            raise ValueError("Earlier display record overlaps the main commit")
        manifest["files"][earlier_path] = {**earlier["files"][earlier_path], "sourceCommit": earlier_commit}
    manifest["removedDisplayGlyphs"] = sorted(set(manifest["removedDisplayGlyphs"]) | set(earlier["removedDisplayGlyphs"]))
    manifest["description"] = "Only recorded branding and decorative glyph removals. sourceCommit is the main commit; per-file sourceCommit identifies an earlier edit. Byte offsets refer to post-change UTF-8. Reverse these exact edits before checking unchanged historical source oracles; other releases have separate migration records."
    if args.check:
        if json.loads(args.output.read_text(encoding="utf-8")) != manifest:
            raise SystemExit("Display adaptation record differs from the original Git blobs")
    else:
        with args.output.open("x", encoding="utf-8", newline="\n") as output:
            output.write(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"files": len(manifest["files"]), "edits": sum(len(info["operations"]) for info in manifest["files"].values()), "checked": args.check}))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
