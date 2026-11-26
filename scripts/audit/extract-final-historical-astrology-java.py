"""Extract the reviewed final Java differences for 14 historical cases.

The complete existing fixture and prior Python overlay are first reconstructed;
all fourteen resulting trees must match the captured Java result after these
limited patches. This is an offline extractor: it never calls a calculation
engine or reference service and never derives expected values from Rust.
"""
from __future__ import annotations

import argparse
import base64
from collections import Counter
import copy
import gzip
import hashlib
import io
import json
import math
from pathlib import Path
import struct

ROOT = Path(__file__).resolve().parents[2]
CAPTURE = ROOT / "rust/horosa-contract/test-data/reference-final-historical-astrology-all.jsonl.gz"
DESTINATION = ROOT / "rust/horosa-contract/test-data/release-historical-astrology-final-java-overlays.json.gz"
PRIOR = ROOT / "rust/horosa-contract/test-data/release-historical-astrology-current-source-overlays.json.gz"
SOURCE = ROOT / "rust/horosa-contract/test-data/release-historical-astrology-current-source.json.gz"
SUPPLEMENT = ROOT / "rust/horosa-contract/tests/fixtures/historical-changes-v3132.json"
CAPTURE_GZ_SHA = "fec5d12b373627127ed699b9cd3ad902b4de34958cef48f78408410cbbe187f8"
CAPTURE_RAW_SHA = "15069c7b87a21bcf61f53ef196ccec20514b83d4020df51d4bb9c3076b0c3da2"
PRIOR_SHA = "409eb8f2d1f165c1d06c440a37d3ea1b8027745b1152f98f7c3750ccbecf2b75"
SOURCE_SHA = "5a51c8b970dee968fccca99850c9ca6dbfa5ce0eb8e0793a8e7ea760dccc9864"
SUPPLEMENT_SHA = "214bbf6347bc286b9987d4be7284bf8d35318ff5945cc455bc973b4de9c8c743"
BCE = "rust/astrostudycn/test-data/release-v312-bce-astrology.json"
SHARED = "rust/horosa-contract/test-data/release-v312-historical-shared.json"
OLD_HASHES = {
    BCE: "402a46a3ec60acf5bdda5c21a5b502e879f7d7b49e86a28c326ddfe6f964a1bd",
    SHARED: "52b8d2cb5fa3a3b0605470b40868a8a130e7bb6fd0eaa3ef5cc1236a6c99549e",
}
SUITE = "historical-astrology-old-input-to-java"
SPECIAL = {
    "actual-factory-nondefault-custom-signed": 258,
    "actual-marked-record-default-reset": 235,
}
LIFE_FIELDS = {"altitudeAppa", "altitudeTrue", "azimuth", "decl", "lat", "ra", "su28"}
NUMERIC_PREFIXES = ("/aspects/normalAsp/", "/chart/antiscias/", "/chart/beidou/",
                    "/chart/beiji/", "/chart/nakshatras/", "/chart/objects/",
                    "/chart/stars/", "/lots/20/", "/lots/21/")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def checked(path, expected):
    data = path.read_bytes()
    require(digest(data) == expected, f"input hash changed: {path}")
    return data


def same(a, b):
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    number = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool)
    if number(a) and number(b):
        return float(a) == float(b)
    return type(a) == type(b) and a == b


def one(rows, **keys):
    found = [row for row in rows if all(row.get(k) == v for k, v in keys.items())]
    require(len(found) == 1, f"expected one record {keys}, got {len(found)}")
    return found[0]


def escape(part):
    return str(part).replace("~", "~0").replace("/", "~1")


def pointer(value, path):
    for part in path.split("/")[1:]:
        part = part.replace("~1", "/").replace("~0", "~")
        value = value[int(part)] if isinstance(value, list) else value[part]
    return value


def apply(value, patch):
    path = patch["path"]
    parent_path, key = path.rsplit("/", 1)
    key = key.replace("~1", "/").replace("~0", "~")
    parent = pointer(value, parent_path)
    if isinstance(parent, list):
        key = int(key)
    if patch["op"] == "replace":
        require(same(parent[key], patch["before"]), f"old value changed: {path}")
        parent[key] = copy.deepcopy(patch["after"])
    elif patch["op"] == "add":
        require(isinstance(parent, dict) and key not in parent, f"already exists: {path}")
        parent[key] = copy.deepcopy(patch["after"])
    elif patch["op"] == "remove":
        require(isinstance(parent, dict) and key in parent and same(parent[key], patch["before"]),
                f"removed value changed: {path}")
        del parent[key]
    else:
        raise ValueError(f"unsupported patch: {path}")


def differences(old, new, path=""):
    if same(old, new):
        return []
    if isinstance(old, dict) and isinstance(new, dict):
        result = []
        for key in sorted(old.keys() | new.keys()):
            child = path + "/" + escape(key)
            if key not in old:
                result.append({"op": "add", "path": child, "after": new[key]})
            elif key not in new:
                result.append({"op": "remove", "path": child, "before": old[key]})
            else:
                result.extend(differences(old[key], new[key], child))
        return result
    if isinstance(old, list) and isinstance(new, list):
        require(len(old) == len(new), f"array length changed: {path}")
        return [p for i, (left, right) in enumerate(zip(old, new))
                for p in differences(left, right, f"{path}/{i}")]
    return [{"op": "replace", "path": path, "before": old, "after": new}]


def add_identity(patch, old):
    """Record nearest identified ancestor; full-tree hash guards every array."""
    path, item, prefix, selected = patch["path"], old, "", None
    for token in path.split("/")[1:-1]:
        token = token.replace("~1", "/").replace("~0", "~")
        item = item[int(token)] if isinstance(item, list) else item[token]
        prefix += "/" + escape(token)
        if isinstance(item, dict) and isinstance(item.get("id"), str):
            selected = prefix, item["id"]
    if selected:
        patch["objectPath"], patch["objectId"] = selected


def reviewed(ident, patch):
    path, op = patch["path"], patch["op"]
    if path == "/predictives/yearsystem129":
        return op == "remove"
    if ident not in SPECIAL:
        return False
    if path == "/chart/objects/12/eastPointLon":
        return op == "add"
    if path == "/chart/objects/12/su28":
        return op == "replace" and patch["before"] == "氐" and patch["after"] == "亢"
    if op != "replace" or not path.startswith(NUMERIC_PREFIXES):
        return False
    before, after = patch["before"], patch["after"]
    if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v)
           for v in (before, after)):
        return False
    if path.startswith("/chart/objects/12/") and path.rsplit("/", 1)[-1] in LIFE_FIELDS:
        return True
    return abs(float(before) - float(after)) <= 7e-8


def update_canonical(hash_object, value):
    """Hash JSON types, keys, f64 values and ordered arrays, independent of formatting."""
    def blob(data):
        hash_object.update(struct.pack(">Q", len(data)))
        hash_object.update(data)
    if value is None:
        hash_object.update(b"n")
    elif isinstance(value, bool):
        hash_object.update(b"t" if value else b"f")
    elif isinstance(value, (int, float)):
        hash_object.update(b"d" + struct.pack(">d", float(value)))
    elif isinstance(value, str):
        hash_object.update(b"s")
        blob(value.encode("utf8"))
    elif isinstance(value, list):
        hash_object.update(b"a" + struct.pack(">Q", len(value)))
        for item in value:
            update_canonical(hash_object, item)
    elif isinstance(value, dict):
        hash_object.update(b"o" + struct.pack(">Q", len(value)))
        for key in sorted(value):
            blob(key.encode("utf8"))
            update_canonical(hash_object, value[key])
    else:
        raise ValueError(f"unsupported value: {type(value)}")


def tree_hash(value):
    state = hashlib.sha256()
    update_canonical(state, value)
    return state.hexdigest()


def build():
    raw = gzip.decompress(checked(CAPTURE, CAPTURE_GZ_SHA))
    require(digest(raw) == CAPTURE_RAW_SHA, "raw capture hash changed")
    rows = [json.loads(line) for line in raw.decode("utf8").splitlines()]
    manifest, end = rows[0], rows[-1]
    require(manifest["event"] == "manifest" and manifest["format"] == "horosa-reference-final-jsonl-v1", "bad manifest")
    require(end["event"] == "completion" and end["complete"] and end["referenceSnapshotUnchanged"], "incomplete capture")
    require([end[k] for k in ("planned", "started", "responded", "decoded", "errors")] == [14, 14, 14, 14, 0], "bad counts")
    require(Counter(row["event"] for row in rows) == {"manifest": 1, "request-start": 14,
            "response": 14, "decoded": 14, "completion": 1}, "bad event counts")
    require(manifest["sourceBuildVerified"] is False and manifest["processArtifactIdentityVerified"] is False,
            "unexpected provenance flags")
    fixtures = {name: json.loads(checked(ROOT / name, sha)) for name, sha in OLD_HASHES.items()}
    supplement = json.loads(checked(SUPPLEMENT, SUPPLEMENT_SHA))
    checked(SOURCE, SOURCE_SHA)
    prior = json.loads(gzip.decompress(checked(PRIOR, PRIOR_SHA)))
    require(prior["recordingSha256"] == SOURCE_SHA and prior["historicalSupplementSha256"] == SUPPLEMENT_SHA
            and prior["oldFixtureHashes"] == OLD_HASHES, "prior provenance changed")
    require(all(manifest["inputHashes"][name] == sha for name, sha in OLD_HASHES.items())
            and manifest["inputHashes"][str(SOURCE.relative_to(ROOT)).replace("\\", "/")] == SOURCE_SHA,
            "capture input hashes changed")
    plans = manifest["cases"]
    require(len(plans) == 14 and len({(p["suite"], p["id"]) for p in plans}) == 14
            and all(p["suite"] == SUITE for p in plans), "case identity/count changed")
    indices, records = set(), []
    for plan in plans:
        ident, orig = plan["id"], plan["original"]
        name, index = orig["fixture"], orig["fixtureIndex"]
        require(name in fixtures and (name, index) not in indices, f"duplicate fixture index: {ident}")
        indices.add((name, index))
        old = fixtures[name]["cases"][index]
        require(old["id"] == ident, f"fixture order changed: {ident}")
        previous = one(prior["cases"], fixture=name, fixtureIndex=index, id=ident)
        body = plan["request"]["body"]
        require(plan["request"]["method"] == "POST" and plan["request"]["endpoint"] == "/chart"
                and same(json.loads(plan["request"]["bodyText"]), body), f"plan request changed: {ident}")
        if name == BCE:
            require(same(old["params"], orig["originalParams"]) and same(old["params"], previous["originalParams"]), f"BCE input changed: {ident}")
            rev = fixtures[name]["cacheRevision"]
            require(orig["cacheRevisionCaptured"] is True and orig["originalCacheRevision"] == rev
                    and same(body, dict(old["params"], _su28Rev=rev)), f"BCE recorded request changed: {ident}")
        else:
            require(same(old["request"], orig["originalBffRequest"]) and same(old["request"], previous["originalBffRequest"])
                    and same(old["sourceRequest"], orig["savedSourceRequest"])
                    and same(old["sourceRequest"], previous["recordedJavaInput"]), f"shared input changed: {ident}")
            require(orig["cacheRevisionCaptured"] is False and orig["originalCacheRevisionUnavailable"] is True
                    and "_su28Rev" not in body and same(body, old["sourceRequest"]), f"shared recorded request changed: {ident}")
        require(same(previous["recordedJavaInput"], body), f"prior Java request changed: {ident}")
        start = one(rows, event="request-start", suite=SUITE, id=ident)
        response = one(rows, event="response", suite=SUITE, id=ident)
        decoded = one(rows, event="decoded", suite=SUITE, id=ident)
        require(same(start["request"], plan["request"]) and response["httpStatus"] == 200
                and decoded["decodeError"] is None, f"response/request changed: {ident}")
        require(digest(base64.b64decode(response["rawBodyBase64"], validate=True)) == response["rawBodySha256"], f"body changed: {ident}")
        require(same(json.loads(decoded["decodedText"]), decoded["decodedJson"])
                and decoded["decodedJson"]["ResultCode"] == 0, f"decoded result changed: {ident}")
        final = decoded["decodedJson"]["Result"]
        expected = copy.deepcopy(old["expected"])
        if name == BCE:
            extra = supplement["bce"][ident]
            for key in ("sunRiseTime", "sunSetTime"):
                expected["chart"][key] = copy.deepcopy(extra[key])
            eros = [item for item in expected["lots"] if item["id"] == "Pars Eros"]
            require(len(eros) == 1 and extra["eros"]["id"] == "Pars Eros", f"Eros identity changed: {ident}")
            eros[0].clear()
            eros[0].update(copy.deepcopy(extra["eros"]))
        paths = set()
        for change in previous["patches"]:
            require(change["path"] not in paths, f"duplicate prior patch: {ident}")
            paths.add(change["path"])
            if "objectPath" in change:
                require(pointer(expected, change["objectPath"])["id"] == change["objectId"], f"prior object changed: {ident}")
            apply(expected, change)
        baseline_hash = tree_hash(expected)
        delta = differences(expected, final)
        require(len(delta) == SPECIAL.get(ident, 1), f"reviewed difference count changed: {ident}")
        require(len({p["path"] for p in delta}) == len(delta), f"duplicate final patch: {ident}")
        require(sum(p["path"] == "/predictives/yearsystem129" for p in delta) == 1, f"year field drift: {ident}")
        if ident in SPECIAL:
            life = {p["path"].rsplit("/", 1)[-1] for p in delta if p["path"].startswith("/chart/objects/12/")}
            require(life == LIFE_FIELDS | {"eastPointLon"} and expected["chart"]["objects"][12]["id"] == "LifeMasterDeg74",
                    f"LifeMaster fields/identity changed: {ident}")
        for change in delta:
            require(reviewed(ident, change), f"unreviewed difference: {ident}{change['path']}")
            add_identity(change, expected)
            apply(expected, change)
        require(same(expected, final), f"patched tree differs from actual Java: {ident}")
        record = {"fixture": name, "fixtureIndex": index, "id": ident, "baselineTreeSha256": baseline_hash,
                  "recordedJavaInput": copy.deepcopy(body), "patches": delta}
        if name == BCE:
            record["originalParams"] = copy.deepcopy(old["params"])
        else:
            record["originalBffRequest"] = copy.deepcopy(old["request"])
            record["savedSourceRequest"] = copy.deepcopy(old["sourceRequest"])
        records.append(record)
    require(len(indices) == 14 and sum(n == BCE for n, _ in indices) == 12
            and sum(n == SHARED for n, _ in indices) == 2, "fixture coverage changed")
    return {"format": "horosa-final-historical-astrology-java-overlays-v1", "captureCompressedSha256": CAPTURE_GZ_SHA,
            "captureSha256": CAPTURE_RAW_SHA, "priorOverlaySha256": PRIOR_SHA, "sourceSha256": SOURCE_SHA,
            "historicalSupplementSha256": SUPPLEMENT_SHA, "oldFixtureHashes": OLD_HASHES,
            "sourceBuildVerified": False, "processArtifactIdentityVerified": False, "caseCount": 14, "cases": records}


def encode(value):
    raw = (json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False) + "\n").encode("utf8")
    output = io.BytesIO()
    with gzip.GzipFile(fileobj=output, mode="wb", filename="", mtime=0, compresslevel=9) as stream:
        stream.write(raw)
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--write", action="store_true")
    action.add_argument("--check", action="store_true")
    args = parser.parse_args()
    data = encode(build())
    if args.write:
        with DESTINATION.open("xb") as stream:
            stream.write(data)
    else:
        require(DESTINATION.read_bytes() == data, "final overlay changed")
    print("14 complete Java result trees verified; overlay SHA-256", digest(data))


if __name__ == "__main__":
    main()
