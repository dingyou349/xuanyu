"""Project two independent current-source recordings onto existing tests.

The patch list retains the exact old value, exact current-source value,
requests, array order and object identity. No Rust output is read. The civil
baseline applies the pre-existing v3.13.2 Eros and clock overlays first; the
original two-second clock check continues to run in Rust. The old fixtures and
recordings are immutable, and the output must not exist.
"""
from __future__ import annotations

import argparse
import copy
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RETURN = ROOT / "rust/horosa-contract/test-data/backend-return-adapter-current-source.json.gz"
CIVIL = ROOT / "rust/horosa-contract/test-data/western-civil-current-source.json.gz"
DECIMAL_OLD = ROOT / "rust/horosa-contract/tests/fixtures/ai-return-decimal-reference-v3132.json.gz"
CIVIL_OLD = ROOT / "rust/horosa-contract/tests/fixtures/release-v312-western-civil.json"
CIVIL_OVERLAY = ROOT / "rust/horosa-contract/tests/fixtures/historical-changes-v3132.json"
HASHES = {
    RETURN: "df33458a360bfdcf2c1036d90f9ff9c32c6d612f31a590c1be94da672e882209",
    CIVIL: "ebf1daa81e39a7cf6d294bf43871abec29ab69c93ebc8bd2e7030e505afbe800",
    DECIMAL_OLD: "c8017884488ed80d634af492e4c61522d56ed92a9028fef94b4ad93f89d57ec0",
    CIVIL_OLD: "208551295f5e0e5c566a6aa63609430298b483cee29a66f5efaa9389f48ddd82",
    CIVIL_OVERLAY: "214bbf6347bc286b9987d4be7284bf8d35318ff5945cc455bc973b4de9c8c743",
}
HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"
RETURN_RECORDER = "bbe709f96427d4ea4d88dad2e04ee8924a2d01c4bb4d3d88bff076c75e3bc5a8"
CIVIL_RECORDER = "77fa80ff64e8923c2b0c9ba2a44fc2f84ada17ae9913b1c48b9237263b208059"
OLD_RETURN_MODULE = "de2ad9026f0e0e5bea9c8c649318fd5bbf5b18bf85ff5089338d1523988a4d2b"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    opener = gzip.open if path.name.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)


def check_input_hashes():
    for path, expected in HASHES.items():
        if sha(path) != expected:
            raise ValueError(f"Input changed: {path}")


def cases_by_id(recording, count, recorder):
    meta, cases = recording["metadata"], recording["cases"]
    if (meta["git"]["head"] != HEAD or meta["git"]["trackedChangesUnderReference"] != "" or
            meta["recorderSha256"] != recorder or meta["ephemerisRuntime"]["mode"] != "SWIEPH" or
            meta["swissephVersion"] != "2.10.03" or meta["jsonpickleVersion"] != "4.1.1" or
            meta["caseCount"] != count or meta["errorCount"] != 0 or len(cases) != count):
        raise ValueError("Recording provenance, version, count or error state changed")
    result = {case["id"]: case for case in cases}
    if len(result) != count or any(not c["ok"] or c["unhandledException"] for c in cases):
        raise ValueError("Duplicate IDs or failed source calls")
    return result


def esc(part):
    return str(part).replace("~", "~0").replace("/", "~1")


def get(value, parts):
    for part in parts:
        value = value[int(part)] if isinstance(value, list) else value[part]
    return value


def with_identity(patch, baseline, parts):
    # Existing source objects, houses and lots have IDs. Guard their identity
    # whenever a child is patched, so reordering cannot silently rebind it.
    for i in range(len(parts), 0, -1):
        try:
            node = get(baseline, parts[:i])
        except (KeyError, IndexError):
            continue
        if isinstance(node, dict) and isinstance(node.get("id"), str):
            patch["objectPath"] = "/" + "/".join(esc(x) for x in parts[:i])
            patch["objectId"] = node["id"]
            break
    return patch


def patches(before, after, baseline, parts=()):
    path = "" if not parts else "/" + "/".join(esc(x) for x in parts)
    if type(before) in (int, float) and type(after) in (int, float):
        if before != after:
            yield with_identity({"op": "replace", "path": path, "before": before, "after": after}, baseline, parts)
    elif isinstance(before, dict) and isinstance(after, dict):
        for key in sorted(before.keys() - after.keys()):
            yield with_identity({"op": "remove", "path": path + "/" + esc(key), "before": before[key]}, baseline, (*parts, key))
        for key in sorted(after.keys() - before.keys()):
            yield with_identity({"op": "add", "path": path + "/" + esc(key), "after": after[key]}, baseline, (*parts, key))
        for key in sorted(before.keys() & after.keys()):
            yield from patches(before[key], after[key], baseline, (*parts, key))
    elif isinstance(before, list) and isinstance(after, list) and len(before) == len(after):
        if (before and all(isinstance(v, dict) and "id" in v for v in before + after) and
                [v["id"] for v in before] != [v["id"] for v in after]):
            raise ValueError(f"Source object identity or order changed: {path}")
        for i, (a, b) in enumerate(zip(before, after)):
            yield from patches(a, b, baseline, (*parts, str(i)))
    elif type(before) != type(after) or before != after:
        yield with_identity({"op": "replace", "path": path, "before": before, "after": after}, baseline, parts)


def validate_path(group, kind, patch):
    path = patch["path"]
    if patch.get("objectPath") and path == patch["objectPath"] + "/id":
        raise ValueError(f"Unexpected object ID change: {group}/{kind}{path}")
    decimal = ("/chart/objects/", "/chart/aspects/", "/dirChart/chart/", "/dirChart/aspects/",
               "/dirChart/lots/", "/dirChart/declParallel/", "/dirChart/surround/", "/lots/")
    civil = ("/chart/chart/", "/chart/declParallel/", "/dirChart/chart/",
             "/dirChart/declParallel/", "/chart/objects/")
    if group == "decimal":
        allowed = (path == "/date" or path == "/dirParams/time" or
                   path in ("/dirChart/params/time", "/dirChart/params/birth", "/dirChart/params/pdSyncRev") or
                   any(path.startswith(prefix) for prefix in decimal))
    else:
        allowed = (path == "/dirChart/params/pdSyncRev" or any(path.startswith(prefix) for prefix in civil))
        if kind == "chart3d":
            allowed = False
        # The old clock allowance remains the test's independent assertion.
        if path.endswith("/sunRiseTime") or path.endswith("/sunSetTime"):
            allowed = False
    if not allowed:
        raise ValueError(f"Unreviewed source drift: {group}/{kind}{path}")


def verify_reconstruction(baseline, current, changeset):
    candidate = copy.deepcopy(baseline)
    seen = set()
    for patch in changeset:
        path = patch["path"]
        if path in seen or not path.startswith("/"):
            raise ValueError(f"Invalid or duplicate patch: {path}")
        seen.add(path)
        parts = [s.replace("~1", "/").replace("~0", "~") for s in path[1:].split("/")]
        if "objectPath" in patch:
            object_parts = [s.replace("~1", "/").replace("~0", "~") for s in patch["objectPath"][1:].split("/")]
            if get(candidate, object_parts).get("id") != patch["objectId"]:
                raise ValueError(f"Object identity changed: {path}")
        parent, key = get(candidate, parts[:-1]), parts[-1]
        index = int(key) if isinstance(parent, list) else key
        if patch["op"] == "add":
            if not isinstance(parent, dict) or index in parent:
                raise ValueError(f"Cannot add: {path}")
            parent[index] = copy.deepcopy(patch["after"])
        else:
            if parent[index] != patch["before"]:
                raise ValueError(f"Old value changed: {path}")
            if patch["op"] == "remove":
                if not isinstance(parent, dict):
                    raise ValueError(f"Cannot remove: {path}")
                del parent[index]
            elif patch["op"] == "replace":
                parent[index] = copy.deepcopy(patch["after"])
            else:
                raise ValueError(f"Unknown operation: {path}")
    if candidate != current:
        raise ValueError("Patch reconstruction differs from independent source response")


def replace_eros(lots, source):
    matches = [i for i, row in enumerate(lots) if row["id"] == "Pars Eros"]
    if len(matches) != 1 or source["id"] != "Pars Eros":
        raise ValueError("Unexpected legacy Pars Eros identity")
    lots[matches[0]] = copy.deepcopy(source)


def civil_baseline(row, changes, current):
    expected = copy.deepcopy(row["expected"])
    kind, ident = row["kind"], row["id"]
    if kind == "chart3d":
        return expected
    case = changes["civil"][ident]
    if kind == "lunarreturn":
        replace_eros(expected["lots"], case["eros"])
        expected["dirChart"]["params"]["pdSyncRev"] = changes["pdSyncRev"]
        chart, old = expected["dirChart"], case["dirChart"]
        live = current["dirChart"]
    else:
        chart, old, live = expected["chart"], case["chart"], current["chart"]
    for field in ("sunRiseTime", "sunSetTime"):
        if old[field] != live["chart"][field]:
            raise ValueError(f"Clock source changed; retain and review tolerance: {ident}/{field}")
        chart["chart"][field] = old[field]
    replace_eros(chart["lots"], old["eros"])
    if kind == "draconic":
        chart["params"]["draconicHouses"] = case["draconicHouses"]
    return expected


def build():
    check_input_hashes()
    returns, civils = read(RETURN), read(CIVIL)
    r = cases_by_id(returns, 20, RETURN_RECORDER)
    c = cases_by_id(civils, 10, CIVIL_RECORDER)
    if (returns["metadata"]["returnTestModuleSha256"] != OLD_RETURN_MODULE or
            returns["metadata"]["decimalInputSha256"][str(DECIMAL_OLD.relative_to(ROOT)).replace("\\", "/")] != HASHES[DECIMAL_OLD] or
            civils["metadata"]["historicalInputSha256"][str(CIVIL_OLD.relative_to(ROOT)).replace("\\", "/")] != HASHES[CIVIL_OLD] or
            civils["metadata"]["historicalInputSha256"][str(CIVIL_OVERLAY.relative_to(ROOT)).replace("\\", "/")] != HASHES[CIVIL_OVERLAY]):
        raise ValueError("Historical fixture or test provenance mismatch")
    decimal_old, civil_old, changes = read(DECIMAL_OLD), read(CIVIL_OLD), read(CIVIL_OVERLAY)
    if len(decimal_old["cases"]) != 6 or len(civil_old["cases"]) != 10:
        raise ValueError("Unexpected case count")
    output = {"decimal": [], "civil": []}
    for old in decimal_old["cases"]:
        source = r["decimal-" + old["name"]]
        if (source["nativeRequest"] != old["nativeParams"] or
                source["historicalJavaRequest"] != old["referenceParams"]):
            raise ValueError(f"Decimal input changed: {old['name']}")
        baseline = old["expected"]
        changeset = list(patches(baseline, source["pythonResponse"], baseline))
        for patch in changeset:
            validate_path("decimal", old["name"], patch)
        verify_reconstruction(baseline, source["pythonResponse"], changeset)
        output["decimal"].append({"id": old["name"], "nativeRequest": old["nativeParams"],
                                  "historicalJavaRequest": old["referenceParams"], "patches": changeset})
    for old in civil_old["cases"]:
        source = c[old["id"]]
        if (source["kind"] != old["kind"] or source["nativeRequest"] != old["request"] or
                source["historicalJavaRequest"] != old["referenceParams"] or source["endpoint"] != old["endpoint"]):
            raise ValueError(f"Civil input changed: {old['id']}")
        baseline = civil_baseline(old, changes, source["pythonResponse"])
        changeset = list(patches(baseline, source["pythonResponse"], baseline))
        for patch in changeset:
            validate_path("civil", old["kind"], patch)
        verify_reconstruction(baseline, source["pythonResponse"], changeset)
        output["civil"].append({"id": old["id"], "kind": old["kind"], "nativeRequest": old["request"],
                                "historicalJavaRequest": old["referenceParams"], "patches": changeset})
    output["metadata"] = {"source": "field deltas from independent Python recordings only",
                          "head": HEAD, "returnTestModuleSha256": OLD_RETURN_MODULE,
                          "inputSha256": {p.relative_to(ROOT).as_posix(): s for p, s in HASHES.items()},
                          "returnRecorderSha256": RETURN_RECORDER, "civilRecorderSha256": CIVIL_RECORDER,
                          "extractorSha256": sha(Path(__file__).resolve())}
    check_input_hashes()
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    if (not output.is_relative_to(ROOT.resolve()) or output.is_relative_to((ROOT / ".data").resolve()) or
            output.exists() or not output.parent.is_dir()):
        raise SystemExit("Output must be a new file in the workspace, outside .data")
    result = build()
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            packed.write((json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8"))
    print("decimal:", len(result["decimal"]), "civil:", len(result["civil"]),
          "patches:", sum(len(row["patches"]) for group in ("decimal", "civil") for row in result[group]),
          "output:", output, "sha256:", sha(output))


if __name__ == "__main__":
    main()
