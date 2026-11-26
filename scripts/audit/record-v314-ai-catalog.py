"""Check the AI catalogue extracted from the pinned v3.14 reference Git blob.

No reference JavaScript is executed. --write updates only the named fixture;
the default verifies its reproducibility without changing files.
"""

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess


ROOT = Path(__file__).resolve().parents[2]
COMMIT = "b22bf2d0310a779ed9d4d3b5c55071dc0130c43f"
SOURCE = "local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/utils/aiAnalysisContext/catalog.js"
FIXTURE = ROOT / "web/tests/fixtures/ai-technique-catalog-v314.json"


def literal_body(text, name, opening, closing):
    pattern = rf"export const {name} = {re.escape(opening)}(.*?)\n{re.escape(closing)};"
    match = re.search(pattern, text, re.S)
    if not match:
        raise ValueError(f"Missing literal catalogue constant: {name}")
    return re.sub(r"//[^\n]*", "", match[1])


def string_array(text, name):
    body = literal_body(text, name, "[", "]")
    values = re.findall(r"'([^'\\]*)'", body)
    remainder = re.sub(r"'[^'\\]*'", "", body)
    if re.sub(r"[\s,]", "", remainder) or not values or len(values) != len(set(values)):
        raise ValueError(f"Unsupported or duplicate array entries: {name}")
    return values


def labels(text):
    body = literal_body(text, "ANALYSIS_TECHNIQUE_LABELS", "{", "}")
    pairs = re.findall(r"\b(\w+)\s*:\s*'([^'\\]*)'", body)
    remainder = re.sub(r"\b\w+\s*:\s*'[^'\\]*'", "", body)
    if re.sub(r"[\s,]", "", remainder) or not pairs or len(pairs) != len(dict(pairs)):
        raise ValueError("Unsupported or duplicate label entries")
    return dict(pairs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference-repo", type=Path, default=ROOT.parent / "Horosa-Web-App-comprehensively-improved-Windows")
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    raw = subprocess.check_output(["git", "-C", str(args.reference_repo), "show", f"{COMMIT}:{SOURCE}"])
    text = raw.decode("utf-8")
    result = {
        "source": {
            "commit": COMMIT, "path": SOURCE,
            "gitBlob": hashlib.sha1(f"blob {len(raw)}\0".encode() + raw).hexdigest(),
            "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw),
            "extraction": "Literal catalogue constants only; no source JavaScript execution.",
        },
        "labels": labels(text),
        "chart": string_array(text, "ANALYSIS_CHART_TECHNIQUES"),
        "case": string_array(text, "ANALYSIS_CASE_TECHNIQUES"),
        "timeCastable": re.findall(r"'([^'\\]*)'", re.search(
            r"export const TIME_CASTABLE_DIVINATION = \[([^\]]+)\];", text
        )[1]),
    }
    expected = (json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    matches = FIXTURE.exists() and FIXTURE.read_bytes() == expected
    if args.write:
        FIXTURE.write_bytes(expected)
    print(json.dumps({
        "commit": COMMIT, "labels": len(result["labels"]),
        "chart": len(result["chart"]), "case": len(result["case"]),
        "reproduced": matches, "written": args.write,
    }))
    return 0 if matches or args.write else 1


if __name__ == "__main__":
    raise SystemExit(main())
