"""Extract complete current-source predictive cases from an independent recording.

The input is the output of contract-base-source-probe.py --all. It contains
responses from the reference Python source, never results from the Rust code.
The extraction keeps every original request, the reconstructed source input,
the complete response, and the recording's provenance. Existing artifacts
are never overwritten.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE_SHA256 = "9b297d5d98235423bb1fec30307856c8ae42c2bdcf7cda58153b12c7b9489e6a"
GROUPS = {"givenyear312": 3, "givenyear313": 21, "persian312": 12}
OLD_FILES = {
    "givenyear312": "rust/horosa-contract/test-data/givenyear-v312-matrix.json",
    "givenyear313": "rust/horosa-contract/test-data/givenyear-v313-matrix.json.gz",
    "persian312": "rust/horosa-contract/test-data/persianchart-v312-matrix.json",
}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_json(path: Path):
    opener = gzip.open if path.name.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT / ".scratch/backend-technique-completion/contract-base-source-full.json.gz")
    parser.add_argument("--output", type=Path, default=ROOT / "rust/horosa-contract/test-data/backend-direct-current-source.json.gz")
    args = parser.parse_args()
    if sha256(args.input) != SOURCE_SHA256:
        raise SystemExit("current-source recording hash does not match the reviewed capture")
    source = load_json(args.input)
    if source["git"]["head"] != "1f86099610876ae7a4ba6d8c36840a483d57c916" or source["swissephVersion"] != "2.10.03":
        raise SystemExit("unexpected reference version")
    selected = []
    for group, expected_count in GROUPS.items():
        old_path = ROOT / OLD_FILES[group]
        if sha256(old_path) != source["oldFixtureHashes"][OLD_FILES[group]]:
            raise SystemExit(f"historical input fixture changed: {old_path}")
        old = load_json(old_path)
        old_cases = old["cases"] if isinstance(old, dict) else old
        cases = [case for case in source["cases"] if case["group"] == group]
        if len(cases) != expected_count or len(old_cases) != expected_count:
            raise SystemExit(f"unexpected {group} case count")
        for index, (old_case, case) in enumerate(zip(old_cases, cases)):
            if case["id"] != str(old_case.get("id", index)) or case["oldRequest"] != old_case["params"] or not case["ok"]:
                raise SystemExit(f"{group}/{index}: original input or source status differs")
        selected.extend(cases)
    provenance_keys = (
        "createdUtc", "source", "scope", "git", "sourceHashes", "importedReferenceModuleHashes",
        "oldFixtureHashes", "bffMapperSha256", "python", "swissephVersion", "swissephModuleSha256",
        "jsonpickleVersion", "jsonpickleModuleSha256", "ephemerisFilesSha256", "ephemerisRuntime",
    )
    result = {key: source[key] for key in provenance_keys}
    result["recordingSha256"] = SOURCE_SHA256
    result["cases"] = selected
    encoded = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with args.output.open("xb") as raw:
        with gzip.GzipFile(fileobj=raw, mode="wb", filename="", mtime=0) as compressed:
            compressed.write(encoded)
    print(f"wrote {len(selected)} source responses to {args.output}")


if __name__ == "__main__":
    main()
