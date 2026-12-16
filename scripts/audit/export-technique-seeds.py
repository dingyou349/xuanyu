#!/usr/bin/env python3
"""Export request-only seeds from the reviewed two-witness HTTP projection."""

import argparse
import gzip
import importlib
import io
import json
from pathlib import Path
import re


audit = importlib.import_module("reference-technique-coverage")
ROOT = audit.ROOT
PROJECTION = ROOT / "target/workspace-test-artifacts/backend-source-cases/v316-projected"
COMPARISON_SHA256 = "803a85644032bb58b2a5c8b494896f3373fc87f8ed6e1dda3f82326fdd754c0e"
OUTPUT = ROOT / "scripts/audit/manifests/backend-requests.v3161.json.gz"


def checked_bytes(path, expected):
    if path.is_symlink() or ".data" in path.resolve().parts:
        raise ValueError(f"Invalid projection path: {path}")
    data = path.read_bytes()
    if audit.sha256(data) != expected:
        raise ValueError(f"Digest differs: {path.name}")
    return data


def load_projection(root, expected):
    report = json.loads(checked_bytes(root / "comparison.json", expected))
    witnesses = report.get("sourceReportSha256", [])
    if (report.get("schemaVersion") != 1 or report.get("published") is not True
            or report.get("provisional") is not False or len(witnesses) != 2 or witnesses[0] == witnesses[1]
            or not all(re.fullmatch("[a-f0-9]{64}", h) for h in witnesses)
            or not re.fullmatch("[a-f0-9]{40}", report.get("referenceRevision", ""))
            or type(report.get("total")) is not int or report["total"] < 1 or report.get("releasePassed") != report["total"]):
        raise ValueError("Expected a complete published two-witness projection")
    inventory, coverage = (json.loads(checked_bytes(root / f"{key}.json", report[key + "Sha256"]))
                           for key in ("inventory", "coverage"))
    if (inventory.get("schemaVersion") != 1 or coverage.get("schemaVersion") != 1
            or coverage.get("inventoryAnchorSha256") != audit.inventory_anchor_sha256(inventory)):
        raise ValueError("Coverage inventory anchor differs")
    sources = {row["id"]: row for row in inventory["entries"] if audit.requires_technique_replay(row)}
    ids = [entry["sourceId"] for entry in coverage["entries"]]
    if len(set(ids)) != len(ids) or set(ids) != sources.keys():
        raise ValueError("Missing, repeated or unknown source")
    return report, inventory["sourceRoot"], sources, coverage["entries"]


def read_shard(path, digest, report, source_root, kind):
    data = checked_bytes(path, digest)
    with gzip.GzipFile(fileobj=io.BytesIO(data), mode="rb") as stream:
        shard = json.load(stream)
    meta, rows = shard["meta"], shard["cases"]
    checks = {
        "complete": True, "faults": 0, "source": kind, "sourceUnchanged": True, "inputsUnchanged": True,
        "processArtifactIdentityVerified": True, "runtimeUnchanged": True, "sourceBuildVerified": True,
        "referenceRevision": report["referenceRevision"], "orderedSourceReports": report["sourceReportSha256"],
        "seedCoverageSha256": report["seedCoverageSha256"], "caseCount": len(rows), "planned": len(rows),
        "upstreamAssertions": {"failed": 0, "passed": sum("upstreamCase" in row for row in rows)},
    }
    for key, expected in checks.items():
        if meta.get(key) != expected:
            raise ValueError(f"Recording {key} differs: {path.name}")
    if not audit.same_reference_root(source_root, meta["referenceRoot"]):
        raise ValueError(f"Recording source root differs: {path.name}")
    return meta, rows


def requests(root, report, source_root, sources, entries):
    previous = None
    ordinal = offset = total = 0
    rows = []
    for entry in entries:
        source_id, kind = entry["sourceId"], entry["referenceKind"]
        source = sources[source_id]
        anchor = source["source"]
        if (not entry["cases"] or audit.KINDS.get(kind) != source["language"]
                or source["paths"] and entry["referenceEndpoint"] not in source["paths"]):
            raise ValueError(f"Source route differs: {source_id}")
        seen = set()
        for item in entry["cases"]:
            case_id = item["id"]
            if not case_id or case_id in seen:
                raise ValueError(f"Missing or repeated case: {source_id}/{case_id}")
            seen.add(case_id)
            recording = item.pop("recording")
            key = (recording["path"], recording["sha256"])
            if key != previous:
                name = f"techniques-{source['language']}-{ordinal:03}.json.gz"
                if offset != len(rows) or Path(key[0]).name != name:
                    raise ValueError(f"Shard order or size differs at {name}")
                rows = []
                meta, rows = read_shard(root / name, key[1], report, source_root, kind)
                previous, ordinal, offset = key, ordinal + 1, 0
            if (meta["source"] != kind or meta["sourceHashes"].get(anchor["path"]) != anchor["sha256"]
                    or type(recording["index"]) is not int or recording["index"] != offset or offset >= len(rows)):
                raise ValueError(f"Shard source or order differs: {source_id}/{case_id}")
            row = rows[offset]
            if (row["id"] != recording["id"] or row["id"] != f"{source_id}::{case_id}"
                    or row["endpoint"] != entry["referenceEndpoint"]):
                raise ValueError(f"Recorded case identity differs: {source_id}/{case_id}")
            text = row["requestText"]
            if (row["requestSha256"] != audit.sha256(text.encode("utf-8"))
                    or item.pop("formalRequestSha256") != row["requestSha256"]):
                raise ValueError(f"Request digest differs: {source_id}/{case_id}")
            if set(item) != {"id", "scenarios", "comparison"} or not item["comparison"] or not item["scenarios"]:
                raise ValueError(f"Unexpected coverage metadata: {source_id}/{case_id}")
            item.update(requestText=text, requestSha256=row["requestSha256"])
            if "upstreamCase" in row:
                item["upstreamCase"] = row["upstreamCase"]
            offset += 1
            total += 1
    if offset != len(rows) or total != report["total"]:
        raise ValueError("Incomplete projection")
    return {"schemaVersion": 1, "entries": entries,
            "notice": "Replayable reference requests. Responses and reference-version metadata are omitted."}


def export_projection(input_dir=PROJECTION, output=OUTPUT, comparison_sha256=COMPARISON_SHA256):
    root, output = Path(input_dir).resolve(), Path(output).resolve()
    if ".data" in output.parts:
        raise ValueError("Refusing to write to user data")
    report, source_root, sources, entries = load_projection(root, comparison_sha256)
    payload = requests(root, report, source_root, sources, entries)
    raw = (json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode()
    packed = io.BytesIO()
    with gzip.GzipFile(filename=OUTPUT.name, mode="wb", fileobj=packed, mtime=0, compresslevel=9) as stream:
        stream.write(raw)
    contents = packed.getvalue()
    if output.exists():
        if output.read_bytes() != contents:
            raise ValueError(f"Existing request manifest differs: {output}")
    else:
        with output.open("xb") as stream:
            stream.write(contents)
    return {"total": report["total"], "entries": len(entries), "sha256": audit.sha256(contents),
            "contentSha256": audit.sha256(raw), "bytes": len(contents)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=PROJECTION)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    print(json.dumps(export_projection(args.input, args.output)))
