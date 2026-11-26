"""Extract independently recorded analysis changes for historical BFF inputs.

Only the three Eros position fields changed across this exact 31-input corpus.
All other fields must match the original BFF recording during extraction.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE_SHA256 = "9b297d5d98235423bb1fec30307856c8ae42c2bdcf7cda58153b12c7b9489e6a"
OLD_PATH = "rust/server-rs/tests/goldens/analysis.json.gz"
CHANGED = ("/extraLots/22/lon", "/extraLots/22/sign", "/extraLots/22/signlon")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_json(path: Path):
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)


def differences(old, new, path=""):
    if isinstance(old, dict) and isinstance(new, dict):
        changes = []
        for key in old.keys() | new.keys():
            subpath = f"{path}/{key}"
            if key not in old or key not in new:
                changes.append(subpath)
            else:
                changes.extend(differences(old[key], new[key], subpath))
        return changes
    if isinstance(old, list) and isinstance(new, list):
        if len(old) != len(new):
            return [path]
        return [change for index, (left, right) in enumerate(zip(old, new))
                for change in differences(left, right, f"{path}/{index}")]
    return [] if type(old) is type(new) and old == new or (
        isinstance(old, (int, float)) and not isinstance(old, bool)
        and isinstance(new, (int, float)) and not isinstance(new, bool) and old == new
    ) else [path]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT / ".scratch/backend-technique-completion/contract-base-source-full.json.gz")
    parser.add_argument("--output", type=Path, default=ROOT / "rust/horosa-contract/test-data/backend-analysis-current-source.json.gz")
    args = parser.parse_args()
    if sha256(args.input) != SOURCE_SHA256:
        raise SystemExit("current-source recording hash does not match reviewed capture")
    source = load_json(args.input)
    old_path = ROOT / OLD_PATH
    if sha256(old_path) != source["oldFixtureHashes"][OLD_PATH]:
        raise SystemExit("historical analysis fixture changed")
    if source["git"]["head"] != "1f86099610876ae7a4ba6d8c36840a483d57c916" or source["swissephVersion"] != "2.10.03":
        raise SystemExit("unexpected reference version")
    old = load_json(old_path)["cases"]
    cases = [case for case in source["cases"] if case["group"] == "analysis"]
    if len(old) != 31 or len(cases) != 31:
        raise SystemExit("expected 31 original analysis cases")
    overlays = []
    for original, case in zip(old, cases):
        if original["status"] != 200 or case["id"] != original["id"] or case["oldRequest"] != original["request"] or not case["ok"]:
            raise SystemExit(f"analysis/{case['id']}: source input or status changed")
        old_result = original["response"]["result"]
        new_result = case["pythonResponse"]
        if sorted(differences(old_result, new_result)) != sorted(CHANGED):
            raise SystemExit(f"analysis/{case['id']}: differences extend beyond the reviewed Eros fields")
        old_eros = old_result["extraLots"][22]
        new_eros = new_result["extraLots"][22]
        if old_eros["id"] != "Pars Eros" or new_eros["id"] != "Pars Eros":
            raise SystemExit(f"analysis/{case['id']}: unexpected lot at index 22")
        patches = [{"path": path, "before": old_eros[path.rsplit('/', 1)[1]],
                    "after": new_eros[path.rsplit('/', 1)[1]]} for path in CHANGED]
        overlays.append({"id": case["id"], "request": case["oldRequest"], "patches": patches})
    result = {
        "recordingSha256": SOURCE_SHA256,
        "git": source["git"],
        "sourceHashes": source["sourceHashes"],
        "oldFixtureHashes": {OLD_PATH: source["oldFixtureHashes"][OLD_PATH]},
        "swissephVersion": source["swissephVersion"],
        "swissephModuleSha256": source["swissephModuleSha256"],
        "ephemerisFilesSha256": source["ephemerisFilesSha256"],
        "cases": overlays,
    }
    encoded = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with args.output.open("xb") as raw:
        with gzip.GzipFile(fileobj=raw, mode="wb", filename="", mtime=0) as compressed:
            compressed.write(encoded)
    print(f"wrote {len(overlays)} source overlays to {args.output}")


if __name__ == "__main__":
    main()
