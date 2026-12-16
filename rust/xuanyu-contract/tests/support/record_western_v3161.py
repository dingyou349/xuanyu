"""Rebuild Western test evidence solely from the reviewed Windows release.

Run with --seeds DIR, then use scripts/audit/capture-technique-source-order.py
--scope full --reference-revision 3ce47211ae9a433cc4a621d9c0496c980a8a4750
--runtime RUNTIME --java-proof PROOF --seed-coverage DIR/input.json
--seed-sha256 HASH --capture-dir DIR/capture --port 19210 --repetitions 1.
Repeat with public.json and DIR/public, then run with --pack DIR.
The audit tool verifies the package, listeners, exclusive database placeholder,
startup and shutdown. No Rust result is an input to this script.
"""
import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path
import struct

RUST = Path(__file__).resolve().parents[3]
DATA = RUST / "xuanyu-contract/test-data"
REV = "3ce47211ae9a433cc4a621d9c0496c980a8a4750"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encoded(obj, sort=False):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=sort, allow_nan=False).encode()


def group(name, kind, path, requests):
    cases = []
    for case_id, text in requests:
        cases.append(dict(id=case_id, requestText=text.decode(), requestSha256=sha(text)))
    return dict(sourceId=name, referenceKind=kind, referenceEndpoint=path, cases=cases)


def public_request(case):
    def coordinate(value, directions):
        minutes = math.floor(abs(value) * 60 + 0.5)
        return f"{minutes // 60}{directions[int(value < 0)]}{minutes % 60:02}"
    p = case["request"]["params"]
    raw = encoded(dict(date=p["date"], time=p["time"], zone=p["zone"],
                       lat=coordinate(p["latitude"], "ns"), lon=coordinate(p["longitude"], "ew"),
                       gender=p["gender"] == "male", hsys=p.get("hsys", 0), zodiacal=p.get("zodiacal", 0),
                       ad=1), sort=True)
    assert sha(raw) == case["sourceRequestSha256"]
    return raw


def seeds():
    def cases(name):
        return json.loads(gzip.decompress((RUST / name).read_bytes()))["cases"]
    pc = cases("server-rs/tests/endpoints/pc-operations.json.gz")
    zr = cases("xuanyu-contract/test-data/backend-zodiacal-release-original.json.gz")
    wire = cases("xuanyu-service/test-data/backend-predictive-wire-java-original.json.gz")
    public = json.loads((DATA / "reference-public-zr-defaults.json").read_bytes())["cases"]
    assert zr[0]["name"] == "default-fortune-all-levels"
    groups = [
        group("pc-analysis", "java-direct", "/astroextra/analysis",
              [(r["id"], encoded(r["request"]["body"]["params"])) for r in pc
               if r["request"]["body"]["operation"] == "astro.analysis"]),
        group("java-zr", "java-direct", "/predict/zr",
              [(r["name"], encoded(r["request"])) for r in wire if r["method"] == "zr"]
              + [(zr[0]["name"], encoded(zr[0]["request"]))]),
        group("python-zr", "python-direct", "/predict/zr",
              [(r["name"], encoded(r["request"])) for r in zr]),
    ]
    defaults = group("public-zr", "java-direct", "/predict/zr",
                     [(r["id"], public_request(r)) for r in public])
    return {"input": groups, "public": [defaults]}


def tree_digest(tree):
    # The same type tags and binary64 encoding as zodiacal_release_api.rs.
    digest = hashlib.sha256()
    def visit(value):
        if value is None or isinstance(value, bool):
            digest.update(b"n" if value is None else b"t" if value else b"f")
        elif isinstance(value, (int, float)):
            digest.update(b"d" + struct.pack(">d", value or 0.0))
        elif isinstance(value, str):
            data = value.encode()
            digest.update(b"s" + struct.pack(">I", len(data)) + data)
        elif isinstance(value, list):
            digest.update(b"[" + struct.pack(">I", len(value)))
            for item in value:
                visit(item)
        else:
            digest.update(b"{" + struct.pack(">I", len(value)))
            for key in sorted(value):
                visit(key)
                visit(value[key])
    visit(tree)
    return digest.hexdigest()


def pack(directory, groups, raw):
    report = json.loads((directory / "report.json").read_bytes())
    assert report["referenceRevision"] == REV and report["coverageSha256"] == sha(raw)
    assert report["complete"] and report["faults"] == 0 and report["retainAll"]
    assert report["snapshotBefore"] == report["snapshotAfter"]
    assert report["identityBefore"] == report["identityAfter"]
    assert report["snapshotBefore"]["javaSourceBuildVerified"] and report["released"]
    metadata = {k: report[k] for k in ("coverageSha256", "pythonPackageSha256", "javaPackageProofSha256",
                                       "referenceRevision", "total", "complete", "faults")}
    rows = []
    for entry in groups:
        for case in entry["cases"]:
            path = directory / "responses" / f"{len(rows):05}.json.gz"
            r = json.loads(gzip.decompress(path.read_bytes()))
            assert r["sourceId"] == entry["sourceId"] and r["caseId"] == case["id"]
            assert r["kind"] == entry["referenceKind"] and r["endpoint"] == entry["referenceEndpoint"]
            assert r["httpStatus"] == 200 and r["requestText"] == case["requestText"]
            assert r["requestSha256"] == case["requestSha256"] and sha(r["decodedText"].encode()) == r["decodedSha256"]
            row = {key: r[key] for key in ("sourceId", "caseId", "kind", "endpoint", "httpStatus",
                                           "requestText", "requestSha256", "decodedSha256")}
            payload = json.loads(r["decodedText"])
            if r["kind"] == "java-direct":
                assert payload["ResultCode"] == 0 and "Result" in payload
            if r["sourceId"] == "public-zr":
                row["resultSha256"] = tree_digest(payload["Result"])
                row["firstSign"] = payload["Result"]["zr"][0]["sign"]
            else:
                row["decodedText"] = r["decodedText"]
            rows.append(row)
    assert len(rows) == report["total"] == report["retainedResponses"]
    return dict(meta=metadata, cases=rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--seeds", type=Path)
    mode.add_argument("--pack", type=Path)
    args = parser.parse_args()
    for name, entries in seeds().items():
        raw = encoded(dict(schemaVersion=1, entries=entries))
        if args.seeds:
            args.seeds.mkdir(parents=True, exist_ok=True)
            path = args.seeds / f"{name}.json"
            path.write_bytes(raw)
            print(path, sha(raw))
        else:
            folder = "capture" if name == "input" else "public"
            result = pack(args.pack / folder / "repetition-1", entries, raw)
            path = DATA / f"western-{name}-v3161.json.gz"
            data = gzip.compress(encoded(result), mtime=0)
            path.write_bytes(data)
            print(path, sha(data))
