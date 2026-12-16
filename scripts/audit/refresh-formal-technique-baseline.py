"""Propose source-only replacements when two fresh complete ordered reference runs agree."""
import argparse
from base64 import b64decode
from collections import defaultdict
from contextlib import ExitStack
import gzip
import hashlib
import importlib
import json
from pathlib import Path
import re
import sys

SHA = re.compile(r"[0-9a-f]{64}").fullmatch


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def pack_recording(meta, cases):
    # Consumers read the provenance first, then stream individual large case objects.
    wire = json.dumps({"meta": meta, "cases": cases}, ensure_ascii=False, separators=(",", ":"))
    return gzip.compress((wire + "\n").encode("utf-8"), compresslevel=9, mtime=0)


def verify_original_runs(pair, release, total):
    if len(pair) != 2 or not total:
        raise ValueError("Two completed original full replays are required")
    history = importlib.import_module("inspect-reference-recording-order")
    ids = {"python": set(), "java": set()}
    for n, report in enumerate(pair, 1):
        snapshot = report.get("snapshotBefore")
        if (report.get("schemaVersion") != 1 or report.get("sequence") != "full" or report.get("repetition") != n
                or report.get("complete") is not True or report.get("faults") != 0 or report.get("total") != total
                or report.get("referenceRevision") != release["referenceRevision"]
                or report.get("coverageSha256") != release["techniqueReplay"]["effectiveInputSha256"]["coverage"]
                or not SHA(report.get("observationsSha256", "")) or not snapshot or snapshot != report.get("snapshotAfter")
                or snapshot.get("checkout", {}).get("referenceRevision") != release["referenceRevision"]
                or any(not SHA(report.get(k, "")) or report[k] != snapshot.get(k)
                       for k in ("javaPackageProofSha256", "pythonPackageSha256"))
                or report.get("identityBefore") != report.get("identityAfter")):
            raise ValueError(f"Unverified formal source capture {n}")
        for kind in ids:
            process = history.process_key(report["identityBefore"][kind])
            if not process:
                raise ValueError(f"Unverified {kind} process")
            ids[kind].add((process[0], process[2]))
    if pair[0]["snapshotBefore"] != pair[1]["snapshotBefore"] or any(len(v) != 2 for v in ids.values()):
        raise ValueError("Different source inputs or repeated service identities")


def apply_reviewed_replacements(coverage, recipe):
    if (digest(canonical(coverage) + b"\n") != recipe["baseCoverageSha256"]
            or len(recipe["sourceReports"]) != 2 or len(set(recipe["sourceReports"])) != 2
            or not all(SHA(v) for v in recipe["sourceReports"])):
        raise ValueError("Unexpected base coverage or source report hashes")
    flat = [(entry, item) for entry in coverage["entries"] for item in entry["cases"]]
    if len(flat) != recipe["expectedCases"] or not recipe["replacements"]:
        raise ValueError("Formal request count changed or no verified replacements")
    seen, changes = set(), []
    for row in recipe["replacements"]:
        idx = row["fullIndex"]
        if type(idx) is not int or not 0 <= idx < len(flat) or idx in seen:
            raise ValueError("Invalid or repeated replacement position")
        seen.add(idx)
        entry, item = flat[idx]
        new = row["recording"]
        if ((row["sourceId"], row["caseId"]) != (entry["sourceId"], item["id"])
                or item["recording"] != row["previousRecording"]
                or digest(canonical(item["comparison"])) != row["comparisonSha256"]
                or not SHA(row["requestSha256"]) or not SHA(new.get("sha256", ""))
                or type(new.get("index")) is not int or new["index"] < 0
                or not new.get("path") or not new.get("id")):
            raise ValueError("Stale source replacement would change the selected case, input or policy")
        changes.append((item, row))
    for item, row in changes:
        item["recording"] = dict(row["recording"])
        item["formalRequestSha256"] = row["requestSha256"]


def read_original(folder, row):
    idx = row["fullIndex"]
    if row.get("evidence") != f"responses/{idx:05}.json.gz":
        raise ValueError(f"Missing original wire response at {idx}")
    raw = (folder / row["evidence"]).read_bytes()
    if digest(raw) != row["evidenceSha256"]:
        raise ValueError("Changed original wire response file")
    response = json.loads(gzip.decompress(raw))
    for name in ("index", "fullIndex", "sourceId", "caseId", "httpStatus", "rawBodySha256", "decodedSha256", "requestSha256"):
        if response[name] != row[name]:
            raise ValueError("Observation disagrees with its captured response")
    wire = b64decode(response["rawBodyBase64"], validate=True)
    if (digest(wire) != response["rawBodySha256"] or digest(response["decodedText"].encode()) != response["decodedSha256"]
            or digest(response["requestText"].encode()) != response["requestSha256"]
            or response["encrypted"] != (response["responseHeaders"].get("encrypted") == "1")
            or not response["encrypted"] and wire != response["decodedText"].encode()):
        raise ValueError("Changed original wire data or input")
    return response


def read_archived_rows(active, flat, indices):
    """Verify original requests directly in their old shards; preserve any upstream assertion."""
    history = importlib.import_module("inspect-reference-recording-order")
    files = defaultdict(dict)
    for position in indices:
        entry, case = flat[position]
        recording = case["recording"]
        files[(recording["path"], recording["sha256"])][recording["index"]] = (position, entry, recording)
    found = {}
    for (name, sha), wanted in files.items():
        path = (active.ROOT / name).resolve(strict=True)
        if not path.is_relative_to(active.ROOT) or ".data" in path.relative_to(active.ROOT).parts:
            raise ValueError("Old recording outside the workspace")
        with path.open("rb") as raw:
            if hashlib.file_digest(raw, "sha256").hexdigest() != sha:
                raise ValueError(f"Old source recording changed: {name}")
        with gzip.open(path, "rt", encoding="utf8") as stream:
            reader = history.Recording(stream)
            reader.header()
            for index in range(max(wanted) + 1):
                if index:
                    reader.punctuation(",")
                row = reader.value()
                if index not in wanted:
                    continue
                pos, entry, rec = wanted[index]
                if (row["id"] != rec["id"] or row["endpoint"] != entry["referenceEndpoint"]
                        or digest(row["requestText"].encode()) != row["requestSha256"]
                        or digest(row["decodedText"].encode()) != row["decodedSha256"]):
                    raise ValueError(f"Old source case or content changed: {name}/{index}")
                found[pos] = {"requestSha256": row["requestSha256"], "decodedSha256": row["decodedSha256"],
                              "httpStatus": row["httpStatus"]}
                if "upstreamCase" in row:
                    found[pos]["upstreamCase"] = row["upstreamCase"]
    return found


def propose(active):
    release = json.loads(active.RELEASE.read_bytes())
    recipe = release["techniqueReplay"]
    coverage = active.effective_coverage(release)
    flat = [(entry, case) for entry in coverage["entries"] for case in entry["cases"]]
    base = active.server.OUTPUT_ROOT / "technique-source-order/full"
    directories = [base / str(n) for n in (1, 2)]
    raw = [(folder / "report.json").read_bytes() for folder in directories]
    reports = [json.loads(data) for data in raw]
    verify_original_runs(reports, release, len(flat))
    compare_raw = (base / "comparison-1-2.json").read_bytes()
    compared = json.loads(compare_raw)
    digests = [digest(data) for data in raw]
    if (compared["sequence"] != "full" or compared["referenceRevision"] != release["referenceRevision"]
            or compared["coverageSha256"] != recipe["effectiveInputSha256"]["coverage"]
            or [capture["reportSha256"] for capture in compared["captures"]] != digests
            or compared["counts"]["releasePassed"] != len(flat) or compared["counts"]["total"] != len(flat)):
        raise ValueError("The two original runs must agree for every case under its current comparison policy")

    # Each row must differ from the archived answer on both live originals under the existing rule.
    affected = {r["fullIndex"]: r for r in compared["archiveDifferences"]
                if any(not observation["release"]["ok"] for observation in r["observations"])}
    archived = read_archived_rows(active, flat, affected)
    changes, groups = [], defaultdict(list)
    with ExitStack() as stack:
        logs = []
        for d, proof in zip(directories, reports, strict=True):
            file = (d / "observations.jsonl").open("rb")
            stack.enter_context(file)
            if hashlib.file_digest(file, "sha256").hexdigest() != proof["observationsSha256"]:
                raise ValueError("Full source observations changed")
            file.seek(0)
            logs.append(file)
        for idx, ((entry, item), a, b) in enumerate(zip(flat, *logs, strict=True)):
            rows = [json.loads(a), json.loads(b)]
            for row in rows:
                if (row["index"] != idx or row["fullIndex"] != idx
                        or (row["sourceId"], row["caseId"]) != (entry["sourceId"], item["id"])
                        or row["recording"] != item["recording"] or row["kind"] != entry["referenceKind"]
                        or row["endpoint"] != entry["referenceEndpoint"]):
                    raise ValueError("Source request order differs from the activity being upgraded")
            if idx not in affected:
                continue
            delta = affected[idx]
            if (not delta["referenceRepeatMatches"] or delta["policy"] != item["comparison"]
                    or delta["oldRecording"] != item["recording"] or len(delta["observations"]) != 2
                    or any(obs["release"]["ok"] for obs in delta["observations"])):
                raise ValueError(f"Source behavior not established at {idx}")
            first, second = [read_original(d, r) for d, r in zip(directories, rows, strict=True)]
            if first["requestText"] != second["requestText"] or first["httpStatus"] != second["httpStatus"]:
                raise ValueError(f"Source data changed at {idx}")
            old = archived[idx]
            if (old["requestSha256"] != first["requestSha256"] or old["decodedSha256"] != delta["archivedDecodedSha256"]
                    or any(r["archivedStatus"] != old["httpStatus"] for r in rows)):
                raise ValueError(f"The old and new reference inputs or archive identities differ at {idx}")
            # Strictly stable changed outputs are eligible. Variable source/timing policies remain separate.
            if first["decodedSha256"] != second["decodedSha256"]:
                raise ValueError(f"Changed response is not byte-reproducible in its full context at {idx}")
            key = (first["kind"], first["endpoint"])
            new_id = first["sourceId"] + "::" + first["caseId"]
            capture = {k: first[k] for k in ("endpoint", "startedUtc", "finishedUtc", "requestText", "requestSha256",
                                             "httpStatus", "responseHeaders", "encrypted", "rawBodyBase64",
                                             "rawBodySha256", "decodedText", "decodedSha256")}
            capture["id"] = new_id
            if "upstreamCase" in old:
                capture["upstreamCase"] = old["upstreamCase"]
            changes.append({"sourceId": entry["sourceId"], "caseId": item["id"], "fullIndex": idx,
                            "requestSha256": first["requestSha256"], "previousRecording": item["recording"],
                            "comparisonSha256": digest(canonical(item["comparison"])),
                            "_group": key, "_index": len(groups[key])})
            groups[key].append(capture)
    if not changes:
        raise ValueError("No independently repeated change to the archived results")
    inventory, _ = active.prepare_inputs(release)
    sources = {r["id"]: r["source"] for r in inventory["entries"]}
    proof = reports[0]
    checkout = active.inventory_tool.reference_project()
    active.inventory_tool.check_reference_revision(checkout, release["referenceRevision"])
    output = base / "reviewed"
    output.mkdir(exist_ok=True)
    generated = {}
    for number, (key, cases) in enumerate(groups.items(), 1):
        kind, _ = key
        anchor = {}
        for row in changes:
            if row["_group"] == key:
                s = sources[row["sourceId"]]
                anchor[s["path"]] = s["sha256"]
        ident = proof["identityBefore"]["java" if kind == "java-direct" else "python"]
        meta = {"complete": True, "faults": 0, "planned": len(cases), "caseCount": len(cases),
                "sourceUnchanged": True, "inputsUnchanged": True, "runtimeUnchanged": True, "source": kind,
                "sourceBuildVerified": False, "processArtifactIdentityVerified": False, "sourceHashes": anchor,
                "upstreamAssertions": {"passed":0,"failed":0}, "referenceRevision": release["referenceRevision"],
                "referenceRoot": str(checkout), "origin": "http://127.0.0.1:" + str(ident["port"]),
                "runtimeIdentity": {"process": ident}, "orderedSourceReports": digests, "startedUtc": proof["startedUtc"],
                "finishedUtc": proof["finishedUtc"]}
        if kind == "java-direct":
            meta["runtimeIdentity"]["pairedPython"] = proof["identityBefore"]["python"]
        packed = pack_recording(meta, cases)
        family = key[1].strip("/").replace("/", "-") or "root"
        filename = f"formal-order-{key[0].split('-')[0]}-{family}.json.gz"
        path = output / filename
        if path.exists() and path.read_bytes() != packed:
            raise ValueError(f"Already present capture differs: {path}")
        if not path.exists():
            with path.open("xb") as handle:
                handle.write(packed)
        generated[key] = ("rust/xuanyu-contract/test-data/" + filename, digest(packed))
    for row in changes:
        key = row.pop("_group")
        index = row.pop("_index")
        path, sha = generated[key]
        row["recording"] = {"path": path, "sha256": sha, "index": index, "id": groups[key][index]["id"]}
    proposal = {"baseCoverageSha256": recipe["effectiveInputSha256"]["coverage"], "expectedCases": len(flat),
                "sourceReports": digests, "comparisonSha256": digest(compare_raw), "replacements": changes}
    apply_reviewed_replacements(coverage, proposal)
    # No activity changes here. Print the proposed manifest fields for explicit review.
    return {"orderedBaseline": proposal, "effectiveCoverageSha256": digest(active.encoded(coverage))}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    try:
        print(json.dumps(propose(importlib.import_module("replay-active-techniques")), ensure_ascii=True, indent=2))
    except (OSError, KeyError, TypeError, ValueError) as error:
        sys.exit(f"Cannot propose an ordered reference baseline: {error}")
