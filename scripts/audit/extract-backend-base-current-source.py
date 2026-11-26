"""Extract reviewed current-source patches for historical chart and return tests.

The input is the independent Python source capture, not Rust output.  The
Java chart controller adds fields absent from Python; those are retained from
the old BFF response and are not represented as independently recorded Java.
The three solar returns whose displayed time changed are compared in full at
their changed top-level subtrees, after checking original object identities.
"""
from __future__ import annotations

import argparse
from collections import Counter
import copy
import gzip
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
SOURCE_SHA256 = "9b297d5d98235423bb1fec30307856c8ae42c2bdcf7cda58153b12c7b9489e6a"
COUNTS = {"astrology": 25, "composite": 18, "synastry": 18,
          "solarreturn": 22, "lunarreturn": 22}
DATE_CHANGES = {"b04", "b01-t1", "b01-t2"}
PD_FIELDS = {"pdGeometry", "pdAspectSide", "pdTradConverse", "pdIgnoreSigLat",
             "pdIgnorePromLat", "pdLunarParallax", "pdTruePosition",
             "pdSolarArcRegressive", "pdYearDays", "pdPromAspectLat"}
OBJECT_FIELDS = {"ra", "decl", "lat", "azimuth", "altitudeTrue", "altitudeAppa",
                 "declspeed", "raspeed", "latspeed", "oobDelta", "outOfBounds",
                 "aboveHorizon", "hayyiz", "su28", "eastPointLon"}
HORIZON_FIELDS = {"ra", "decl", "azimuth", "altitudeTrue", "altitudeAppa"}
LOT_FIELDS = {"lon", "sign", "signlon", "house"}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load(path: Path):
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)


def ids(items):
    if not isinstance(items, list) or any(not isinstance(x, dict) or not isinstance(x.get("id"), str) for x in items):
        raise ValueError("expected objects with string IDs")
    values = [x["id"] for x in items]
    if len(values) != len(set(values)):
        raise ValueError("duplicate object IDs")
    return values


def verify_identity(old, new, path, *, same_order=False):
    old_ids, new_ids = ids(old), ids(new)
    if Counter(old_ids) != Counter(new_ids) or (same_order and old_ids != new_ids):
        raise ValueError(f"source identity drift {path}")


def java_projection(group, old, source, request):
    """Keep Java-added fields in their old form, recording no new Java result."""
    new = copy.deepcopy(source)
    if group == "astrology":
        if any(k in request for k in ("doubingSu28", "guolaoZhengSidereal", "guolaoLifeMode", "guolaoSunRiseTime")):
            raise ValueError("unreviewed Java chart variation")
        if any(k in request for k in PD_FIELDS):
            raise ValueError("unreviewed Java predictive field override")
        if "nongli" in new["chart"] or "predict" in new or "yearsystem129" in new["predictives"]:
            raise ValueError("unexpected Python/Java boundary")
        master = [x for x in old["chart"]["objects"] if x.get("id") == "LifeMasterDeg74"]
        if len(master) != 1:
            raise ValueError("expected precisely one old Java life master")
        new["chart"]["nongli"] = copy.deepcopy(old["chart"]["nongli"])
        new["predict"] = copy.deepcopy(old["predict"])
        new["predictives"]["yearsystem129"] = copy.deepcopy(old["predictives"]["yearsystem129"])
        # Java inserts after the last source object's longitude <= master.lon.
        rows = new["chart"]["objects"]
        index = next((i for i, item in enumerate(rows) if item["lon"] > master[0]["lon"]), len(rows))
        rows.insert(index, copy.deepcopy(master[0]))
    if group in ("astrology", "composite"):
        for name in ("gpsLat", "gpsLon"):
            if name in new["params"] or name in request or old["params"][name] is not None:
                raise ValueError("unreviewed Java GPS projection")
            new["params"][name] = None
    return new


def pointer_part(s: str) -> str:
    return s.replace("~", "~0").replace("/", "~1")


def segments(path):
    return [p.replace("~1", "/").replace("~0", "~") for p in path.split("/")[1:]]


def allowed(group, case_id, op, path):
    parts = segments(path)
    if not parts:
        return False
    if group == "synastry":
        if parts[0] not in ("inner", "outer"):
            return False
        parts = parts[1:]
    if group in ("solarreturn", "lunarreturn") and parts and parts[0] == "secLuneReturn":
        parts = parts[1:]
    if group in ("solarreturn", "lunarreturn") and parts and parts[0] == "dirChart":
        parts = parts[1:]
    if parts == ["declParallel"]:
        return op == "replace"
    if len(parts) == 2 and parts[0] == "params" and parts[1] == "pdSyncRev":
        return op == "replace"
    if group == "astrology" and len(parts) == 2 and parts[0] == "params" and parts[1] in PD_FIELDS:
        return op == "add"
    if len(parts) == 3 and parts[0] == "lots" and parts[1].isdigit() and parts[2] in LOT_FIELDS:
        return op == "replace"
    if len(parts) == 3 and parts[0] == "orgAngles" and parts[1].isdigit():
        return (op == "add" and parts[2] == "eastPointLon") or (op == "replace" and parts[2] in HORIZON_FIELDS | {"lat"})
    if parts[:2] == ["guoStarSect", "houses"] and len(parts) == 5:
        return group == "astrology" and case_id in ("b01-sid", "b08-h2-sid") and parts[2].isdigit() and parts[3:] == ["planets", ""]
    if len(parts) == 4 and parts[:2] == ["guoStarSect", "houses"] and parts[2].isdigit() and parts[3] == "planets":
        return group == "astrology" and case_id in ("b01-sid", "b08-h2-sid") and op == "replace"
    if parts[0] != "chart":
        return False
    if group == "solarreturn" and path.startswith("/chart/") and len(parts) == 6 and parts[1] == "aspects" and parts[2].isdigit() and parts[3] == "objects" and parts[4].isdigit() and parts[5] == "delta":
        return op == "replace"
    if len(parts) == 2 and parts[1] in ("sunRiseTime", "sunSetTime", "timerStar"):
        return op == "replace"
    if len(parts) == 2 and parts[1] in ("objects", "fixedStarSu28", "su28Adjust"):
        return group == "astrology" and case_id in ("b01-sid", "b08-h2-sid") and op == "replace"
    if len(parts) == 4 and parts[1] == "objects" and parts[2].isdigit():
        virtual_fields = {"lon", "sign", "signlon", "darijan", "ninthPart", "house", "specialDegree", "su", "monomoiria", "degreeQuality"}
        solar_fields = {"lon", "signlon", "lonspeed", "latspeed", "raspeed"}
        return (op == "add" and parts[3] == "eastPointLon") or (op == "replace" and (parts[3] in OBJECT_FIELDS or (group == "astrology" and case_id in ("b01-sid", "b08-h2-sid") and parts[3] in virtual_fields) or (group == "solarreturn" and path.startswith("/chart/") and parts[3] in solar_fields)))
    if group == "astrology" and case_id in ("b01-sid", "b08-h2-sid") and len(parts) == 5 and parts[1] == "objects" and parts[2].isdigit() and parts[3] in ("mansion", "antisciaPoint", "cantisciaPoint"):
        return op == "replace" and parts[4] in {"cn", "idx", "name", "nature", "startDeg", "use", "lon", "sign", "signlon"}
    if len(parts) == 4 and parts[1] == "houses" and parts[2].isdigit() and parts[3] in ("ra", "decl"):
        return op == "replace"
    if group == "astrology" and case_id in ("b01-sid", "b08-h2-sid"):
        if len(parts) == 4 and parts[1] in ("fixedStars", "fixedStarSu28", "su28Adjust", "beiji", "beidou") and parts[2].isdigit() and parts[3] in HORIZON_FIELDS:
            return op == "replace"
        if len(parts) == 4 and parts[1] == "su28Virtual" and parts[2].isdigit() and parts[3] in {"lon", "lat", "decl", "signlon"}:
            return op == "replace"
        if len(parts) == 4 and parts[1] == "nakshatras" and parts[2] == "Purple Clouds" and parts[3] in {"index", "label", "lord", "nak28Index", "nak28Label", "nak28Name", "name", "progress", "remainingRatio"}:
            return op == "replace"
        if len(parts) == 6 and parts[1] == "stars" and parts[2].isdigit() and parts[3] == "stars" and parts[4].isdigit() and parts[5].isdigit():
            return op == "replace"
    return False


def object_parent(path):
    parts = segments(path)
    for label in ("objects", "houses", "lots", "orgAngles", "fixedStars", "fixedStarSu28", "su28Adjust", "su28Virtual", "beiji", "beidou"):
        if label in parts:
            idx = parts.index(label)
            if idx + 1 < len(parts) and parts[idx + 1].isdigit():
                return "/" + "/".join(pointer_part(x) for x in parts[:idx + 2])
    return None


def at(value, path):
    for part in segments(path):
        value = value[int(part)] if isinstance(value, list) else value[part]
    return value


def difference(old, new, group, case_id, path=""):
    if old == new:
        return []
    if path.endswith("/declParallel"):
        return [{"op": "replace", "path": path, "before": old, "after": new}]
    if isinstance(old, dict) and isinstance(new, dict):
        out = []
        for key in sorted(old.keys() | new.keys()):
            subpath = f"{path}/{pointer_part(key)}"
            if key not in old:
                out.append({"op": "add", "path": subpath, "after": new[key]})
            elif key not in new:
                raise ValueError(f"unexpected removed field {group}/{case_id}{subpath}")
            else:
                out.extend(difference(old[key], new[key], group, case_id, subpath))
        return out
    if isinstance(old, list) and isinstance(new, list):
        if len(old) != len(new):
            if allowed(group, case_id, "replace", path):
                return [{"op": "replace", "path": path, "before": old, "after": new}]
            raise ValueError(f"unexpected array length {group}/{case_id}{path}")
        if old and all(isinstance(v, dict) and isinstance(v.get("id"), str) for v in old + new):
            old_ids = [v["id"] for v in old]
            new_ids = [v["id"] for v in new]
            if len(set(old_ids)) == len(old_ids) and len(set(new_ids)) == len(new_ids) and old_ids != new_ids:
                verify_identity(old, new, path)
                if not allowed(group, case_id, "replace", path):
                    raise ValueError(f"unexpected object order {group}/{case_id}{path}")
                # Even a reordered array cannot hide an unaudited field change.
                by_id = {row["id"]: row for row in new}
                for index, row in enumerate(old):
                    logical = f"{path}/{index}"
                    for patch in difference(row, by_id[row["id"]], group, case_id, logical):
                        if not allowed(group, case_id, patch["op"], patch["path"]):
                            raise ValueError(f"unreviewed reordered field {group}/{case_id}{patch['path']}")
                        verify_virtual_point_change(group, case_id, patch["path"], row["id"])
                return [{"op": "replace", "path": path, "before": old, "after": new}]
        return [patch for i, (a, b) in enumerate(zip(old, new))
                for patch in difference(a, b, group, case_id, f"{path}/{i}")]
    return [{"op": "replace", "path": path, "before": old, "after": new}]


def verify_virtual_point_change(group, case_id, path, identity):
    parts = segments(path)
    if group != "astrology" or case_id not in ("b01-sid", "b08-h2-sid") or parts[:2] != ["chart", "objects"] or len(parts) < 4:
        return
    if parts[3] not in OBJECT_FIELDS and identity != "Purple Clouds":
        raise ValueError(f"nonphysical sidereal change is not Purple Clouds: {case_id}{path} {identity}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT / ".scratch/backend-technique-completion/contract-base-source-full.json.gz")
    parser.add_argument("--output", type=Path, default=ROOT / "rust/horosa-contract/test-data/backend-base-current-source-overlays.json.gz")
    args = parser.parse_args()
    if sha256(args.input) != SOURCE_SHA256:
        raise SystemExit("unexpected source capture SHA-256")
    source = load(args.input)
    if source["git"]["head"] != "1f86099610876ae7a4ba6d8c36840a483d57c916" or source["swissephVersion"] != "2.10.03":
        raise SystemExit("unexpected source identity")
    results = []
    stats = Counter()
    for group, count in COUNTS.items():
        old_path = f"rust/server-rs/tests/goldens/{group}.json.gz"
        old_sha = sha256(ROOT / old_path)
        if old_sha != source["oldFixtureHashes"][old_path]:
            raise SystemExit(f"historical fixture changed: {group}")
        originals = load(ROOT / old_path)["cases"]
        cases = [case for case in source["cases"] if case["group"] == group]
        if len(originals) != count or len(cases) != count:
            raise SystemExit(f"unexpected {group} case count")
        for original, case in zip(originals, cases):
            ident = case["id"]
            if original["status"] != 200 or not case["ok"] or ident != original["id"] or case["oldRequest"] != original["request"]:
                raise SystemExit(f"{group}/{ident}: original input or status drift")
            old = original["response"]["result"]
            new = java_projection(group, old, case["pythonResponse"], case["javaRequestReconstructed"])
            parents = [("", old, new)] if group != "synastry" else [(k, old[k], new[k]) for k in ("inner", "outer")]
            for prefix, before, after in parents:
                if group in ("solarreturn", "lunarreturn"):
                    contexts = [("", before, after)] + ([("secLuneReturn", before["secLuneReturn"], after["secLuneReturn"])] if "secLuneReturn" in before and "secLuneReturn" in after else [])
                else:
                    contexts = [("", before, after)]
                for suffix, left, right in contexts:
                    verify_identity(left["chart"]["objects"], right["chart"]["objects"], f"{group}/{ident}/{prefix}/{suffix}/chart/objects")
                    if "houses" in left["chart"]:
                        verify_identity(left["chart"]["houses"], right["chart"]["houses"], f"{group}/{ident}/houses")
                    verify_identity(left["lots"], right["lots"], f"{group}/{ident}/lots", same_order=True)
                    if "dirChart" in left:
                        verify_identity(left["dirChart"]["chart"]["objects"], right["dirChart"]["chart"]["objects"], f"{group}/{ident}/dirChart/objects")
                        verify_identity(left["dirChart"]["chart"]["houses"], right["dirChart"]["chart"]["houses"], f"{group}/{ident}/dirChart/houses")
                        verify_identity(left["dirChart"]["lots"], right["dirChart"]["lots"], f"{group}/{ident}/dirChart/lots", same_order=True)
                    if "orgAngles" in left:
                        verify_identity(left["orgAngles"], right["orgAngles"], f"{group}/{ident}/orgAngles", same_order=True)
            if group == "solarreturn" and ident in DATE_CHANGES:
                if old["date"] == new["date"] or old["pos"] != new["pos"] or old.keys() != new.keys():
                    raise ValueError(f"unreviewed solar timestamp projection {ident}")
                patches = [{"op": "replace", "path": f"/{key}", "before": old[key], "after": new[key]}
                           for key in ("date", "chart", "dirParams", "lots", "dirChart") if old[key] != new[key]]
            else:
                if group in ("solarreturn", "lunarreturn") and old["date"] != new["date"]:
                    raise ValueError(f"unreviewed changed timestamp {group}/{ident}")
                patches = difference(old, new, group, ident)
                for patch in patches:
                    if not allowed(group, ident, patch["op"], patch["path"]):
                        raise ValueError(f"unreviewed difference {group}/{ident}{patch['path']}")
                    parent = object_parent(patch["path"])
                    if parent:
                        before_obj, after_obj = at(old, parent), at(new, parent)
                        identity_key = "id" if "id" in before_obj else "natalId" if "natalId" in before_obj else None
                        if identity_key is None or before_obj.get(identity_key) != after_obj.get(identity_key):
                            raise ValueError(f"object identity drift {group}/{ident}{parent}")
                        verify_virtual_point_change(group, ident, patch["path"], before_obj[identity_key])
                        if patch["op"] == "add" and patch["path"].endswith("/eastPointLon") and before_obj["id"] != "Asc":
                            raise ValueError(f"east point belongs only to Asc: {group}/{ident}{parent}")
                        patch["objectPath"] = parent
                        patch["objectIdKey"] = identity_key
                        patch["objectId"] = before_obj[identity_key]
            stats[group] += len(patches)
            results.append({"group": group, "id": ident, "request": case["oldRequest"], "patches": patches})
    result = {key: source[key] for key in ("git", "sourceHashes", "importedReferenceModuleHashes", "oldFixtureHashes", "swissephVersion", "swissephModuleSha256", "ephemerisFilesSha256")}
    result.update(recordingSha256=SOURCE_SHA256, cases=results)
    data = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with args.output.open("xb") as raw:
        with gzip.GzipFile(fileobj=raw, mode="wb", filename="", mtime=0) as packed:
            packed.write(data)
    print(f"wrote {len(results)} source cases, patch counts {dict(stats)}, to {args.output}")


if __name__ == "__main__":
    main()
