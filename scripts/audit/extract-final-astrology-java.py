"""Extract reviewed astrology test patches from complete Java /chart recordings.

This never runs the product or reference service. It verifies the frozen
inputs, requests, response bytes and source overlay, then requires the patched
historical tree to equal each actual final Java Result in full. The two
sidereal LifeMaster objects may change only the explicitly reviewed fields.
"""
from __future__ import annotations

import argparse
import base64
import copy
import gzip
import hashlib
import io
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CAPTURE = ROOT / "rust/horosa-contract/test-data/reference-final-astrology-all.jsonl.gz"
OLD = ROOT / "rust/server-rs/tests/goldens/astrology.json.gz"
OVERLAY = ROOT / "rust/horosa-contract/test-data/backend-base-current-source-overlays.json.gz"
DESTINATION = ROOT / "rust/horosa-contract/test-data/backend-final-astrology-java-overlays.json.gz"
CAPTURE_GZ_SHA256 = "c8e47cef9a8ff8bf46d4154ff3e98995c07d6cc880fc23b0e258d738f3236bba"
CAPTURE_SHA256 = "5190cd83e1f3da44199d0432fa3613efc2df6dbc6f948a50fdea7edde4942137"
OLD_SHA256 = "2250cff96fa79b0af1d8ffa9e98c44462a7244b23fdbbe265c4e0b16375a0faa"
OVERLAY_SHA256 = "e7f5567be4035693ce46648df8c4ab811a6abcb13cd02c81df9527d1fb302849"
SUITE = "astrology-old-input-to-java"
IDS = tuple([f"b{i:02d}" for i in range(1, 13)] + [
    "b01-h1", "b01-h2", "b01-h5", "b01-h8", "b01-h12", "b01-sid", "b08-h2-sid",
] + [f"b{i:02d}" for i in range(13, 19)])
SIDEREAL_INDICES = {"b01-sid": 0, "b08-h2-sid": 9}
LIFE_FIELDS = frozenset({
    "altitudeAppa", "altitudeTrue", "azimuth", "decl", "declspeed", "lat", "lon",
    "oobDelta", "ra", "raspeed", "signlon", "su28",
})


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_frozen(path, expected):
    data = path.read_bytes()
    require(digest(data) == expected, f"input digest changed: {path}")
    return data


def same(a, b):
    """Match the existing golden comparator: f64 numbers, exact keys/order."""
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(a[key], b[key]) for key in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    is_number = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
    if is_number(a) and is_number(b):
        return float(a) == float(b)
    return type(a) == type(b) and a == b


def one(rows, **criteria):
    found = [row for row in rows if all(row.get(key) == value for key, value in criteria.items())]
    require(len(found) == 1, f"expected exactly one record {criteria}; found {len(found)}")
    return found[0]


def pointer(root, path):
    value = root
    for part in path.split("/")[1:]:
        part = part.replace("~1", "/").replace("~0", "~")
        value = value[int(part)] if isinstance(value, list) else value[part]
    return value


def source_overlay(old, case):
    result = copy.deepcopy(old)
    paths = set()
    for change in case["patches"]:
        path = change["path"]
        require(path not in paths, f"duplicate prior patch: {path}")
        paths.add(path)
        if "objectPath" in change:
            obj = pointer(result, change["objectPath"])
            require(obj[change["objectIdKey"]] == change["objectId"], f"prior identity drift: {path}")
        parent_path, part = path.rsplit("/", 1)
        part = part.replace("~1", "/").replace("~0", "~")
        parent = pointer(result, parent_path)
        key = int(part) if isinstance(parent, list) else part
        if change["op"] == "replace":
            require(same(parent[key], change["before"]), f"prior old value drift: {path}")
            parent[key] = copy.deepcopy(change["after"])
        elif change["op"] == "add" and isinstance(parent, dict) and key not in parent:
            parent[key] = copy.deepcopy(change["after"])
        else:
            raise ValueError(f"unsupported prior patch: {path}")
    return result


def build():
    compressed = read_frozen(CAPTURE, CAPTURE_GZ_SHA256)
    raw = gzip.decompress(compressed)
    require(digest(raw) == CAPTURE_SHA256, "uncompressed final recording digest changed")
    rows = [json.loads(line) for line in raw.decode("utf8").splitlines()]
    old = json.loads(gzip.decompress(read_frozen(OLD, OLD_SHA256)))
    prior = json.loads(gzip.decompress(read_frozen(OVERLAY, OVERLAY_SHA256)))
    manifest, completion = rows[0], rows[-1]
    require(manifest["event"] == "manifest" and manifest["format"] == "horosa-reference-final-jsonl-v1", "bad manifest")
    require(completion["event"] == "completion" and completion["complete"]
            and completion["referenceSnapshotUnchanged"], "incomplete or changed recording")
    require([completion[k] for k in ("planned", "started", "responded", "decoded", "errors")]
            == [25, 25, 25, 25, 0], "unexpected completion counts")
    require(Counter(row["event"] for row in rows) == {
        "manifest": 1, "request-start": 25, "response": 25, "decoded": 25, "completion": 1,
    }, "unexpected event counts")
    require([case["id"] for case in manifest["cases"]] == list(IDS)
            and all(case["suite"] == SUITE for case in manifest["cases"]), "final case set/order drift")
    require([case["id"] for case in old["cases"]] == list(IDS), "historical case set/order drift")
    old_key = "rust/server-rs/tests/goldens/astrology.json.gz"
    require(manifest["inputHashes"][old_key] == OLD_SHA256
            and prior["oldFixtureHashes"][old_key] == OLD_SHA256, "historical source digest drift")
    require(manifest["sourceBuildVerified"] is False and manifest["processArtifactIdentityVerified"] is False,
            "recording provenance flags changed")

    records = []
    for ident in IDS:
        original = one(old["cases"], id=ident)
        source = one(prior["cases"], group="astrology", id=ident)
        plan = one(manifest["cases"], suite=SUITE, id=ident)
        start = one(rows, event="request-start", suite=SUITE, id=ident)
        response = one(rows, event="response", suite=SUITE, id=ident)
        decoded = one(rows, event="decoded", suite=SUITE, id=ident)
        require(original["status"] == 200 and same(original["request"], source["request"])
                and same(original["request"], plan["original"]), f"original request drift: {ident}")
        require(same(start["request"], plan["request"]) and start["request"]["endpoint"] == "/chart",
                f"sent request drift: {ident}")
        require(response["httpStatus"] == 200 and decoded["decodeError"] is None,
                f"bad final response: {ident}")
        raw_body = base64.b64decode(response["rawBodyBase64"], validate=True)
        require(digest(raw_body) == response["rawBodySha256"], f"response digest drift: {ident}")
        envelope = decoded["decodedJson"]
        require(envelope["ResultCode"] == 0 and isinstance(envelope["Result"], dict), f"bad envelope: {ident}")
        final = envelope["Result"]
        current = source_overlay(original["response"]["result"], source)
        current_objects = current["chart"]["objects"]
        final_objects = final["chart"]["objects"]
        ids = [obj["id"] for obj in current_objects]
        require(ids == [obj["id"] for obj in final_objects] and len(ids) == len(set(ids))
                and ids.count("LifeMasterDeg74") == 1, f"object identity/order drift: {ident}")

        current_predictives = current["predictives"]
        require("yearsystem129" in current_predictives and "yearsystem129" not in final["predictives"],
                f"yearsystem129 presence drift: {ident}")
        changes = [{"op": "remove", "path": "/predictives/yearsystem129",
                    "before": current_predictives.pop("yearsystem129")}]
        if ident in SIDEREAL_INDICES:
            index = SIDEREAL_INDICES[ident]
            require(ids[index] == "LifeMasterDeg74", f"LifeMaster index drift: {ident}")
            before, after = current_objects[index], final_objects[index]
            require(before.keys() == after.keys(), f"LifeMaster member set drift: {ident}")
            changed = {key for key in before if not same(before[key], after[key])}
            require(changed == LIFE_FIELDS, f"LifeMaster changed fields drift: {ident}: {changed}")
            for key in sorted(changed):
                changes.append({"op": "replace", "path": f"/chart/objects/{index}/{key}",
                                "objectPath": f"/chart/objects/{index}", "objectIdKey": "id",
                                "objectId": "LifeMasterDeg74", "before": copy.deepcopy(before[key]),
                                "after": copy.deepcopy(after[key])})
                before[key] = copy.deepcopy(after[key])
        require(same(current, final), f"unreviewed complete final tree difference: {ident}")
        records.append({"id": ident, "request": copy.deepcopy(original["request"]), "patches": changes})

    return {
        "format": "horosa-final-astrology-java-overlays-v1",
        "captureCompressedSha256": CAPTURE_GZ_SHA256, "captureSha256": CAPTURE_SHA256,
        "oldFixtureSha256": OLD_SHA256, "priorOverlaySha256": OVERLAY_SHA256,
        "sourceBuildVerified": False, "processArtifactIdentityVerified": False,
        "caseCount": len(records), "cases": records,
    }


def encode(value):
    raw = (json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode("utf8")
    output = io.BytesIO()
    with gzip.GzipFile(fileobj=output, mode="wb", filename="", mtime=0, compresslevel=9) as stream:
        stream.write(raw)
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--write", action="store_true", help="create the overlay, refusing overwrite")
    action.add_argument("--check", action="store_true", help="check the existing overlay byte for byte")
    args = parser.parse_args()
    data = encode(build())
    if args.write:
        with DESTINATION.open("xb") as output:
            output.write(data)
    else:
        require(DESTINATION.read_bytes() == data, "reviewed final overlay changed")
    print(f"25 final trees verified; 25 removals, 24 replacements; overlay SHA-256 {digest(data)}")


if __name__ == "__main__":
    main()
