"""Verify and replay the ordered BaZi pattern fixture from signed recordings."""
import argparse
import base64
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import gzip
import importlib
import json
import os
from pathlib import Path
import secrets
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener
from observation_clock import observation_millis

archive_replay = importlib.import_module("replay-reference-archive-storage")
ROOT = archive_replay.ROOT
FIXTURE = ROOT / "rust/xuanyu-service/test-data/bazi-pattern-source.json"
PATTERN_PATHS = ("/bazi/pattern", "/bazi/pattern/update")
CALCULATION_PATHS = ("/bazi/birth", "/bazi/direct")
OUTPUT_ROOT = archive_replay.OUTPUT_ROOT
SOURCE_OFFSET = timezone(timedelta(hours=8))
REPLY_LIMIT = 4 * 1024 * 1024
PATTERN_PREFIX = "/api/v1/reference/java"


def capture_revision(capture):
    meta = capture["meta"]
    if (not all(meta.get(key) is True for key in ("complete", "sourceUnchanged",
            "runtimeUnchanged", "inputsUnchanged")) or meta.get("faults") != 0
            or meta["source"] != "java-direct" or meta["caseCount"] != len(capture["cases"])):
        raise ValueError("Expected a complete signed capture")
    return meta["referenceRevision"]


def project_replies(capture, authenticated, flow, reference_hashes):
    revision = capture_revision(capture)
    if revision != authenticated["referenceRevision"] or revision != capture_revision(flow):
        raise ValueError("Signed captures must cover the same reviewed reference version")
    cases = []
    seen = set()

    def append(row, role, allowed=PATTERN_PATHS):
        case_id = row.get("id") or row["label"]
        if case_id in seen or row["endpoint"] not in allowed or row.get("recordingError"):
            raise ValueError("Unexpected or repeated pattern observation")
        request, response = row["requestText"], row["decodedText"]
        raw = base64.b64decode(row["rawBodyBase64"], validate=True)
        if (archive_replay.digest(request.encode()) != row["requestSha256"]
                or archive_replay.digest(response.encode()) != row["decodedSha256"]
                or archive_replay.digest(raw) != row["rawBodySha256"]):
            raise ValueError("Pattern recording bytes changed: " + case_id)
        if type(row["httpStatus"]) is not int or not 100 <= row["httpStatus"] <= 599:
            raise ValueError("Missing HTTP status: " + case_id)
        json.loads(request)
        seen.add(case_id)
        result = {"id": case_id, "role": role, "endpoint": row["endpoint"], "requestText": request,
                  "httpStatus": row["httpStatus"]}
        if row["endpoint"] in CALCULATION_PATHS:
            chart = json.loads(response)["Result"]["bazi"]["fourColumns"]
            result["pillars"] = {name: chart[name]["ganzi"] for name in ("year", "month", "day", "time")}
            result["decodedSha256"] = row["decodedSha256"]
        else:
            result["response"] = json.loads(response)
        cases.append(result)

    for row in capture["cases"]:
        append(row, "anonymous")
    for row in authenticated["observations"]:
        if row["endpoint"] not in PATTERN_PATHS:
            continue
        label = row["label"]
        if label.startswith("pattern/admin"):
            append(row, "admin")
        elif label.startswith(("pattern/viewer", "pattern/editor-flag")):
            append(row, "user")
        else:
            raise ValueError("Unreviewed authenticated pattern observation: " + label)
    required = {(role, endpoint) for role in ("anonymous", "user", "admin") for endpoint in PATTERN_PATHS}
    if {(row["role"], row["endpoint"]) for row in cases} != required:
        raise ValueError("Incomplete pattern capture for one or more roles")
    for row in flow["cases"]:
        append(row, "anonymous", (*PATTERN_PATHS, *CALCULATION_PATHS))
    return {"sourceRevision": revision, "recordings": reference_hashes, "cases": cases}


def http(opener, path, body=None, token=None):
    headers = {"Content-Type": "application/json"} if body is not None else {}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    request = Request(archive_replay.ORIGIN + path, data=body, headers=headers)
    try:
        response = opener.open(request, timeout=15)
    except HTTPError as error:
        response = error
    with response:
        raw = response.read(REPLY_LIMIT + 1)
        if len(raw) > REPLY_LIMIT:
            raise ValueError(f"Response too large: {path}")
        return response.code, raw


def normalize_pattern_clock(case_id, expected, actual, window, creation, update, cache):
    for gender in ("Male", "Female"):
        before = expected["Result"][gender]
        after = actual["Result"][gender]
        source_time = before["tm"]
        if type(source_time) is not int or not isinstance(before["tmStr"], str):
            raise ValueError("Expected a captured reference timestamp")
        key = (gender, *(before[name] for name in ("year", "month", "date", "time")), source_time)
        actual_time = after["tm"]
        if type(actual_time) is not int:
            raise ValueError("Candidate timestamp must be an integer")
        if key in cache:
            window_for_field = (cache[key], cache[key])
        elif case_id == "pattern/admin-reread" and gender == "Male":
            window_for_field = update
        elif case_id in {"pattern/birth-first-read", "pattern/direct-first-read"}:
            window_for_field = creation
        else:
            window_for_field = window
        if window_for_field is None or not window_for_field[0] <= actual_time <= window_for_field[1]:
            raise ValueError(f"Candidate {gender} timestamp does not match the source step")
        hour = datetime.fromtimestamp(actual_time // 1000, tz=SOURCE_OFFSET)
        archive_replay.equal(f"{gender} display timestamp", after["tmStr"], hour.strftime("%Y-%m-%d %H:%M:%S"))
        cache[key] = actual_time
        before["tm"], before["tmStr"] = actual_time, after["tmStr"]


def replay(fixture, flow, binary, sha256):
    archive_replay.verify_candidate_binary(binary, sha256)
    if OUTPUT_ROOT.resolve() != OUTPUT_ROOT:
        raise ValueError("Backend evidence directory must resolve inside the workspace")
    opener = build_opener(ProxyHandler({}), archive_replay.NoRedirect())
    tokens = {role: secrets.token_urlsafe(32) for role in ("user", "admin")}
    calculations = {row["id"]: row["decodedText"] for row in flow["cases"]
                    if row["endpoint"] in CALCULATION_PATHS}
    groups = {
        "anonymous": [case for case in fixture["cases"] if case["role"] == "anonymous"],
        "authenticated": [case for case in fixture["cases"] if case["role"] != "anonymous"],
    }
    restart_checks = {"pattern/birth-repeat", "pattern/direct-repeat", "pattern/admin-reread"}
    identities, observations, state_checks = [], [], []
    with TemporaryDirectory(prefix="bazi-pattern-live-", dir=OUTPUT_ROOT) as directory:
        isolation = Path(directory).resolve()
        if isolation.parent != OUTPUT_ROOT:
            raise ValueError("Synthetic database path escaped the evidence directory")
        for group, cases in groups.items():
            data = isolation / group
            saved, cache = [], {}
            created = updated = None
            with archive_replay.isolated_candidate(opener, binary, sha256, data, tokens) as identity:
                identities.append({"group": group, "restarted": False, "identity": identity})
                for case in cases:
                    case_id, endpoint = case["id"], case["endpoint"]
                    body = case["requestText"].encode()
                    token = tokens.get(case["role"])
                    before = observation_millis()
                    status, wire = http(opener, PATTERN_PREFIX + endpoint, body, token)
                    window = (before, observation_millis())
                    actual = json.loads(wire, parse_float=Decimal)
                    source = calculations.get(case_id)
                    expected = json.loads(source, parse_float=Decimal) if source else case["response"]
                    differences = []
                    try:
                        archive_replay.equal("HTTP status", status, case["httpStatus"])
                        if source is not None:
                            created = window
                        elif status == 200 and endpoint == "/bazi/pattern/update":
                            updated = window
                        elif status == 200 and endpoint == "/bazi/pattern":
                            expected = json.loads(json.dumps(expected))
                            normalize_pattern_clock(case_id, expected, actual, window, created, updated, cache)
                        differences = sorted(archive_replay.differences(expected, actual))
                    except (KeyError, TypeError, ValueError) as error:
                        differences = [str(error)]
                    observations.append({"id": case_id, "role": case["role"], "endpoint": endpoint,
                                         "httpStatus": status, "startMs": window[0], "endMs": window[1],
                                         "requestSha256": archive_replay.digest(body),
                                         "responseSha256": archive_replay.digest(wire),
                                         "responseBase64": base64.b64encode(wire).decode(),
                                         "differences": differences})
                    if case_id in restart_checks and not differences:
                        saved.append((case_id, body, token, actual))
            if saved:
                with archive_replay.isolated_candidate(opener, binary, sha256, data, tokens) as identity:
                    identities.append({"group": group, "restarted": True, "identity": identity})
                    for case_id, body, token, previous in saved:
                        status, wire = http(opener, PATTERN_PREFIX + "/bazi/pattern", body, token)
                        differences = sorted(archive_replay.differences(previous, json.loads(wire, parse_float=Decimal)))
                        state_checks.append({"id": case_id, "httpStatus": status, "differences": differences,
                                             "responseBase64": base64.b64encode(wire).decode()})
    return {"sourceRevision": fixture["sourceRevision"], "recordings": fixture["recordings"],
            "candidates": identities, "observations": observations, "afterRestart": state_checks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("recording", "authenticated", "flow"):
        parser.add_argument("--" + name, required=True, type=Path)
        parser.add_argument("--" + name + "-sha256", required=True)
    parser.add_argument("--output", type=Path, help="write a proposed fixture to a new file in the workspace")
    parser.add_argument("--candidate", type=Path, help="replay with the built Windows service on an isolated loopback port")
    parser.add_argument("--candidate-sha256")
    parser.add_argument("--report", type=Path, help="write the real candidate replies to a new .json.gz receipt")
    args = parser.parse_args()
    if any((args.candidate, args.candidate_sha256, args.report)) and (
        not all((args.candidate, args.candidate_sha256, args.report)) or args.output
    ):
        parser.error("Replay requires --candidate, --candidate-sha256 and --report without --output")
    hashes = {args.recording.name: args.recording_sha256, args.authenticated.name: args.authenticated_sha256,
              args.flow.name: args.flow_sha256}
    if len(hashes) != 3:
        raise ValueError("Use distinct recording filenames")
    capture = archive_replay.read_recording(args.recording, args.recording_sha256)
    authenticated = archive_replay.read_recording(args.authenticated, args.authenticated_sha256)
    flow = archive_replay.read_recording(args.flow, args.flow_sha256)
    fixture = project_replies(capture, authenticated, flow, hashes)
    if args.output is not None:
        target = args.output.resolve()
        if not target.is_relative_to(ROOT) or ".data" in target.relative_to(ROOT).parts:
            raise ValueError("Output must be in the workspace and outside user data")
        with target.open("x", encoding="utf-8", newline="\n") as stream:
            stream.write('{\n  "sourceRevision": ' + json.dumps(fixture["sourceRevision"]) + ',\n')
            stream.write('  "recordings": ' + json.dumps(hashes, ensure_ascii=False) + ',\n  "cases": [\n')
            stream.write(",\n".join("    " + json.dumps(row, ensure_ascii=False, separators=(",", ":"))
                                    for row in fixture["cases"]))
            stream.write("\n  ]\n}\n")
    elif json.loads(FIXTURE.read_bytes()) != fixture:
        raise ValueError("The checked-in pattern fixture does not match the signed captures")
    print(f"{len(fixture['cases'])} ordered cases, source {fixture['sourceRevision']}")
    if args.candidate:
        parent = args.report.parent.resolve()
        workflow = OUTPUT_ROOT.parent / "reference-test-workflow/runs"
        if (not (parent == OUTPUT_ROOT or parent.is_relative_to(workflow))
                or not args.report.name.endswith(".json.gz")
                or os.path.lexists(args.report)):
            parser.error("Report must be a new .json.gz file in the backend or workflow evidence directory")
        report = replay(fixture, flow, args.candidate.resolve(), args.candidate_sha256)
        with gzip.open(args.report, "xt", encoding="utf-8", newline="\n") as stream:
            json.dump(report, stream, ensure_ascii=False, separators=(",", ":"))
        passed = sum(not row["differences"] for row in report["observations"])
        reopened = sum(row["httpStatus"] == 200 and not row["differences"] for row in report["afterRestart"])
        print(f"{passed}/{len(fixture['cases'])} HTTP replies match, {reopened}/3 persisted replies match")
        for row in report["observations"] + report["afterRestart"]:
            if row["differences"]:
                print(f"{row['id']}: {len(row['differences'])} differences, first {row['differences'][:6]}")
        if passed != len(fixture["cases"]) or reopened != 3:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
