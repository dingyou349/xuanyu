"""Replay the active release against an owned local server using the normal technique gate."""

import argparse
import gzip
import hashlib
import importlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.request import ProxyHandler, build_opener
from uuid import uuid4
from zlib import error as CompressionError

audit = importlib.import_module("reference-technique-coverage")
inventory_tool = importlib.import_module("reference-backend-inventory")
server = importlib.import_module("replay-reference-archive-storage")
ROOT = audit.ROOT
RELEASE = ROOT / "scripts/audit/manifests/backend-active-release.json"
EVIDENCE = server.OUTPUT_ROOT / "active-inputs"
FULL_RESPONSE = {"mode": "full-json", "referencePointer": "", "candidatePointer": "",
                 "numericPolicy": "exact", "excludedPointers": [], "arrayOrder": "preserve"}


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode("utf-8")


def pinned_json(path, expected, read_file):
    raw = read_file(path)
    if audit.sha256(raw) != expected:
        raise ValueError(f"Release input digest differs: {path}")
    return json.loads(gzip.decompress(raw) if path.endswith(".gz") else raw)


def apply_reviewed_scope(inventory, review, expected_digest):
    if not audit.same_reference_root(review.get("sourceRoot"), inventory.get("sourceRoot")):
        raise ValueError("Release inventory source root differs from the reviewed reference project")
    by_id = {row["id"]: row for row in review["entries"]}
    release_ids = {row["id"] for row in inventory["entries"]}
    if (review.get("schemaVersion") != 1 or len(by_id) != len(review["entries"])
            or len(release_ids) != len(inventory["entries"]) or release_ids != by_id.keys()):
        raise ValueError("Release and reviewed inventory must contain the same unique source IDs")
    scope = {}
    for row in inventory["entries"]:
        other = by_id[row["id"]]
        if (row["source"]["path"] != other["source"]["path"]
                or any(row[key] != other[key] for key in ("language", "paths", "symbol", "mapping"))):
            raise ValueError(f"Review changed the HTTP source anchor: {row['id']}")
        policy = other["implementation"]
        if (policy["status"] not in {"pending", "identified", "in-progress", "verified", "out-of-scope"}
                or policy.get("replayMode") not in {None, "stateful-http"}
                or policy["status"] == "out-of-scope" and policy.get("replayMode")):
            raise ValueError(f"Unknown replay scope: {row['id']}")
        classification = {"status": "out-of-scope" if policy["status"] == "out-of-scope" else "identified"}
        if policy.get("replayMode"):
            classification["replayMode"] = policy["replayMode"]
        row["implementation"] = scope[row["id"]] = classification
    observed = audit.sha256(encoded(scope))
    if observed != expected_digest:
        raise ValueError(f"Reviewed replay scope changed; review release classifications (observed {observed})")


def project_additions(recipe, revision, read_file):
    routes = {}
    for route in recipe["additionalRoutes"]:
        key = (route["referenceKind"], route["referenceEndpoint"])
        if key in routes:
            raise ValueError(f"Duplicate additional reference route: {key}")
        entry = {name: route[name] for name in
                 ("sourceId", "referenceKind", "referenceEndpoint", "candidate", "requiredScenarios", "scenarioNotes")}
        entry["cases"] = []
        routes[key] = (route, entry)

    for capture in recipe["recordings"]:
        data = pinned_json(capture["path"], capture["sha256"], read_file)
        if data["meta"].get("referenceRevision") != revision:
            raise ValueError(f"Reference recording revision differs: {capture['path']}")
        used = False
        for index, row in enumerate(data["cases"]):
            pair = routes.get((data["meta"]["source"], row["endpoint"]))
            if pair is None:
                continue
            route, entry = pair
            name = row["id"]
            comparison = route.get("comparisonOverrides", {}).get(name, route.get("comparison", FULL_RESPONSE))
            entry["cases"].append({"id": name, "scenarios": route["scenarioOverrides"].get(name, [route["defaultScenario"]]),
                                   "recording": {**capture, "id": name, "index": index}, "comparison": comparison})
            used = True
        if not used:
            raise ValueError(f"Recording contains no registered additional route: {capture['path']}")
    for route, entry in routes.values():
        ids = {case["id"] for case in entry["cases"]}
        if (not ids or len(ids) != len(entry["cases"]) or len(ids) != route["caseCount"]
                or (route["scenarioOverrides"].keys() | route.get("comparisonOverrides", {}).keys()) - ids):
            raise ValueError(f"Missing, repeated or unreviewed recorded cases: {entry['sourceId']}")
        yield entry


def replay_input_hashes(release, *, formal_order=False):
    recipe = release["techniqueReplay"]
    pins = recipe["effectiveInputSha256"]
    if formal_order and recipe.get("formalOrder"):
        return {**pins, "coverage": recipe["formalOrder"]["coverageSha256"]}
    return pins


def prepare_frozen_inputs(release, read_file, *, formal_order):
    recipe = release["techniqueReplay"]
    copies = recipe["frozenInputs"]
    base_pins = replay_input_hashes(release)
    values = []
    for kind in ("inventory", "coverage"):
        stored = read_file(copies[kind])
        try:
            raw = gzip.decompress(stored)
        except (OSError, EOFError, CompressionError) as error:
            raise ValueError(f"Cannot decode frozen release {kind}: {copies[kind]}") from error
        if audit.sha256(raw) != base_pins[kind]:
            raise ValueError(f"Frozen release {kind} digest differs: {copies[kind]}")
        values.append(json.loads(raw))
    inventory, coverage = values
    check_base_coverage(inventory, coverage)
    if formal_order and recipe.get("formalOrder"):
        apply_formal_order(coverage, recipe["formalOrder"], read_file)
        if audit.sha256(encoded(coverage)) != replay_input_hashes(release, formal_order=True)["coverage"]:
            raise ValueError("Frozen release formal coverage digest differs")
    return inventory, coverage


def apply_formal_order(coverage, witness, read_file):
    reviewed = pinned_json(witness["path"], witness["sha256"], read_file)
    importlib.import_module("refresh-formal-technique-baseline").apply_reviewed_replacements(coverage, reviewed)


def check_base_coverage(inventory, coverage):
    if (inventory.get("schemaVersion") != 1 or coverage.get("schemaVersion") != 1
            or audit.inventory_anchor_sha256(inventory) != coverage["inventoryAnchorSha256"]):
        raise ValueError("Base technique coverage does not match the release inventory")


def prepare_inputs(release, read_file=audit.read_workspace_file, *, formal_order=False, recorded=False):
    if release.get("version") != 1:
        raise ValueError("Unsupported active reference release manifest")
    recipe = release["techniqueReplay"]
    if recorded and recipe.get("frozenInputs"):
        return prepare_frozen_inputs(release, read_file, formal_order=formal_order)
    originals = []
    for path, digest in ((recipe["inventory"]["path"], recipe["inventory"]["sha256"]),
                         (release["coverage"], release["coverageSha256"])):
        try:
            originals.append(pinned_json(path, digest, read_file))
        except FileNotFoundError:
            if not recipe.get("frozenInputs"):
                raise
            originals.append(None)
    inventory, coverage = originals
    if inventory is None or coverage is None:
        inventory, coverage = prepare_frozen_inputs(release, read_file, formal_order=formal_order)
        apply_reviewed_scope(inventory, json.loads(read_file(recipe["reviewedInventory"])), recipe["scopeSha256"])
        return inventory, coverage
    check_base_coverage(inventory, coverage)
    apply_reviewed_scope(inventory, json.loads(read_file(recipe["reviewedInventory"])), recipe["scopeSha256"])
    coverage["entries"].extend(project_additions(recipe, release["referenceRevision"], read_file))
    expected = {row["id"] for row in inventory["entries"] if audit.requires_technique_replay(row)}
    ids = [entry["sourceId"] for entry in coverage["entries"]]
    if len(set(ids)) != len(ids) or set(ids) != expected:
        raise ValueError(f"Release coverage has duplicate or unregistered sources (missing {sorted(expected - set(ids))}, "
                         f"unexpected {sorted(set(ids) - expected)})")
    inventory["notice"] = "Release source anchors with the reviewed HTTP replay classifications."
    coverage["notice"] = "Signed final HTTP inputs for the reviewed stateless reference scope. Execution is verified separately."
    if formal_order and recipe.get("formalOrder"):
        apply_formal_order(coverage, recipe["formalOrder"], read_file)
    return inventory, coverage


def effective_coverage(release, *, formal_order=False):
    expected = replay_input_hashes(release, formal_order=formal_order)["coverage"]
    cache = EVIDENCE / f"coverage-{expected}.json"
    if cache.is_file():
        raw = cache.read_bytes()
        if audit.sha256(raw) != expected:
            raise ValueError("Cached effective release coverage has changed")
        return json.loads(raw)
    _, coverage = prepare_inputs(release, formal_order=formal_order, recorded=True)
    if audit.sha256(encoded(coverage)) != expected:
        raise ValueError("Rebuilt effective release coverage has changed")
    return coverage


def select_sources(coverage, selection):
    if selection is not None:
        known = {entry["sourceId"] for entry in coverage["entries"]}
        if not selection or len(selection) != len(set(selection)) or set(selection) - known:
            raise ValueError("Select only unique in-scope technique source IDs")
    return selection


def store_input(directory, kind, value):
    data = encoded(value)
    digest = audit.sha256(data)
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{kind}-{digest}.json"
    if path.exists():
        if audit.sha256(path.read_bytes()) != digest:
            raise ValueError(f"Existing replay input digest differs: {path}")
        return path, digest
    # Publish complete bytes in one operation for concurrent readers and interrupted runs.
    temporary = tempfile.NamedTemporaryFile(dir=directory, delete=False)
    try:
        with temporary:
            temporary.write(data)
        os.replace(temporary.name, path)
    finally:
        Path(temporary.name).unlink(missing_ok=True)
    return path, digest


def load_target_projection(report_path, expected_sha):
    path = report_path.resolve(strict=True)
    if path.name != 'comparison.json' or not path.is_relative_to(ROOT / 'target'):
        raise ValueError('Target projection must be a comparison report inside workspace target')
    relative = path.relative_to(ROOT).as_posix()

    def read_file(name):
        target = (ROOT / name).resolve(strict=True)
        if not target.is_relative_to(path.parent):
            raise ValueError('Projection evidence must stay inside its dedicated directory')
        return target.read_bytes()

    report = pinned_json(relative, expected_sha, read_file)
    revision = report.get('referenceRevision', '')
    reports = report.get('sourceReportSha256', [])
    sha = lambda value: isinstance(value, str) and re.fullmatch('[0-9a-f]{64}', value)
    if (report.get('schemaVersion') != 1 or report.get('published') is not True or report.get('provisional') is not False
            or not isinstance(revision, str) or not re.fullmatch('[0-9a-f]{40}', revision)
            or not isinstance(reports, list) or len(reports) != 2 or not all(map(sha, reports)) or reports[0] == reports[1]
            or type(report.get('total')) is not int or report['total'] < 1 or report.get('releasePassed') != report['total']):
        raise ValueError('An exact target replay needs two complete and consistent original witnesses')
    pins = {kind: report.get(kind + 'Sha256') for kind in ('inventory', 'coverage')}
    if not all(map(sha, pins.values())):
        raise ValueError('Projection input digests must be fixed')
    inventory, coverage = (pinned_json((path.parent / (kind + '.json')).relative_to(ROOT).as_posix(), digest, read_file)
                           for kind, digest in pins.items())
    check_base_coverage(inventory, coverage)
    if sum(len(entry['cases']) for entry in coverage['entries']) != report['total']:
        raise ValueError('Target projection case count differs')
    return revision, pins, inventory, coverage


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prepare-only", action="store_true", help="validate registration and print the two gate inputs")
    parser.add_argument("--formal-order", action="store_true", help="prepare or replay the complete two-witness reference sequence")
    parser.add_argument("--recorded-reference", action="store_true", help="diagnose the pinned recordings using their reference Git commit")
    parser.add_argument("--target-projection", type=Path, help="replay a complete two-witness report before activating its release")
    parser.add_argument("--target-projection-sha256", help="require the independently recorded projection report digest")
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument("--source-id", action="append", help="replay one reviewed source; repeat for multiple sources")
    scope.add_argument("--through-case", nargs=2, metavar=("SOURCE_ID", "CASE_ID"),
                       help="replay every formal request up to and including this case for diagnosis")
    parser.add_argument("--candidate", type=Path, default=ROOT / "target/debug/xuanyu-server.exe")
    parser.add_argument("--candidate-sha256", help="require a previously recorded SHA-256 for the local executable")
    parser.add_argument("--port", type=int, default=server.PORT, help="dedicated loopback port for this candidate")
    output = parser.add_mutually_exclusive_group()
    output.add_argument("--workflow-report", type=Path, help="write the workflow result to this new JSON file")
    output.add_argument("--direct", action="store_true", help="return the replay gate result for a developer run")
    parser.add_argument("--trace-output", type=Path, help="write the ordered diagnostic to a new target directory")
    parser.add_argument("--replay-output", type=Path, help="write a direct replay to a new target directory")
    args = parser.parse_args()
    if args.formal_order and args.source_id:
        parser.error("--formal-order requires every source in its original order")
    if args.recorded_reference and (args.workflow_report or not (args.prepare_only or args.direct or args.through_case)):
        parser.error("--recorded-reference is for preparation, direct replays and ordered diagnostics")
    if (args.trace_output and not args.through_case) or (args.through_case and args.workflow_report):
        parser.error("Ordered diagnostics use --trace-output instead of --workflow-report")
    if args.replay_output and not args.direct:
        parser.error("--replay-output requires --direct")
    if bool(args.target_projection) != bool(args.target_projection_sha256) or (args.target_projection and
            (args.workflow_report or args.recorded_reference or not (args.prepare_only or args.direct or args.through_case))):
        parser.error("Supply both target projection flags for direct replay, preparation or ordered diagnosis")
    if not 0 < args.port <= 65535:
        parser.error("Candidate port is outside the TCP port range")
    server.PORT = args.port
    server.ORIGIN = f"http://127.0.0.1:{args.port}"
    formal_order = args.formal_order or args.through_case is not None or not (args.prepare_only or args.source_id)
    release = json.loads(RELEASE.read_bytes())
    if args.target_projection:
        revision, expected_inputs, inventory, coverage = load_target_projection(args.target_projection, args.target_projection_sha256)
    else:
        revision = release['referenceRevision']
        inventory, coverage = prepare_inputs(release, formal_order=formal_order, recorded=args.recorded_reference)
        expected_inputs = replay_input_hashes(release, formal_order=formal_order)
    selection = select_sources(coverage, args.source_id)
    target = ROOT / "target"
    temporary_root = target / "tmp"
    if not all(directory.resolve().is_relative_to(target) for directory in (target, EVIDENCE, temporary_root)):
        raise ValueError("Active replay inputs must stay in the workspace target")
    plan = {"version": 1, "referenceRevision": revision, "origin": server.ORIGIN,
            "retainEvidence": "differences", "concurrency": 1}
    if args.target_projection:
        plan["targetProjectionSha256"] = args.target_projection_sha256
    plan["referenceMode"] = "recorded" if args.recorded_reference else "checkout"
    if not args.recorded_reference:
        plan["checkReferenceCheckout"] = True
    if selection:
        plan["sourceIds"] = selection
    if formal_order and (args.target_projection or release["techniqueReplay"].get("formalOrder")):
        plan["formalOrder"] = True
    if args.through_case:
        source_id, case_id = args.through_case
        if not plan.get("formalOrder"):
            raise ValueError("An active formal sequence is required for an ordered diagnosis")
        audit.ordered_prefix(coverage["entries"], source_id, case_id)
        plan["formalThroughCase"] = {"sourceId": source_id, "caseId": case_id}
    for name, value in (("inventory", inventory), ("coverage", coverage)):
        path, digest = store_input(EVIDENCE, name, value)
        plan[name], plan[name + "Sha256"] = path.relative_to(ROOT).as_posix(), digest
    observed_inputs = {kind: plan[kind + "Sha256"] for kind in ("inventory", "coverage")}
    if observed_inputs != expected_inputs:
        raise ValueError(f"Composed release input digests changed; review before updating the manifest: {observed_inputs}")
    if args.prepare_only:
        if args.recorded_reference:
            plan["referenceRecording"] = inventory_tool.check_recorded_reference(
                inventory, revision, source_ids={entry["sourceId"] for entry in coverage["entries"]})
        elif inventory_tool.REFERENCE_CHECKOUT.exists():
            plan["referenceCheckout"] = inventory_tool.check_reference_revision(
                Path(inventory["sourceRoot"]), revision)
        print(json.dumps(plan, ensure_ascii=False, indent=2))
        return 0
    direct_output = None
    if args.through_case or args.direct:
        prefix = "formal-trace-" if args.through_case else "developer-replay-"
        direct_output = (args.trace_output or args.replay_output or EVIDENCE.parent / (prefix + str(uuid4()))).resolve()
        if not direct_output.is_relative_to(target.resolve()) or direct_output.exists() or os.path.lexists(direct_output):
            raise ValueError("Direct replays require a new directory in workspace target")
    binary = args.candidate.resolve(strict=True)
    if args.candidate_sha256 is None:
        with binary.open("rb") as stream:
            expected = hashlib.file_digest(stream, "sha256").hexdigest()
    else:
        expected = args.candidate_sha256
    server.verify_candidate_binary(binary, expected)
    node = shutil.which("node")
    if not node:
        raise ValueError("Node is required for the reference workflow")
    temporary_root.mkdir(exist_ok=True)
    opener = build_opener(ProxyHandler({}), server.NoRedirect())
    with tempfile.TemporaryDirectory(prefix="technique-replay-", dir=temporary_root) as folder:
        state = Path(folder)
        with server.isolated_candidate(opener, binary, expected, state) as identity:
            plan["identity"] = identity
            file = state / "plan.json"
            file.write_bytes(encoded(plan))
            print(f"Owned candidate {identity['pid']} at {server.ORIGIN}, SHA-256 {expected}", flush=True)
            if direct_output:
                result = subprocess.run([node, "--max-old-space-size=6144", "scripts/audit/replay-technique-http.mjs",
                                         "--plan", str(file), "--output", str(direct_output)], cwd=ROOT)
                print(f"Technique replay report: {direct_output / 'report.json'}", flush=True)
                return result.returncode
            return subprocess.run([node, "--max-old-space-size=6144", "scripts/reference-test-workflow/cli.mjs",
                                   "run", "--gate", "reference-techniques", "--technique-plan", str(file),
                                   *(["--json", str(args.workflow_report.resolve())] if args.workflow_report else [])],
                                  cwd=ROOT, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}).returncode


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (KeyError, OSError, ValueError) as error:
        sys.exit(str(error))
