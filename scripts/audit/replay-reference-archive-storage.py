"""Replay recorded synthetic archive actions against an isolated Xuanyu SQLite instance."""
import argparse
import base64
from contextlib import contextmanager
from decimal import Decimal
import gzip
import hashlib
import importlib
from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


ROOT = Path(__file__).resolve().parents[2]
OUTPUT_ROOT = ROOT / "target/workspace-test-artifacts/backend-source-cases"
WORKFLOW_RUNS = OUTPUT_ROOT.parent / "reference-test-workflow/runs"
STATE_PATH = ROOT / "target/workspace-test-artifacts/backend-archive-state/xuanyu.db"
PORT = 18901
ORIGIN = f"http://127.0.0.1:{PORT}"
ARCHIVES = "/api/v1/archives"
XLSX_EXPORT = "/api/v1/backups/export?format=xlsx"
workbook = importlib.import_module("reference-archive-workbook")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def digest(data):
    return hashlib.sha256(data).hexdigest()


def equal(label, actual, expected):
    if actual != expected:
        raise ValueError(f"{label} differs")


def observed_inputs(recording):
    added = json.loads(observation(recording, "archive/add")["requestText"])
    updated = json.loads(observation(recording, "archive/update")["requestText"])
    memo_params = json.loads(observation(recording, "archive/memo")["requestText"])
    source_list = json.loads(observation(recording, "archive/list")["decodedText"])["Result"]
    owned = [row for row in source_list if row["name"] == added["name"]]
    if (len(owned) != 1 or owned[0]["creator"] != "xuanyu_archive_owner_synthetic"
            or not owned[0]["name"].startswith("合成档案 A")
            or owned[0]["cid"] != updated["cid"] or owned[0]["cid"] != memo_params["cid"]):
        raise ValueError("recording must contain one matching synthetic archive")
    memo = base64.b64decode(memo_params["memo"], validate=True).decode("utf-8")
    return owned[0], updated, memo


def recorded_request(opener, observations):
    def request(label, method, path, expected, data=None, *, xlsx=False, exact_json=False):
        if isinstance(data, bytes):
            outgoing, data = data, json.loads(data)
        else:
            outgoing = None if data is None else json.dumps(data, ensure_ascii=False).encode("utf-8")
        call = Request(ORIGIN + path, data=outgoing, method=method,
                       headers={"Content-Type": "application/json"})
        try:
            response = opener.open(call, timeout=8)
        except HTTPError as error:
            response = error
        with response:
            status = response.code
            content_type = response.headers.get_content_type()
            limit = workbook.MAX_INPUT if xlsx else 1024 * 1024
            raw = response.read(limit + 1)
        if len(raw) > limit:
            raise ValueError(f"{label} response exceeded {limit} bytes")
        if expected is not None:
            equal(f"{label} HTTP status", status, expected)
        if xlsx:
            equal(f"{label} Content-Type", content_type, workbook.MIME)
            body = {"sha256": digest(raw), "bytesBase64": base64.b64encode(raw).decode("ascii")}
        else:
            body = json.loads(raw, parse_float=Decimal if exact_json else float) if raw else None
        observations.append({"label": label, "method": method, "path": path,
                             "request": data, "status": status,
                             "response": json.loads(raw) if raw and not xlsx else body,
                             "requestSha256": digest(outgoing) if outgoing is not None else None,
                             "responseSha256": digest(raw),
                             "rawResponseBase64": base64.b64encode(raw).decode("ascii") if not xlsx else None})
        return raw if xlsx else body

    return request


def observe_backup_phase(opener, fixture, identity, *, repeat):
    observations = []
    request = recorded_request(opener, observations)
    if repeat:
        request("reopened", "GET", "/api/v1/backups/export", None)
    routes = ["/api/v1/backups/import", "/api/v1/archives/import"]
    if repeat:
        routes.reverse()
    for dataset, path in zip(("charts", "cases"), routes, strict=True):
        request(dataset, "POST", path, None, fixture[dataset]["inputText"].encode("utf-8"))
    request("after-repeat" if repeat else "stored", "GET", "/api/v1/backups/export", None)
    return {"identity": identity, "observations": observations}


def replay(recording, query_recording=None, *, state_path=STATE_PATH):
    legacy, update, memo = observed_inputs(recording)
    observations = []
    request = recorded_request(build_opener(ProxyHandler({}), NoRedirect()), observations)
    health = request("isolated-sqlite", "GET", "/api/v1/health", 200)
    storage = health.get("storage", {})
    if (storage.get("ready") is not True or storage.get("engine") != "sqlite"
            or Path(storage.get("path", "")).resolve() != state_path):
        raise ValueError("run the candidate with the designated isolated archive store")
    equal("initial main list", request("list-before", "GET", ARCHIVES, 200)["items"], [])
    equal("initial trash", request("trash-before", "GET", ARCHIVES + "/trash", 200)["items"], [])
    empty = request("empty-workbook", "GET", XLSX_EXPORT, 200, xlsx=True)
    equal("empty workbook table", workbook.workbook_rows(empty), [workbook.COLUMNS])
    added = request("add", "POST", ARCHIVES, 200, {
        "kind": "pc-legacy", "name": legacy["name"], "tags": legacy["group"],
        "legacy": {"format": "horosa-local-charts", "raw": legacy, "unmappedFields": []},
    })
    resource = ARCHIVES + "/" + added["id"]
    try:
        equal("persisted original fields", request("read", "GET", resource, 200)["legacy"]["raw"], legacy)
        natal = request("recalculate-from-archive", "POST", resource + "/calculate", 200,
                        chart_query(recording, "archive/query"), exact_json=True)
        comparisons = [compare_recalculation(recording, "archive/query", natal)]
        equal("recalculation leaves the record intact",
              request("read-after-recalculation", "GET", resource, 200), added)
        request("reject-birth-override", "POST", resource + "/calculate", 422, {"date": "2001/02/03"})
        request("reject-missing-archive", "POST", ARCHIVES + "/00000000-0000-4000-8000-000000000001/calculate", 404, {})
        for label, source_label in [
            ("filter-matching", "archive/list-group"),
            ("filter-unmatched", "archive/list-no-group-match"),
        ]:
            filtered = observation(recording, source_label)
            tag = json.loads(filtered["requestText"])["tag"]
            source_rows = json.loads(filtered["decodedText"])["Result"]
            count = sum(row["cid"] == legacy["cid"] for row in source_rows)
            query = urlencode({"tags": tag})
            equal(label, request(label, "GET", ARCHIVES + "?" + query, 200)["total"], count)
        renamed = request("rename", "PATCH", resource, 200, {
            "name": update["name"], "tags": update["group"], "expectedRevision": added["revision"],
        })
        equal("renamed fields", (renamed["name"], renamed["tags"]), (update["name"], update["group"]))
        memos = {"memoAstro": memo}
        after = request("memo", "PATCH", resource, 200, {
            "memos": memos, "expectedRevision": renamed["revision"],
        })
        equal("persisted memo and original fields", (after["memos"], after["legacy"]["raw"]), (memos, legacy))
        backup = request("json-backup", "GET", "/api/v1/backups/export", 200)
        equal("JSON backup", (backup["format"], backup["records"]), ("xuanyu-archive", [after]))
        request("reference-export-path-json-probe", "POST", "/user/charts/export", 404, {})
        request("delete", "DELETE", resource, 204)
        trashed = request("read-in-trash", "GET", resource, 200)
        if not trashed.get("deletedAt"):
            raise ValueError("soft-deleted record must be marked as deleted")
        request("recalculate-trashed", "POST", resource + "/calculate", 404, {})
        equal("main list after deletion", request("list-after-delete", "GET", ARCHIVES, 200)["items"], [])
        equal("trash membership", request("trash-after-delete", "GET", ARCHIVES + "/trash", 200)["total"], 1)
        restored = request("restore", "POST", resource + "/restore", 200)
        equal("restored memo and status", (restored["memos"], restored["deletedAt"]), (memos, None))
    finally:
        cleanup_fixture(request, resource)
    request("read-after-purge", "GET", resource, 404)
    if query_recording is not None:
        comparisons += replay_recalculation_options(query_recording, request)
    return observations, compare_export(recording, request), comparisons


def cleanup_fixture(request, resource):
    saved = request("read-fixture-for-cleanup", "GET", resource, 200)
    if not saved["deletedAt"]:
        request("delete-synthetic-fixture", "DELETE", resource, 204)
    request("purge-synthetic-fixture", "DELETE", resource + "?purge=true", 204)


def observation(recording, label):
    row, = (row for row in recording["observations"] if row["label"] == label)
    for content, expected in (
        (row["requestText"].encode("utf-8"), row["requestSha256"]),
        (row["decodedText"].encode("utf-8"), row["decodedSha256"]),
        (base64.b64decode(row["rawBodyBase64"], validate=True), row["rawBodySha256"]),
    ):
        equal(f"{label} source checksum", digest(content), expected)
    return row


def chart_query(recording, label):
    data = json.loads(observation(recording, label)["requestText"])
    data.pop("cid")
    return data


def differences(expected, actual, location=""):
    if type(expected) is not type(actual):
        if type(expected) not in (Decimal, int) or type(actual) not in (Decimal, int):
            yield location or "/"
            return
    if isinstance(expected, dict):
        for key in expected.keys() - actual.keys() | actual.keys() - expected.keys():
            yield f"{location}/{key}"
        for key in expected.keys() & actual.keys():
            yield from differences(expected[key], actual[key], f"{location}/{key}")
    elif isinstance(expected, list):
        if len(expected) != len(actual):
            yield location or "/"
        for index, (left, right) in enumerate(zip(expected, actual)):
            yield from differences(left, right, f"{location}/{index}")
    elif expected != actual:
        yield location or "/"


def compare_recalculation(recording, label, candidate):
    recorded = observation(recording, label)
    if recorded["endpoint"] != "/qry/chart" or recorded["httpStatus"] != 200:
        raise ValueError("archive query recording is missing its successful final response")
    expected = json.loads(recorded["decodedText"], parse_float=Decimal)
    if expected.get("ResultCode") != 0:
        raise ValueError("archive query recording contains an upstream error")
    paths = sorted(differences(expected, candidate))
    return {"label": label, "status": "different" if paths else "match",
            "referenceSha256": recorded["decodedSha256"],
            "differences": paths}

def replay_recalculation_options(recording, request):
    cases = [row for row in recording["observations"] if row["label"].startswith("archive/query/")]
    if not cases:
        raise ValueError("archive query option recording has no cases")
    archive_ids = {json.loads(case["requestText"])["cid"] for case in cases}
    archived = json.loads(observation(recording, "archive/list")["decodedText"])["Result"]
    raw, = (row for row in archived if row["cid"] in archive_ids)
    if (archive_ids != {raw["cid"]} or raw["creator"] != "xuanyu_archive_owner_synthetic"
            or not raw["name"].startswith("合成档案 A")):
        raise ValueError("expected one synthetic chart for the recorded option cases")
    created = request("seed-recalculation-options", "POST", ARCHIVES, 200, {
        "kind": "pc-legacy", "name": raw["name"], "tags": raw["group"],
        "legacy": {"format": "horosa-local-charts", "raw": raw, "unmappedFields": []},
    })
    resource = ARCHIVES + "/" + created["id"]
    try:
        comparisons = []
        for case in cases:
            label = case["label"]
            candidate = request(label, "POST", resource + "/calculate", 200,
                                chart_query(recording, label), exact_json=True)
            comparisons.append(compare_recalculation(recording, label, candidate))
        return comparisons
    finally:
        cleanup_fixture(request, resource)


def compare_export(recording, request):
    source_list = observation(recording, "archive/list-after-update")
    charts = json.loads(source_list["decodedText"])["Result"]
    if not 0 < len(charts) <= 20 or any(
        row["creator"] != "xuanyu_archive_owner_synthetic" or not row["name"].startswith("合成档案 A")
        for row in charts
    ):
        raise ValueError("workbook source must contain only the synthetic chart rows")
    resources = []
    try:
        for row in charts:
            created = request("seed-workbook-row", "POST", ARCHIVES, 200, {
                "kind": "pc-legacy", "name": row["name"], "tags": row["group"],
                "legacy": {"format": "horosa-local-charts", "raw": row, "unmappedFields": []},
            })
            resources.append(ARCHIVES + "/" + created["id"])
        actual = request("archive-workbook", "GET", XLSX_EXPORT, 200, xlsx=True)
        return workbook.validate_recording(recording, actual, "exportedBeforeMemo")
    finally:
        for resource in resources:
            request("delete-workbook-fixture", "DELETE", resource, 204)
            request("purge-workbook-fixture", "DELETE", resource + "?purge=true", 204)


def run_identity_probe(command):
    # Starting NetTCPIP/CIM can stall on a busy Windows test host. Only retry the
    # OS query timeout: a completed probe rejecting the owner or listener is final.
    try:
        return subprocess.check_output(command, timeout=45)
    except subprocess.TimeoutExpired:
        return subprocess.check_output(command, timeout=60)


def candidate_identity(pid, expected_sha256):
    probe = ROOT / "scripts/reference-test-workflow/adapters/candidate-identity.ps1"
    raw = run_identity_probe([
        "powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
        "-File", str(probe), "-ProcessId", str(pid), "-Port", str(PORT),
    ])
    identity = json.loads(raw.decode("utf-8-sig"))
    if (identity.get("pid") != pid or identity.get("sha256") != expected_sha256
            or identity.get("listeners") != [{"address": "127.0.0.1", "pid": pid, "port": PORT}]
            or not Path(identity.get("executablePath", "")).resolve().is_relative_to(ROOT / "target")):
        raise ValueError("candidate executable, SHA-256 or listener differs")
    return identity


def verify_candidate_binary(binary, sha256):
    if not binary.is_file() or not binary.is_relative_to(ROOT / "target"):
        raise ValueError("Candidate must be a built executable in the workspace target")
    with binary.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != sha256:
            raise ValueError("Candidate binary SHA-256 differs")


def owned_listener(supervisor):
    command = (
        "$ErrorActionPreference='Stop'; "
        f"$listener=@(Get-NetTCPConnection -State Listen -LocalPort {PORT}); "
        "if ($listener.Count -ne 1 -or $listener[0].LocalAddress -ne '127.0.0.1') {exit 1}; "
        "$child=Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $listener[0].OwningProcess); "
        f"if ($child.ParentProcessId -ne {supervisor}) {{exit 1}}; "
        "[Console]::WriteLine($child.ProcessId)"
    )
    return int(run_identity_probe(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", command]))


@contextmanager
def isolated_candidate(opener, binary, sha256, data, tokens=None, *, nonce="", log=None):
    tokens = tokens or {}
    # Conformance runs exercise the shipped pool, even from a shell previously
    # used to reproduce a single reference worker.
    environment = os.environ.copy()
    environment.pop("XUANYU_REFERENCE_PYTHON_WORKERS", None)
    owner = subprocess.Popen(
        [sys.executable, "-B", str(ROOT / "scripts/run-owned.py"),
         "--claim", f"port-{PORT}", "--stop-on-stdin-close", "--", str(binary)],
        cwd=ROOT, stdin=subprocess.PIPE, stdout=log, stderr=subprocess.STDOUT if log is not None else None,
        env={**environment, "XUANYU_RUST_ADDR": f"127.0.0.1:{PORT}",
             "XUANYU_DATA_DIR": str(data),
             "XUANYU_EPHE_PATH": str(ROOT / "web/src-tauri/resources/ephe"),
             "XUANYU_LAUNCH_NONCE": nonce, "XUANYU_IDENTITY_DEEP_FAIL": "",
             "XUANYU_HEADLESS_TOKEN": tokens.get("user", ""), "XUANYU_HEADLESS_ADMIN_TOKEN": tokens.get("admin", "")},
    )
    try:
        for _ in range(60):
            if owner.poll() is not None:
                raise ValueError("Owned candidate exited during startup")
            try:
                with opener.open(ORIGIN + "/api/v1/health", timeout=2) as response:
                    status = response.code
                    raw = response.read(65537)
            except URLError:
                time.sleep(0.25)
                continue
            if len(raw) > 65536:
                raise ValueError("Candidate health response is too large")
            storage = json.loads(raw)["storage"]
            if (status != 200 or storage.get("ready") is not True
                    or Path(storage["path"]).resolve() != data / "xuanyu.db"):
                raise ValueError("Candidate is not using the synthetic SQLite state")
            break
        else:
            raise ValueError("Owned candidate health never became ready")
        identity = candidate_identity(owned_listener(owner.pid), sha256)
        if Path(identity["executablePath"]).resolve() != binary:
            raise ValueError("Unexpected candidate executable")
        yield identity
        equal("candidate identity after replay",
              candidate_identity(identity["pid"], sha256), identity)
    finally:
        owner.stdin.close()
        try:
            status = owner.wait(timeout=20)
        except subprocess.TimeoutExpired:
            owner.kill()
            owner.wait(timeout=5)
            raise
        if status != 0:
            raise ValueError(f"Owned candidate exited with status {status}")


def read_recording(path, sha256):
    with path.open("rb") as stream:
        raw = stream.read(16 * 1024 * 1024 + 1)
    if len(raw) > 16 * 1024 * 1024 or digest(raw) != sha256:
        raise ValueError("recording size or SHA-256 differs")
    with gzip.GzipFile(fileobj=BytesIO(raw)) as stream:
        data = stream.read(64 * 1024 * 1024 + 1)
    if len(data) > 64 * 1024 * 1024:
        raise ValueError("uncompressed recording is too large")
    return json.loads(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--recording", required=True, type=Path)
    parser.add_argument("--recording-sha256", required=True)
    parser.add_argument("--query-recording", type=Path)
    parser.add_argument("--query-recording-sha256")
    parser.add_argument("--backup-fixture", type=Path, help="capture original chart/case imports before and after restart")
    parser.add_argument("--backup-fixture-sha256")
    runner = parser.add_mutually_exclusive_group(required=True)
    runner.add_argument("--candidate-process-id", type=int)
    runner.add_argument("--candidate", type=Path, help="launch the pinned executable with a fresh temporary SQLite store")
    parser.add_argument("--candidate-sha256", required=True)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    if bool(args.query_recording) != bool(args.query_recording_sha256):
        parser.error("--query-recording and --query-recording-sha256 must be supplied together")
    if bool(args.backup_fixture) != bool(args.backup_fixture_sha256) or (args.backup_fixture and not args.candidate):
        parser.error("backup fixture replay requires its SHA-256 and an owned --candidate")
    output_parent = args.output.parent.resolve()
    if (not (output_parent == OUTPUT_ROOT or output_parent.is_relative_to(WORKFLOW_RUNS))
            or not args.output.name.endswith((".json", ".json.gz")) or os.path.lexists(args.output)):
        parser.error("output must be a new JSON or JSON.gz file in the backend or workflow evidence directory")
    try:
        recording = read_recording(args.recording, args.recording_sha256)
        recordings = {args.recording.name: args.recording_sha256}
        backup_fixture, phases = None, []
        if args.backup_fixture:
            with args.backup_fixture.open("rb") as stream:
                raw = stream.read(1024 * 1024 + 1)
            if len(raw) > 1024 * 1024 or digest(raw) != args.backup_fixture_sha256:
                raise ValueError("backup fixture size or SHA-256 differs")
            backup_fixture = json.loads(raw)
            equal("backup source revision", backup_fixture["referenceRevision"], recording["referenceRevision"])
        query_recording = None
        if args.query_recording:
            query_recording = read_recording(args.query_recording, args.query_recording_sha256)
            equal("reference revision for archive query options",
                  query_recording["referenceRevision"], recording["referenceRevision"])
            recordings[args.query_recording.name] = args.query_recording_sha256
        if args.candidate:
            binary = args.candidate.resolve()
            verify_candidate_binary(binary, args.candidate_sha256)
            opener = build_opener(ProxyHandler({}), NoRedirect())
            with TemporaryDirectory(prefix="archive-live-", dir=output_parent) as directory:
                data = Path(directory).resolve()
                with isolated_candidate(opener, binary, args.candidate_sha256, data) as identity:
                    observations, comparison, recomputed = replay(recording, query_recording,
                                                                  state_path=data / "xuanyu.db")
                    if backup_fixture is not None:
                        phases.append(observe_backup_phase(opener, backup_fixture, identity, repeat=False))
                if backup_fixture is not None:
                    with isolated_candidate(opener, binary, args.candidate_sha256, data) as restarted:
                        phases.append(observe_backup_phase(opener, backup_fixture, restarted, repeat=True))
        else:
            identity = candidate_identity(args.candidate_process_id, args.candidate_sha256)
            observations, comparison, recomputed = replay(recording, query_recording)
            equal("candidate identity after replay",
                  candidate_identity(args.candidate_process_id, args.candidate_sha256), identity)
        report = {"version": 1, "scope": "mapped local SQLite archive actions",
                  "sourceRevision": recording["referenceRevision"], "recordings": recordings,
                  "sourceRecordingSha256": args.recording_sha256,
                  "queryRecordingSha256": args.query_recording_sha256,
                  "candidateIdentity": identity,
                  "observations": observations, "workbook": comparison, "archiveRecalculation": recomputed}
        if backup_fixture is not None:
            report["backupImport"] = {"captureSha256": backup_fixture["captureSha256"], "phases": phases}
        writer = gzip.open if args.output.suffix == ".gz" else open
        with writer(args.output, "xt", encoding="utf-8") as stream:
            json.dump(report, stream, ensure_ascii=False, separators=(",", ":"))
            stream.write("\n")
    except (ValueError, OSError, EOFError, KeyError, subprocess.SubprocessError) as error:
        parser.exit(2, f"{error}\n")
    print(f"Observed {len(observations)} local HTTP responses, XLSX {comparison['status']}")
    for case in recomputed:
        print(f"{case['label']}: {case['status']}, {len(case['differences'])} differing paths")
    if comparison["status"] != "match" or any(case["status"] != "match" for case in recomputed):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
