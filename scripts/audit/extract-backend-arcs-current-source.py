"""Extract verified source-field overlays for historical predictive arc inputs.

Current PredictiveController forwards the original Python result unchanged.
This extraction rejects structural drift, fields outside the documented physical
coordinate/lot changes, changed object identity and changed historical inputs.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
SOURCE_SHA256 = "9b297d5d98235423bb1fec30307856c8ae42c2bdcf7cda58153b12c7b9489e6a"
GROUPS = {"planetaryarc": 31, "profection": 28, "solararc": 25}
OBJECT = re.compile(r"^/(?:natalChart/)?chart/objects/(\d+)/(ra|decl|lat|azimuth|altitudeTrue|altitudeAppa|oobDelta|declspeed|outOfBounds|aboveHorizon|eastPointLon)$")
HOUSE = re.compile(r"^/natalChart/chart/houses/(\d+)/(ra|decl)$")
LOT = re.compile(r"^/lots/(\d+)/(sign|signlon|lon|house)$")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_json(path: Path):
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)


def changes(old, new, path=""):
    if isinstance(old, dict) and isinstance(new, dict):
        result = []
        for key in sorted(old.keys() | new.keys()):
            subpath = f"{path}/{key}"
            if key not in old:
                result.append({"op": "add", "path": subpath, "after": new[key]})
            elif key not in new:
                raise ValueError(f"removed source field {subpath}")
            else:
                result.extend(changes(old[key], new[key], subpath))
        return result
    if isinstance(old, list) and isinstance(new, list):
        if len(old) != len(new):
            raise ValueError(f"source array length changed {path}")
        return [patch for index, (left, right) in enumerate(zip(old, new))
                for patch in changes(left, right, f"{path}/{index}")]
    if type(old) is type(new) and old == new or (
        isinstance(old, (int, float)) and not isinstance(old, bool)
        and isinstance(new, (int, float)) and not isinstance(new, bool) and old == new
    ):
        return []
    return [{"op": "replace", "path": path, "before": old, "after": new}]


def verify_identity(old, new, patch):
    path = patch["path"]
    obj, house, lot = OBJECT.fullmatch(path), HOUSE.fullmatch(path), LOT.fullmatch(path)
    if not any((obj, house, lot)):
        raise ValueError(f"unreviewed source difference {path}")
    if patch["op"] == "add" and (obj is None or obj.group(2) != "eastPointLon"):
        raise ValueError(f"unexpected added field {path}")
    if obj:
        chart = ["natalChart", "chart"] if path.startswith("/natalChart/") else ["chart"]
        a, b = old, new
        for key in chart:
            a, b = a[key], b[key]
        a, b = a["objects"][int(obj.group(1))], b["objects"][int(obj.group(1))]
        if a["id"] != b["id"]:
            raise ValueError(f"changed object identity {path}")
        if obj.group(2) == "eastPointLon" and a["id"] != "Asc":
            raise ValueError(f"east point attached to unexpected object {path}")
    elif house:
        index = int(house.group(1))
        if old["natalChart"]["chart"]["houses"][index]["id"] != new["natalChart"]["chart"]["houses"][index]["id"]:
            raise ValueError(f"changed house identity {path}")
    else:
        index = int(lot.group(1))
        if old["lots"][index]["id"] != "Pars Eros" or new["lots"][index]["id"] != "Pars Eros":
            raise ValueError(f"lot is not the reviewed Eros item {path}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT / ".scratch/backend-technique-completion/contract-base-source-full.json.gz")
    parser.add_argument("--output", type=Path, default=ROOT / "rust/horosa-contract/test-data/backend-arcs-current-source.json.gz")
    args = parser.parse_args()
    if sha256(args.input) != SOURCE_SHA256:
        raise SystemExit("current-source recording hash does not match reviewed capture")
    source = load_json(args.input)
    if source["git"]["head"] != "1f86099610876ae7a4ba6d8c36840a483d57c916" or source["swissephVersion"] != "2.10.03":
        raise SystemExit("unexpected reference version")
    results = []
    for group, count in GROUPS.items():
        old_path = f"rust/server-rs/tests/goldens/{group}.json.gz"
        if sha256(ROOT / old_path) != source["oldFixtureHashes"][old_path]:
            raise SystemExit(f"historical {group} fixture changed")
        old_cases = load_json(ROOT / old_path)["cases"]
        source_cases = [case for case in source["cases"] if case["group"] == group]
        if len(old_cases) != count or len(source_cases) != count:
            raise SystemExit(f"unexpected {group} case count")
        for original, case in zip(old_cases, source_cases):
            if original["status"] != 200 or case["id"] != original["id"] or case["oldRequest"] != original["request"] or not case["ok"]:
                raise SystemExit(f"{group}/{case['id']}: original input or source status differs")
            old, new = original["response"]["result"], case["pythonResponse"]
            patches = changes(old, new)
            for patch in patches:
                verify_identity(old, new, patch)
            results.append({"group": group, "id": case["id"], "request": case["oldRequest"], "patches": patches})
    result = {
        "recordingSha256": SOURCE_SHA256, "git": source["git"], "sourceHashes": source["sourceHashes"],
        "oldFixtureHashes": {f"rust/server-rs/tests/goldens/{group}.json.gz": source["oldFixtureHashes"][f"rust/server-rs/tests/goldens/{group}.json.gz"] for group in GROUPS},
        "swissephVersion": source["swissephVersion"], "swissephModuleSha256": source["swissephModuleSha256"],
        "ephemerisFilesSha256": source["ephemerisFilesSha256"], "cases": results,
    }
    encoded = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with args.output.open("xb") as raw:
        with gzip.GzipFile(fileobj=raw, mode="wb", filename="", mtime=0) as compressed:
            compressed.write(encoded)
    print(f"wrote {len(results)} source overlays to {args.output}")


if __name__ == "__main__":
    main()
