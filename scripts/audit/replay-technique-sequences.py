"""Replay recorded, ordered reference interactions against fresh instances of the actual local server."""
import argparse
from base64 import b64decode
from collections import defaultdict
from contextlib import closing
from decimal import Decimal
import gzip
import hashlib
from http.client import HTTPConnection
import importlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.request import ProxyHandler, build_opener

active = importlib.import_module("replay-active-techniques")
history = importlib.import_module("inspect-reference-recording-order")
calendar = importlib.import_module("replay-upstream-calendar-junit")

unique_object = importlib.import_module("reference-system-clock").unique_object
server = active.server
ROOT = active.ROOT
PORT = 18977
SHA = re.compile(r"[0-9a-f]{64}").fullmatch


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def parse_json(text):
    def invalid(value):
        raise ValueError(f"Invalid JSON number: {value}")
    return json.loads(text, parse_float=Decimal, parse_constant=invalid, object_pairs_hook=unique_object)


def order_digest(rows):
    order = [[row["sourceId"], row["caseId"], row["requestSha256"]] for row in rows]
    return digest(active.encoded(order))


def verify_source_pair(reports, name, size, fixture):
    if len(reports) != 2:
        raise ValueError("Two independent original runs are required")
    identities = {"java": set(), "python": set()}
    keys = ("referenceRevision", "pythonPackageSha256", "javaPackageProofSha256")
    for n, report in enumerate(reports, 1):
        if (report.get("schemaVersion") != 1 or report.get("sequence") != name or report.get("repetition") != n
                or report.get("total") != size or report.get("retainedResponses") != size
                or report.get("complete") is not True or report.get("faults") != 0
                or any(report.get(key) != fixture[key] for key in keys)):
            raise ValueError(f"Incomplete or mismatched upstream run {name}/{n}")
        snap = report.get("snapshotBefore")
        if (not snap or report.get("snapshotAfter") != snap or report.get("checkout") != snap.get("checkout")
                or snap["checkout"].get("referenceRevision") != fixture["referenceRevision"]
                or any(snap.get(key) != fixture[key] for key in keys[1:])
                or report.get("identityBefore") != report.get("identityAfter")):
            raise ValueError(f"Source or runtime identity drift in {name}/{n}")
        for runtime in identities:
            ident = history.process_key(report["identityBefore"][runtime])
            if ident is None:
                raise ValueError(f"Unverified {runtime} service at {name}/{n}")
            identities[runtime].add((ident[0], ident[2]))
    if any(len(witnesses) != 2 for witnesses in identities.values()):
        raise ValueError("The two upstream sequences reused a reference process")


def check_source_row(case, original, index, full_index, kind, endpoint):
    if (any(original.get(key) != case[key] for key in ("sourceId", "caseId", "requestText", "requestSha256", "httpStatus"))
            or (original.get("index"), original.get("fullIndex"), original.get("kind"), original.get("endpoint"))
            != (index, full_index, kind, endpoint)):
        raise ValueError(f"Reference request or status changed at {case['caseId']}")
    decoded = original["decodedText"].encode("utf-8")
    wire = b64decode(original["rawBodyBase64"], validate=True)
    encrypted = original["responseHeaders"].get("encrypted") == "1"
    if (digest(decoded) != original["decodedSha256"] or digest(wire) != original["rawBodySha256"]
            or encrypted != original["encrypted"] or not encrypted and wire != decoded
            or digest(original["requestText"].encode("utf-8")) != original["requestSha256"]):
        raise ValueError(f"Damaged reference HTTP evidence at {case['caseId']}")
    if original["decodedSha256"] != case["decodedSha256"]:
        difference = next(server.differences(parse_json(case["decodedText"]), parse_json(decoded)), None)
        if difference:
            raise ValueError(f"Original sequence changed at {case['caseId']} {difference}")


def check_sources(release, groups):
    recipe = release["techniqueSequences"]
    fixture = active.pinned_json(recipe["path"], recipe["sha256"], active.audit.read_workspace_file)
    coverage = active.effective_coverage(release)
    positions = {}
    for entry in coverage["entries"]:
        for item in entry["cases"]:
            key = (entry["sourceId"], item["id"])
            if key in positions:
                raise ValueError("Duplicate case in the active coverage")
            positions[key] = (len(positions), entry["referenceKind"], entry["referenceEndpoint"])
    checked = {}
    for name, cases in groups.items():
        reports, hashes, encrypted = [], [], []
        for repeat in (1, 2):
            folder = server.OUTPUT_ROOT / "technique-source-order" / name / str(repeat)
            raw_report = (folder / "report.json").read_bytes()
            report = json.loads(raw_report)
            reports.append(report)
            hashes.append(digest(raw_report))
            log = (folder / "observations.jsonl").read_bytes()
            if (report.get("complete") is not True or report.get("observationsSha256") != digest(log)
                    or report.get("coverageSha256") != recipe.get("capturedCoverageSha256", release["techniqueReplay"]["effectiveInputSha256"]["coverage"])
                    or not active.audit.same_reference_root(report["checkout"]["sourceRoot"],
                                                            str(active.inventory_tool.reference_project()))):
                raise ValueError(f"Unverified observations for {name}/{repeat}")
            for index, ((case, _, _), line) in enumerate(zip(cases, log.splitlines(), strict=True)):
                row = json.loads(line)
                if row["evidence"] != f"responses/{index:05}.json.gz":
                    raise ValueError("Missing ordered wire response")
                response = (folder / row["evidence"]).read_bytes()
                if digest(response) != row["evidenceSha256"]:
                    raise ValueError("Changed source response file")
                original = json.loads(gzip.decompress(response))
                if any(row[key] != original[key] for key in ("index", "fullIndex", "sourceId", "caseId", "requestSha256",
                                                               "httpStatus", "decodedSha256", "rawBodySha256")):
                    raise ValueError("Source response differs from its observation")
                check_source_row(case, original, index, *positions[(case["sourceId"], case["caseId"])])
                if original["encrypted"]:
                    encrypted.append(original)
        verify_source_pair(reports, name, len(cases), fixture)
        pins = recipe["groups"][name].get("sourceReportSha256")
        if pins is not None and hashes != pins:
            raise ValueError(f"Source reports for {name} differ from release pins")
        if encrypted:
            source = active.inventory_tool.reference_project() / "astrostudyui/src"
            packets = [{"encrypted": True, "text": b64decode(row["rawBodyBase64"]).decode("utf-8")} for row in encrypted]
            texts = json.loads(subprocess.check_output(["node", str(ROOT / "scripts/audit/lib/reference-system-decoder.cjs"), str(source)],
                                                       input=active.encoded(packets), timeout=120))
            if texts != [row["decodedText"] for row in encrypted]:
                raise ValueError(f"The upstream decoder differs from stored responses in {name}")
        checked[name] = hashes
    return checked


def validate_case(case, route, rule):
    if (route.get("adapter") != "native-endpoint" or not isinstance(route.get("endpoint"), str)
            or case.get("route", route["endpoint"]) != route["endpoint"]):
        raise ValueError("Sequence route differs from the active native mapping")
    if rule not in (active.FULL_RESPONSE, {**active.FULL_RESPONSE, "candidatePointer": "/Result"}):
        raise ValueError("Ordered cases require exact complete JSON with original array order")
    if type(case.get("httpStatus")) is not int or not 100 <= case["httpStatus"] <= 599:
        raise ValueError("Missing source HTTP status")
    for text_key, hash_key in (("requestText", "requestSha256"), ("decodedText", "decodedSha256")):
        if digest(case[text_key].encode("utf-8")) != case[hash_key]:
            raise ValueError(f"Corrupt {text_key} for {case['caseId']}")


def compare_case(case, route, rule, send):
    validate_case(case, route, rule)
    original = parse_json(case["decodedText"])
    outgoing = (b'{"endpoint":' + json.dumps(route["endpoint"]).encode("ascii")
                + b',"params":' + case["requestText"].encode("utf-8") + b'}')
    code, raw = send("/api/v1/predict/native", outgoing)
    issues = [] if code == case["httpStatus"] else ["HTTP status"]
    try:
        actual = parse_json(raw)
        if rule["candidatePointer"]:
            actual = actual["Result"]
        issues.extend(sorted(server.differences(original, actual)))
    except (ValueError, TypeError, KeyError) as error:
        issues.append(f"Invalid candidate result: {error}")
    row = {"sourceId": case["sourceId"], "caseId": case["caseId"], "requestSha256": case["requestSha256"],
           "referenceSha256": case["decodedSha256"], "referenceHttpStatus": case["httpStatus"],
           "candidateRequestSha256": digest(outgoing), "candidateSha256": digest(raw),
           "candidateHttpStatus": code, "status": "failed" if issues else "passed", "differenceCount": len(issues),
           "firstPaths": issues[:20]}
    if issues:
        row["candidateResponse"] = raw.decode("utf-8", errors="replace")
    return row


def load_groups(release):
    recipe = release["techniqueSequences"]
    fixture = active.pinned_json(recipe["path"], recipe["sha256"], active.audit.read_workspace_file)
    if (fixture["referenceRevision"] != release["referenceRevision"]
            or any(not SHA(fixture[key]) for key in ("sourceSha256", "javaPackageProofSha256", "pythonPackageSha256"))):
        raise ValueError("Sequence fixture is for a different reference runtime")
    if not recipe["groups"] or set(fixture["sequences"]) != set(recipe["groups"]):
        raise ValueError("Sequence group membership changed")
    coverage = active.effective_coverage(release)
    routes = {(entry["sourceId"], item["id"]): (entry, item)
              for entry in coverage["entries"] for item in entry["cases"]}
    groups, recordings = {}, defaultdict(dict)
    for name, pin in recipe["groups"].items():
        proofs = pin.get("sourceReportSha256", [])
        if len(proofs) != 2 or len(set(proofs)) != 2 or not all(SHA(value) for value in proofs):
            raise ValueError(f"Missing independent source report pins for {name}")
        rows = fixture["sequences"][name]
        if not rows or len(rows) != pin["cases"] or order_digest(rows) != pin["orderSha256"]:
            raise ValueError(f"Missing or reordered source requests in {name}")
        prepared = []
        for case in rows:
            entry, item = routes[(case["sourceId"], case["caseId"])]
            validate_case(case, entry["candidate"], item["comparison"])
            ref = item["recording"]
            key = (ref["path"], ref["sha256"])
            expected_input = (ref["id"], entry["referenceEndpoint"], case["requestSha256"])
            if recordings[key].setdefault(ref["index"], expected_input) != expected_input:
                raise ValueError("Sequence index references inconsistent requests")
            prepared.append((case, entry["candidate"], item["comparison"]))
        groups[name] = prepared
    # The original order-sensitive result can differ from the catalogue. Its input must be identical.
    for (name, sha), positions in recordings.items():
        path = (ROOT / name).resolve(strict=True)
        if not path.is_relative_to(ROOT) or ".data" in path.relative_to(ROOT).parts or calendar.file_digest(path) != sha:
            raise ValueError(f"Untrusted active recording: {name}")
        with gzip.open(path, "rt", encoding="utf-8") as stream:
            reader = history.Recording(stream)
            meta = reader.header()
            if meta["referenceRevision"] != release["referenceRevision"]:
                raise ValueError("Wrong upstream revision for active request")
            for index in range(max(positions) + 1):
                if index:
                    reader.punctuation(",")
                row = reader.value()
                if index in positions and (row["id"], row["endpoint"], digest(row["requestText"].encode())) != positions[index]:
                    raise ValueError(f"Changed active request at {name} index {index}")
    return groups


def run(args):
    output = args.report.resolve()
    target_dir = (ROOT / "target").resolve(strict=True)
    if not output.is_relative_to(target_dir) or output.suffix != ".json" or output.exists():
        raise ValueError("Use a new JSON report path in the workspace target")
    binary = args.candidate.resolve(strict=True)
    server.verify_candidate_binary(binary, args.candidate_sha256)
    release_bytes = active.RELEASE.read_bytes()
    release = json.loads(release_bytes)
    groups = load_groups(release)
    report = {"schema": "xuanyu-technique-sequences-v1", "runId": args.run_id, "complete": False,
              "referenceRevision": release["referenceRevision"], "releaseSha256": digest(release_bytes),
              "sourceFixtureSha256": release["techniqueSequences"]["sha256"], "candidateSha256": args.candidate_sha256,
              "groups": [], "counts": {"collected": sum(map(len, groups.values())), "passed": 0, "failed": 0,
                                        "skipped": 0}}
    tmp = target_dir / "tmp"
    tmp.mkdir(exist_ok=True)
    server.PORT, server.ORIGIN = PORT, f"http://127.0.0.1:{PORT}"
    try:
        for group, cases in groups.items():
            info = {"id": group, "orderSha256": release["techniqueSequences"]["groups"][group]["orderSha256"],
                    "sourceReportSha256": release["techniqueSequences"]["groups"][group]["sourceReportSha256"],
                    "expected": len(cases), "observed": 0, "passed": 0, "failed": 0, "rows": [],
                    "candidateIdentityAfterVerified": False}
            report["groups"].append(info)
            with tempfile.TemporaryDirectory(prefix="technique-sequence-", dir=tmp) as state:
                with server.isolated_candidate(build_opener(ProxyHandler({}), server.NoRedirect()), binary,
                                               args.candidate_sha256, Path(state)) as ident:
                    info["candidateIdentity"] = ident
                    with closing(HTTPConnection("127.0.0.1", PORT, timeout=120)) as http:
                        for case, route, rule in cases:
                            row = compare_case(case, route, rule, lambda path, body: calendar.post(http, path, body))
                            info["rows"].append(row)
                            info["observed"] += 1
                            info[row["status"]] += 1
                            report["counts"][row["status"]] += 1
            info["candidateIdentityAfterVerified"] = True
        server.verify_candidate_binary(binary, args.candidate_sha256)
        if active.RELEASE.read_bytes() != release_bytes:
            raise ValueError("Active release changed during sequence replay")
        report["complete"] = True
    except (OSError, ValueError, RuntimeError) as error:
        report["error"] = str(error)
    report["status"] = "invalid" if not report["complete"] else "failed" if report["counts"]["failed"] else "passed"
    calendar.atomic_output(output, active.encoded(report))
    print(json.dumps({"status": report["status"], "counts": report["counts"], "report": str(output)}))
    return int(report["status"] != "passed")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-sources", action="store_true",
                        help="revalidate both independent upstream runs against the portable release fixture")
    parser.add_argument("--candidate", type=Path)
    parser.add_argument("--candidate-sha256")
    parser.add_argument("--run-id")
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    if args.check_sources:
        if any((args.candidate, args.candidate_sha256, args.run_id, args.report)):
            parser.error("--check-sources runs only the independent original checks")
        release = json.loads(active.RELEASE.read_bytes())
        print(json.dumps(check_sources(release, load_groups(release)), indent=2))
        return 0
    if not (args.report and args.candidate and SHA(args.candidate_sha256 or "") and (args.run_id or "").strip()):
        parser.error("A candidate, its SHA-256, a run identity, and a new report path are required")
    return run(args)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, KeyError, TypeError, ValueError, subprocess.SubprocessError) as error:
        sys.exit(f"Ordered technique replay unavailable: {error}")
