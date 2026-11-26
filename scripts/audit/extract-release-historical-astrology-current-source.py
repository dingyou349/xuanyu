"""Extract reviewed Python-source differences for 14 old astrology cases.

Only the independently recorded current Python output supplies changed values;
Java /chart additions remain from the old complete Java fixture. Every change
must match the finite reviewed whitelist and stable object identity below.
No Rust output is read. Old inputs, 3.13.2 supplements and recording are hash
guarded, and the generated patch file is created exclusively.
"""
from __future__ import annotations

import argparse
from collections import Counter
import copy
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "rust/horosa-contract/test-data/release-historical-astrology-current-source.json.gz"
SOURCE_SHA256 = "5a51c8b970dee968fccca99850c9ca6dbfa5ce0eb8e0793a8e7ea760dccc9864"
HISTORICAL = ROOT / "rust/horosa-contract/tests/fixtures/historical-changes-v3132.json"
HISTORICAL_SHA256 = "214bbf6347bc286b9987d4be7284bf8d35318ff5945cc455bc973b4de9c8c743"
OLD_FIXTURES = {
    "rust/astrostudycn/test-data/release-v312-bce-astrology.json": "402a46a3ec60acf5bdda5c21a5b502e879f7d7b49e86a28c326ddfe6f964a1bd",
    "rust/horosa-contract/test-data/release-v312-historical-shared.json": "52b8d2cb5fa3a3b0605470b40868a8a130e7bb6fd0eaa3ef5cc1236a6c99549e",
}
CUSTOM = "actual-factory-nondefault-custom-signed"
PD_FIELDS = {"pdGeometry", "pdAspectSide", "pdTradConverse", "pdIgnoreSigLat",
             "pdIgnorePromLat", "pdLunarParallax", "pdTruePosition",
             "pdSolarArcRegressive", "pdYearDays", "pdPromAspectLat"}
PHYSICAL = {"ra", "decl", "lat", "azimuth", "altitudeTrue", "altitudeAppa",
            "declspeed", "raspeed", "latspeed", "oobDelta", "outOfBounds",
            "aboveHorizon", "hayyiz", "su28"}
STAR_PHYSICAL = {"ra", "decl", "azimuth", "altitudeTrue", "altitudeAppa"}
PURPLE_FIELDS = {"lon", "signlon", "degreeGender", "monomoiria", "ninthPart", "specialDegree"}


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load(path: Path):
    if path.name.endswith(".gz"):
        with gzip.open(path, "rt", encoding="utf-8") as stream:
            return json.load(stream)
    return json.loads(path.read_text(encoding="utf-8"))


def check_array_identity(old, new, name, *, permit_duplicate_ids=False):
    if not isinstance(old, list) or not isinstance(new, list):
        raise ValueError(f"{name}: expected arrays")
    old_ids = [row.get("id") for row in old]
    new_ids = [row.get("id") for row in new]
    if (not all(isinstance(ident, str) for ident in old_ids + new_ids)
            or (not permit_duplicate_ids and len(old_ids) != len(set(old_ids))) or old_ids != new_ids):
        raise ValueError(f"{name}: missing, duplicate, or reordered identities")


def project_java(old, case):
    """Reinsert only historical Java-owned additions into the Python output."""
    new = copy.deepcopy(case["pythonResponse"])
    chart, old_chart = new["chart"], old["chart"]
    if "nongli" in chart or "predict" in new or "yearsystem129" in new["predictives"]:
        raise ValueError(f"{case['id']}: unexpected Python/Java boundary")
    if any(key in new["params"] for key in ("gpsLat", "gpsLon", "_guolaoLifeRev")):
        raise ValueError(f"{case['id']}: unexpected Python Java-only params")
    chart["nongli"] = copy.deepcopy(old_chart["nongli"])
    new["predict"] = copy.deepcopy(old["predict"])
    new["predictives"]["yearsystem129"] = copy.deepcopy(old["predictives"]["yearsystem129"])
    for key in ("gpsLat", "gpsLon"):
        new["params"][key] = copy.deepcopy(old["params"][key])
    if "guolaoLifeMode" in case["recordedJavaInput"]:
        if old["params"]["guolaoLifeMode"] != case["recordedJavaInput"]["guolaoLifeMode"]:
            raise ValueError(f"{case['id']}: old Java life mode mismatches input")
        if old["params"]["_guolaoLifeRev"] != "life_cotrans_v5_gumao_custom":
            raise ValueError(f"{case['id']}: unreviewed Java life revision")
        new["params"]["guolaoLifeMode"] = copy.deepcopy(old["params"]["guolaoLifeMode"])
        new["params"]["_guolaoLifeRev"] = copy.deepcopy(old["params"]["_guolaoLifeRev"])
    old_masters = [row for row in old_chart["objects"] if row.get("id") == "LifeMasterDeg74"]
    if len(old_masters) != 1 or any(row.get("id") == "LifeMasterDeg74" for row in chart["objects"]):
        raise ValueError(f"{case['id']}: expected one Java-only LifeMasterDeg74")
    master = copy.deepcopy(old_masters[0])
    # OnlyFourColumns inserts the Java result in longitude order. We also
    # require the old complete order to remain identical for these samples.
    index = next((i for i, row in enumerate(chart["objects"]) if row["lon"] > master["lon"]), len(chart["objects"]))
    chart["objects"].insert(index, master)
    for field in ("objects", "houses", "fixedStars", "fixedStarSu28", "su28Adjust", "su28Virtual", "beidou", "beiji", "stars"):
        # The source fixedStars catalog intentionally repeats Alcyone and
        # Unuk Alhai; retain their positions and each patch's old value.
        check_array_identity(old_chart[field], chart[field], f"{case['id']}/chart/{field}",
                             permit_duplicate_ids=field == "fixedStars")
    check_array_identity(old["lots"], new["lots"], f"{case['id']}/lots")
    return new


def pointer(s: str) -> str:
    return s.replace("~", "~0").replace("/", "~1")


def patches(old, new, path=""):
    if old == new:
        return []
    # Declination-parallel membership and ordering follow the new physical
    # equatorial frame; retain the complete independent source structure.
    if path == "/declParallel":
        return [{"op": "replace", "path": path, "before": old, "after": new}]
    if isinstance(old, dict) and isinstance(new, dict):
        result = []
        for key in sorted(old.keys() | new.keys()):
            part = path + "/" + pointer(key)
            if key not in old:
                result.append({"op": "add", "path": part, "after": new[key]})
            elif key not in new:
                raise ValueError(f"unreviewed removed field: {part}")
            else:
                result.extend(patches(old[key], new[key], part))
        return result
    if isinstance(old, list) and isinstance(new, list):
        if len(old) != len(new):
            return [{"op": "replace", "path": path, "before": old, "after": new}]
        return [patch for i, (left, right) in enumerate(zip(old, new))
                for patch in patches(left, right, f"{path}/{i}")]
    return [{"op": "replace", "path": path, "before": old, "after": new}]


def allow(case, patch, old):
    op, parts = patch["op"], patch["path"].split("/")[1:]
    if parts == ["declParallel"]:
        return op == "replace"
    if len(parts) == 2 and parts[0] == "params":
        return (op == "add" and parts[1] in PD_FIELDS) or (op == "replace" and parts[1] == "pdSyncRev")
    if len(parts) == 3 and parts[0] == "lots" and parts[1].isdigit():
        return (op == "replace" and old["lots"][int(parts[1])]["id"] == "Pars Eros"
                and parts[2] in {"lon", "sign", "signlon", "house"})
    if parts[:1] != ["chart"]:
        return False
    if len(parts) == 2 and parts[1] in ("sunRiseTime", "sunSetTime"):
        return case["fixture"].endswith("release-v312-historical-shared.json") and op == "replace"
    if len(parts) == 4 and parts[1] == "houses" and parts[2].isdigit():
        return op == "replace" and parts[3] in {"ra", "decl"}
    if len(parts) >= 4 and parts[1] == "objects" and parts[2].isdigit():
        ident = old["chart"]["objects"][int(parts[2])]["id"]
        if len(parts) == 4:
            if parts[3] == "eastPointLon":
                return op == "add" and ident == "Asc"
            return op == "replace" and (parts[3] in PHYSICAL or (case["id"] == CUSTOM and ident == "Purple Clouds" and parts[3] in PURPLE_FIELDS))
        return (case["id"] == CUSTOM and ident == "Purple Clouds" and op == "replace"
                and len(parts) == 5 and parts[3] in {"antisciaPoint", "cantisciaPoint"} and parts[4] in {"lon", "signlon"})
    if len(parts) == 4 and parts[1] in {"fixedStars", "fixedStarSu28", "su28Adjust", "beidou", "beiji"} and parts[2].isdigit():
        return case["id"] == CUSTOM and op == "replace" and parts[3] in STAR_PHYSICAL
    if len(parts) == 4 and parts[1] == "su28Virtual" and parts[2].isdigit():
        return case["id"] == CUSTOM and op == "replace" and parts[3] in {"lon", "lat", "decl", "signlon"}
    if len(parts) == 4 and parts[1:3] == ["nakshatras", "Purple Clouds"]:
        return case["id"] == CUSTOM and op == "replace" and parts[3] in {"pada", "progress", "remainingRatio"}
    if len(parts) == 4 and parts[1] == "stars" and parts[2].isdigit() and parts[3] == "stars":
        return case["id"] == CUSTOM and op == "replace" and old["chart"]["stars"][int(parts[2])]["id"] == "Purple Clouds"
    if len(parts) == 3 and parts[1] == "antiscias" and parts[2] in {"antiscia", "cantiscia"}:
        if case["id"] != CUSTOM or op != "replace":
            return False
        # Only rows involving the shifted Purple Clouds may disappear.
        return [row for row in patch["before"] if "Purple Clouds" not in row[:2]] == patch["after"]
    return False


def add_identity(patch, old):
    parts = patch["path"].split("/")[1:]
    if len(parts) >= 3 and parts[0] == "chart" and parts[1] in {"objects", "houses", "fixedStars", "fixedStarSu28", "su28Adjust", "su28Virtual", "beidou", "beiji", "stars"} and parts[2].isdigit():
        patch["objectPath"] = "/" + "/".join(parts[:3])
        patch["objectId"] = old["chart"][parts[1]][int(parts[2])]["id"]
    if len(parts) >= 2 and parts[0] == "lots" and parts[1].isdigit():
        patch["objectPath"] = "/" + "/".join(parts[:2])
        patch["objectId"] = old["lots"][int(parts[1])]["id"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    output, root = args.output.resolve(), ROOT.resolve()
    if not output.is_relative_to(root) or output.is_relative_to(root / ".data") or output.exists() or not output.parent.is_dir():
        raise SystemExit("Output must be a new workspace file outside .data")
    if digest(SOURCE) != SOURCE_SHA256 or digest(HISTORICAL) != HISTORICAL_SHA256:
        raise SystemExit("Recording or 3.13.2 supplement hash changed")
    fixtures = {}
    for name, expected in OLD_FIXTURES.items():
        if digest(root / name) != expected:
            raise SystemExit(f"Historical fixture hash changed: {name}")
        fixtures[name] = load(root / name)
    historic, recording = load(HISTORICAL), load(SOURCE)
    if recording["referenceHead"] != "1f86099610876ae7a4ba6d8c36840a483d57c916" or recording["swissephVersion"] != "2.10.03" or recording["oldFixtureHashes"] != OLD_FIXTURES:
        raise SystemExit("Unexpected current source provenance")
    cases = recording["cases"]
    if len(cases) != 14 or len({(c["fixture"], c["id"]) for c in cases}) != 14:
        raise SystemExit("Unexpected recording count or IDs")
    result, stats = [], Counter()
    for case in cases:
        if not case["ok"]:
            raise ValueError(f"{case['id']}: source handler failed")
        original = fixtures[case["fixture"]]["cases"][case["fixtureIndex"]]
        if original["id"] != case["id"]:
            raise ValueError("Fixture order/identity changed")
        if "originalParams" in case:
            if original["params"] != case["originalParams"]:
                raise ValueError(f"{case['id']}: original parameters changed")
        else:
            if original["request"] != case["originalBffRequest"] or original["sourceRequest"] != case["recordedJavaInput"]:
                raise ValueError(f"{case['id']}: original BFF/source request changed")
        old = copy.deepcopy(original["expected"])
        new = project_java(old, case)
        if "originalParams" in case:
            supplement = historic["bce"][case["id"]]
            for field in ("sunRiseTime", "sunSetTime"):
                if supplement[field] != new["chart"][field]:
                    raise ValueError(f"{case['id']}: historical allowed clock changed in current source")
                # Keep the existing 2-second comparator in the Rust test.
                old["chart"][field] = supplement[field]
            old_eros = next(row for row in old["lots"] if row["id"] == "Pars Eros")
            new_eros = next(row for row in new["lots"] if row["id"] == "Pars Eros")
            if supplement["eros"] != new_eros:
                raise ValueError(f"{case['id']}: 3.13.2 Eros differs from current source")
            old_eros.clear()
            old_eros.update(copy.deepcopy(supplement["eros"]))
        delta = patches(old, new)
        for patch in delta:
            if not allow(case, patch, old):
                raise ValueError(f"{case['id']}: unreviewed {patch['op']} {patch['path']}")
            add_identity(patch, old)
            stats[patch["path"].split("/")[1]] += 1
        result.append({"fixture": case["fixture"], "fixtureIndex": case["fixtureIndex"], "id": case["id"],
                       "originalParams": case.get("originalParams"), "originalBffRequest": case.get("originalBffRequest"),
                       "recordedJavaInput": case["recordedJavaInput"], "patches": delta})
    payload = {"recordingSha256": SOURCE_SHA256, "historicalSupplementSha256": HISTORICAL_SHA256,
               "oldFixtureHashes": OLD_FIXTURES, "referenceHead": recording["referenceHead"],
               "swissephVersion": recording["swissephVersion"], "cases": result}
    with output.open("xb") as raw:
        with gzip.GzipFile(fileobj=raw, mode="wb", filename="", mtime=0) as packed:
            packed.write(json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8"))
    print(f"Extracted {len(result)} cases, {sum(stats.values())} reviewed patches {dict(stats)} to {output}")


if __name__ == "__main__":
    main()
