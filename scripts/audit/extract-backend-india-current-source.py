"""Extract source-supported India BFF changes with both source clocks frozen.

The independent input is recorded by record-contract-base-current-source.py.
The current Java IndiaChartController adds request GPS fields and otherwise
forwards the Python body. Historical fixtures remain unchanged.
"""
from __future__ import annotations

import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
SOURCE_SHA256 = "0118476857b1c2adab51aebd114361c3c009e79d75b5afea816de5ae25c388eb"
RECORDER_SHA256 = "375d1886e1aa6be19b7e9decb92c1994fc6754067bce577296e7275ebd17a612"
OLD_PATH = "rust/server-rs/tests/goldens/india.json.gz"
OBJECT = re.compile(r"^/chart/objects/\d+/(ra|decl|lat|azimuth|altitudeTrue|altitudeAppa|declspeed|raspeed|latspeed|eastPointLon)$")
HOUSE = re.compile(r"^/chart/houses/\d+/(ra|decl)$")
LOT = re.compile(r"^/lots/\d+/(id|lon|signlon|sign|house|dignities/(ruler|exalt|fall|exile|dayTrip|nightTrip|partTrip|term|face))$")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load(path: Path):
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)


def difference(old, new, path=""):
    if isinstance(old, dict) and isinstance(new, dict):
        result = []
        for key in sorted(old.keys() | new.keys()):
            part = key.replace("~", "~0").replace("/", "~1")
            target = f"{path}/{part}"
            if key not in old:
                result.append({"op": "add", "path": target, "after": new[key]})
            elif key not in new:
                raise ValueError(f"source removed field {target}")
            else:
                result.extend(difference(old[key], new[key], target))
        return result
    if isinstance(old, list) and isinstance(new, list):
        if len(old) != len(new):
            raise ValueError(f"source changed array length at {path}")
        return [patch for index, (left, right) in enumerate(zip(old, new))
                for patch in difference(left, right, f"{path}/{index}")]
    if type(old) is type(new) and old == new or (
        isinstance(old, (int, float)) and not isinstance(old, bool)
        and isinstance(new, (int, float)) and not isinstance(new, bool) and old == new
    ):
        return []
    return [{"op": "replace", "path": path, "before": old, "after": new}]


def allowed(patch):
    path, operation = patch["path"], patch["op"]
    if operation == "add":
        return path in ("/jyotish/yogaTable", "/jyotish/extraTables") or (
            OBJECT.fullmatch(path) and path.endswith("/eastPointLon")
        )
    return operation == "replace" and bool(
        OBJECT.fullmatch(path) or HOUSE.fullmatch(path) or LOT.fullmatch(path)
        or path.startswith("/jyotish/bhavaBala/")
        or path.startswith("/jyotish/shadbalaBphs/")
        or path.startswith("/jyotish/tajaka/")
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT / ".scratch/backend-technique-completion/contract-base-current-india-frozen.json.gz")
    parser.add_argument("--output", type=Path, default=ROOT / "rust/horosa-contract/test-data/backend-india-current-source.json.gz")
    args = parser.parse_args()
    if sha256(args.input) != SOURCE_SHA256:
        raise SystemExit("unexpected source capture hash")
    source = load(args.input)
    if source["recorderSha256"] != RECORDER_SHA256 or source["git"]["head"] != "1f86099610876ae7a4ba6d8c36840a483d57c916" or source["swissephVersion"] != "2.10.03":
        raise SystemExit("unexpected source identity")
    if sha256(ROOT / OLD_PATH) != source["oldFixtureHashes"][OLD_PATH]:
        raise SystemExit("historical India fixture changed")
    originals, cases = load(ROOT / OLD_PATH)["cases"], source["cases"]
    if len(originals) != 14 or len(cases) != 14:
        raise SystemExit("expected all 14 original inputs")
    output = []
    for original, case in zip(originals, cases):
        if case["group"] != "india" or not case["ok"] or original["status"] != 200 or case["id"] != original["id"] or case["oldRequest"] != original["request"]:
            raise SystemExit(f"source input or status differs: {case['id']}")
        if case["clockOverride"] != "2026-10-23T00:00:00 service datetime and dashas.now_at_zone":
            raise SystemExit(f"source clock basis changed: {case['id']}")
        before, after = original["response"]["result"], case["pythonResponse"]
        # The Java controller overwrites params GPS with these original Java
        # request values; these 14 BFF inputs provide neither value.
        if any(k in case["javaRequestReconstructed"] for k in ("gpsLat", "gpsLon")):
            raise SystemExit(f"unexpected non-default GPS: {case['id']}")
        after["params"]["gpsLat"] = None
        after["params"]["gpsLon"] = None
        for key in ("objects", "houses"):
            if [x["id"] for x in before["chart"][key]] != [x["id"] for x in after["chart"][key]]:
                raise SystemExit(f"chart {key} identities changed: {case['id']}")
        if Counter(x["id"] for x in before["lots"]) != Counter(x["id"] for x in after["lots"]):
            raise SystemExit(f"lot identities changed: {case['id']}")
        patches = difference(before, after)
        for patch in patches:
            if not allowed(patch):
                raise SystemExit(f"unreviewed difference {case['id']}{patch['path']}")
            if patch["op"] == "add" and patch["path"].endswith("/eastPointLon"):
                index = int(patch["path"].split("/")[3])
                if before["chart"]["objects"][index]["id"] != "Asc":
                    raise SystemExit(f"east point not on Asc: {case['id']}")
        output.append({"id": case["id"], "request": case["oldRequest"], "patches": patches})
    result = {key: source[key] for key in (
        "git", "recorderSha256", "sourceHashes", "importedReferenceModuleHashes", "oldFixtureHashes",
        "bffMapperSha256", "swissephVersion", "swissephModuleSha256", "ephemerisFilesSha256")}
    result.update(recordingSha256=SOURCE_SHA256, clockBasis="2026-10-23T00:00:00 service datetime and dashas.now_at_zone", cases=output)
    encoded = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with args.output.open("xb") as raw:
        with gzip.GzipFile(fileobj=raw, mode="wb", filename="", mtime=0) as packed:
            packed.write(encoded)
    print(f"wrote {len(output)} India source overlays to {args.output}")


if __name__ == "__main__":
    main()
