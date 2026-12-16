"""Rebuild the 3.16.1 service-test delta from two retained full original runs, never from Rust output.

python -B scripts/audit/reference-service-delta.py --captures <captures> --coverage <seed-coverage.json> [--write]
"""
import argparse
from collections import defaultdict
from decimal import Decimal
import gzip
import hashlib
import importlib
import json
from pathlib import Path

projection = importlib.import_module("project-technique-capture")
protocol = importlib.import_module("reference-protocol-fixture")
require = projection.require
ROOT = projection.ROOT
FIXTURES = ROOT / "rust/xuanyu-contract/test-data"
DATA = ROOT / "rust/xuanyu-service/test-data"
OUTPUT = DATA / "reference-service-v3161-delta.json.gz"
REVISION = "3ce47211ae9a433cc4a621d9c0496c980a8a4750"
SEED = "3c71f9d45a8d393ee18bfb9a300a5547b1f06b99"
COVERAGE = "d70eb123689c7d479d6e275f2f8b32287a1773d832e279be40400240fc5e39d6"
ARCHIVES = {
    "sky": ("technique-http-python-sky-relative", "technique-http-java-sky-relative",
            "technique-http-java-sky-relative-required"),
    "mancy": protocol.SUITES["mancy"],
    "india": tuple(f"technique-http-{side}-india-{suffix}" for suffix in ("final", "stability")
                   for side in ("python", "java")),
}
COUNTS = {"sky": 295, "mancy": 1227, "india": 304}


def encode(value):
    """Emit numeric JSON tokens without ever converting a source decimal to a binary float."""
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, dict):
        return "{" + ",".join(encode(k) + ":" + encode(value[k]) for k in sorted(value)) + "}"
    if isinstance(value, list):
        return "[" + ",".join(map(encode, value)) + "]"
    return json.dumps(value, ensure_ascii=False, allow_nan=False)


def edits(old, new, path):
    if isinstance(old, dict) and isinstance(new, dict):
        for key in sorted(old.keys() - new.keys()):
            yield ["remove", path + [key]]
        for key in sorted(new.keys() - old.keys()):
            yield ["add", path + [key], new[key]]
        for key in sorted(old.keys() & new.keys()):
            yield from edits(old[key], new[key], path + [key])
    elif isinstance(old, list) and isinstance(new, list) and len(old) == len(new):
        for i, (left, right) in enumerate(zip(old, new, strict=True)):
            yield from edits(left, right, path + [i])
    elif old != new or isinstance(old, bool) != isinstance(new, bool):
        yield ["set", path, new]


def changes(suite, kind, endpoint, baseline, first, second):
    def read(text, observed=None):
        value = json.loads(text, parse_float=Decimal) if isinstance(text, str) else text
        if kind == "python-direct" and suite != "mancy":
            value = {"ResultCode": 0, "Result": value}
        result = value.get("Result") if isinstance(value, dict) else None
        # Only the existing test's measured fields are exempt from value equality.
        if endpoint == "/planetarium/state" and isinstance(result, dict):
            timing = result.get("meta", {}).get("timingMs")
            if isinstance(timing, dict):
                timing.pop("total", None)
        if endpoint == "/india/rectify" and isinstance(result, dict) and "elapsedMs" in result:
            elapsed = result["elapsedMs"]
            require(type(elapsed) in (int, Decimal) and Decimal(elapsed).is_finite() and elapsed >= 0,
                    "Invalid original elapsedMs")
            if observed is not None:
                result["elapsedMs"] = observed
        return value

    current = read(first)
    result = current.get("Result") if isinstance(current, dict) else None
    elapsed = result.get("elapsedMs") if isinstance(result, dict) else None
    if first != second:
        require(next(edits(current, read(second, elapsed), []), None) is None, "Original responses disagree")
    patch = list(edits(read(baseline, elapsed), current, []))
    require(all(edit[1] for edit in patch), "A complete response type changed, requiring manual review")
    return patch


def find_index(index, kind, endpoint, sha, name):
    matches = index.get((kind, endpoint, sha), {})
    if name in matches:
        return matches[name]
    require(len(matches) == 1, f"Missing or ambiguous source case: {kind} {endpoint} {name}")
    return next(iter(matches.values()))


def status_change(old, first, second):
    require(first == second and all(type(v) is int and 100 <= v <= 599 for v in (old, first, second)),
            "Invalid or inconsistent original HTTP status")
    return {} if old == first else {"oldStatus": old, "httpStatus": first}


def witnesses(captures, total):
    folders = [captures / f"repetition-{n}" for n in (1, 2)]
    reports, hashes = projection.load_witnesses(folders, REVISION, SEED, COVERAGE, total)
    checkout = projection.active.inventory_tool
    source = checkout.reference_project()
    checkout.check_reference_revision(source, REVISION)
    require(reports[0]["snapshotBefore"].get("javaSourceBuildVerified") is True
            and Path(reports[0]["checkout"]["sourceRoot"]).resolve() == source, "Unverified original source build")
    logs = [(d / "observations.jsonl").read_bytes().splitlines() for d in folders]
    require(all(len(log) == total for log in logs), "Incomplete observation ledger")
    return source, folders, logs, hashes


def historical_rows(path):
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        reader = projection.historical.Recording(stream)
        meta = reader.header()
        require(meta["complete"] is True and meta["faults"] == 0 and meta["caseCount"] == meta["planned"],
                f"Incomplete archive: {path.name}")
        for index in range(meta["caseCount"]):
            if index:
                reader.punctuation(",")
            row = reader.value()
            protocol.checked_text(row)
            yield meta["source"], row
        reader.punctuation("]")
        reader.punctuation("}")


def old_sky_response(projections, filename, kind, row):
    """Apply the same source-only 3.15 patches already asserted by the historical Rust test."""
    data = json.loads(row["decodedText"], parse_float=Decimal)
    result = data if kind == "python-direct" else data["Result"]
    case = projections[row["endpoint"]]["fixtures"][filename]["cases"][row["id"]]
    require(json.loads(row["requestText"], parse_float=Decimal) == case["request"], "Projection input drift")
    patch = case["changes"]
    if isinstance(patch, dict):
        patch = [{"path": name, "value": value} for name, value in patch.items()]
    for change in patch:
        target = result
        *components, field = change["path"][1:].split("/")
        for component in components:
            target = target[component]
        if "value" in change:
            target[field] = change["value"]
        else:
            start = change["start"]
            target[field][start:start + change["delete"]] = change["items"]
    return data


def build(captures, coverage_path):
    coverage = projection.pin(coverage_path, COVERAGE)
    flat = [(e, c) for e in coverage["entries"] for c in e["cases"]]
    source, folders, logs, hashes = witnesses(captures, len(flat))
    index = defaultdict(dict)
    for pos, (entry, case) in enumerate(flat):
        key = entry["referenceKind"], entry["referenceEndpoint"], case["formalRequestSha256"]
        require(case["id"] not in index[key], "Duplicate reference case")
        index[key][case["id"]] = pos
    release = json.loads(projection.active.RELEASE.read_bytes())
    frozen = gzip.decompress((DATA / "reference-protocols.json.gz").read_bytes())
    require(protocol.sha(frozen) == release["protocolFixtureDecodedSha256"], "Historical mancy protocol drift")
    mancy = json.loads(frozen)["fixtures"]
    projections = {}
    for name in ("modern-relative-v315-protocol", "germany-v315-sky-protocol"):
        raw = gzip.decompress((FIXTURES / f"backend-{name}-projections.json.gz").read_bytes())
        data = json.loads(raw, parse_float=Decimal)
        projections[data["endpoint"]] = data

    suites = {}
    with projection.comparator(source) as compare:
        for suite, files in ARCHIVES.items():
            records, ledger = {}, hashlib.sha256()
            seen = set()
            for name in files:
                path = FIXTURES / (name + ".json.gz")
                digest = projection.file_sha(path)
                ledger.update(digest.encode())
                for kind, row in historical_rows(path):
                    endpoint, cid = row["endpoint"], row["id"]
                    key = kind + "|" + endpoint + "|" + cid
                    require(key not in seen, f"Repeated historical ID: {key}")
                    seen.add(key)
                    old, request, old_status = row["decodedText"], row["requestText"], row["httpStatus"]
                    selected = cid
                    if suite == "mancy":
                        historical = mancy[digest]["cases"][endpoint][cid]
                        request = historical.get("controlledRequest", request)
                        old = protocol.restore(old, historical.get("splice"))
                        old_status, selected = historical["httpStatus"], historical["sourceCase"]
                        require(protocol.sha(old.encode()) == historical["decodedSha256"]
                                and protocol.sha(request.encode()) == historical["requestSha256"], "Prior protocol drift")
                    elif endpoint in projections:
                        old = old_sky_response(projections, path.name, kind, row)

                    sha = protocol.sha(request.encode())
                    ledger.update((key + "|" + sha + "\n").encode())
                    pos = find_index(index, kind, endpoint, sha, selected)
                    entry, case = flat[pos]
                    responses = []
                    encrypted = []
                    for folder, log in zip(folders, logs, strict=True):
                        line = json.loads(log[pos])
                        require((line["index"], line["fullIndex"], line["sourceId"], line["caseId"], line["recording"]) ==
                                (pos, pos, entry["sourceId"], case["id"], case["recording"]), f"Wrong witness row: {key}")
                        witness = projection.formal.read_original(folder, line)
                        require((witness["kind"], witness["endpoint"], witness["requestText"]) ==
                                (kind, endpoint, request), f"Input or route changed: {key}")
                        if witness["encrypted"]:
                            encrypted.append(str(folder / line["evidence"]))
                        responses.append(witness)
                    one, two = responses
                    status = status_change(old_status, one["httpStatus"], two["httpStatus"])
                    result = compare(one, two, case["comparison"], entry, encrypted)
                    require(result["release"]["ok"], f"Unstable original response: {key}")
                    patch = changes(suite, kind, endpoint, old, one["decodedText"], two["decodedText"])
                    if patch or status:
                        records[key] = {**status, "requestSha256": sha, "fullIndex": pos, "changes": patch,
                                        "decodedSha256": [w["decodedSha256"] for w in responses]}
                print(f"{name}: {len(seen)} checked, {len(records)} changed", flush=True)
            require(len(seen) == COUNTS[suite], f"Incomplete historical suite: {suite}")
            suites[suite] = {"cases": records, "count": len(seen), "ledgerSha256": ledger.hexdigest()}
    return {"version": 1, "referenceRevision": REVISION, "coverageSha256": COVERAGE,
            "sourceReports": hashes, "suites": suites}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--captures", type=Path, required=True)
    parser.add_argument("--coverage", type=Path, required=True)
    parser.add_argument("--write", action="store_true", help="create the new fixture, refusing to replace existing data")
    args = parser.parse_args()
    for path in (args.captures, args.coverage):
        require(path.resolve(strict=True).is_relative_to(ROOT / "target") and ".data" not in path.resolve().parts,
                "Use workspace target evidence")
    raw = (encode(build(args.captures, args.coverage)) + "\n").encode()
    if args.write:
        with OUTPUT.open("xb") as stream:
            stream.write(gzip.compress(raw, compresslevel=9, mtime=0))
    else:
        require(gzip.decompress(OUTPUT.read_bytes()) == raw, "Stored service projections differ")
    print("decoded sha256:", protocol.sha(raw))


if __name__ == "__main__":
    main()
