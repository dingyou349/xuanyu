"""Capture the pinned release's local probes and replay the same HTTP requests."""
import argparse
from decimal import Decimal
from hashlib import file_digest
import importlib
import json
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

archive = importlib.import_module("replay-reference-archive-storage")
ROOT = archive.ROOT
FIXTURE = ROOT / "rust/xuanyu-service/test-data/runtime-probes-source.json"
PY_SOURCE = "astropy/websrv/webchartsrv.py"
JAVA_SOURCE = ("astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/"
               "controller/HorosaIdentityController.java")
NATIVE_TEST = "astropy/tests/test_horosa_identity.py"
NONCE = 'ab"c\\1<2>3&空 白'
REQUESTS = (
    ("chart-index", "python", "GET", "/"),
    ("chart-ready-get", "python", "GET", "/healthz"),
    ("chart-ready-post", "python", "POST", "/healthz"),
    ("python-shallow", "python", "GET", "/horosaIdentity"),
    ("python-deep", "python", "GET", "/horosaIdentity?deep=1"),
    ("python-empty", "python", "GET", "/horosaIdentity?deep="),
    ("python-zero", "python", "GET", "/horosaIdentity?deep=0"),
    ("python-post", "python", "POST", "/horosaIdentity?deep=1"),
    ("java-shallow", "java", "GET", "/horosaIdentity"),
    ("java-deep", "java", "GET", "/horosaIdentity?deep=1"),
    ("java-empty", "java", "GET", "/horosaIdentity?deep="),
    ("java-zero", "java", "GET", "/horosaIdentity?deep=0"),
)


def request(opener, origin, method, path):
    data = b"{}" if method == "POST" else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    try:
        response = opener.open(Request(origin + path, data=data, method=method, headers=headers), timeout=4)
    except HTTPError as error:
        response = error
    with response:
        raw = response.read(16385)
        if len(raw) > 16384:
            raise ValueError("Probe response is too large")
        return {"status": response.code, "body": raw.decode("utf-8"), "sha256": archive.digest(raw),
                "cacheControl": response.headers.get("Cache-Control")}


def source_identity(runtime, processes, language):
    pid, port = processes[language]
    python_port = processes["python"][1]
    probe = ROOT / "scripts/reference-test-workflow/adapters/candidate-identity.ps1"
    command = ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
               "-File", str(probe), "-ProcessId", str(pid), "-Port", str(port)]
    if language == "python":
        executable = runtime / "rt/python/python.exe"
        command += ["-ReferencePythonProject", str(runtime / "project"), "-ReadReferencePythonProfile"]
    else:
        executable = runtime / "rt/java/bin/java.exe"
        classes = runtime / "rt/bundle/astrostudyboot-exploded/BOOT-INF/horosa-classes.jar"
        command += ["-ReferenceJavaClasses", str(classes), "-ReferencePythonOrigin", f"http://127.0.0.1:{python_port}"]
    identity = json.loads(subprocess.check_output(command, timeout=20))
    if (Path(identity["executablePath"]).resolve(strict=True) != executable.resolve(strict=True)
            or identity["listeners"] != [{"address": "127.0.0.1", "pid": pid, "port": port}]):
        raise ValueError("Unexpected reference listener or executable")
    return identity


def capture(args):
    checkout, runtime = args.source.resolve(strict=True), args.runtime.resolve(strict=True)
    processes = {"python": (args.python_pid, args.python_port), "java": (args.java_pid, args.java_port)}
    if args.python_port == args.java_port:
        raise ValueError("Reference listeners must be distinct")

    def git(*values):
        return subprocess.check_output(["git", "-C", str(checkout), *values], timeout=30)

    commit = git("rev-parse", "--verify", "--end-of-options", args.revision + "^{commit}").decode().strip()

    def snapshot():
        bound = {}
        for name in (PY_SOURCE, JAVA_SOURCE, NATIVE_TEST):
            versioned = git("show", commit + ":./" + name).replace(b"\r\n", b"\n")
            local = (checkout / name).read_bytes()
            if versioned != local.replace(b"\r\n", b"\n"):
                raise ValueError("Reference source checkout differs: " + name)
            if name == PY_SOURCE:
                installed = (runtime / "project" / name).read_bytes()
                if installed.replace(b"\r\n", b"\n") != versioned:
                    raise ValueError("Installed Python source differs: " + name)
                bound["installedPythonSha256"] = archive.digest(installed)
            bound[name] = archive.digest(local)
        classes = runtime / "rt/bundle/astrostudyboot-exploded/BOOT-INF/horosa-classes.jar"
        with classes.open("rb") as stream:
            bound["javaClassesSha256"] = file_digest(stream, "sha256").hexdigest()
        return bound

    opener = build_opener(ProxyHandler({}), archive.NoRedirect())
    before = snapshot()
    processes_before = {lang: source_identity(runtime, processes, lang) for lang in processes}
    rows = []
    for case_id, lang, method, path in REQUESTS:
        observed = request(opener, f"http://127.0.0.1:{processes[lang][1]}", method, path)
        body = json.loads(observed["body"])
        if (observed["status"] != 200
                or ("Identity" in path and body.get("nonce") != "abc123")
                or (path == "/healthz" and body.get("warm") is not True)):
            raise ValueError("Reference must use the documented synthetic nonce and warmed core: " + case_id)
        rows.append({"id": case_id, "language": lang, "method": method, "path": path, **observed})
    archive.equal("reference source and installed artifacts", snapshot(), before)
    archive.equal("reference processes", {lang: source_identity(runtime, processes, lang) for lang in processes},
                  processes_before)
    return {"version": 1, "referenceRevision": commit, "sourceHashes": before, "runtime": processes_before,
            "sourceBuildVerified": False, "nonce": NONCE, "cases": rows}


def write_json(path, body):
    with path.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(body, stream, ensure_ascii=False, indent=2)
        stream.write("\n")


def portable(capture, sha256):
    return {key: capture[key] for key in ("version", "referenceRevision", "sourceHashes", "nonce", "cases")} | {
        "captureSha256": sha256,
    }


def replay(fixture, binary, sha256, report_dir):
    observed_cases = fixture["cases"]
    cases = [(row["id"], row["language"], row["method"], row["path"]) for row in observed_cases]
    if cases != list(REQUESTS) or fixture["nonce"] != NONCE:
        raise ValueError("Runtime probe fixture is missing a reviewed request")
    archive.verify_candidate_binary(binary, sha256)
    opener = build_opener(ProxyHandler({}), archive.NoRedirect())
    checks = []
    with TemporaryDirectory(prefix="runtime-probes-", dir=report_dir) as directory:
        with archive.isolated_candidate(opener, binary, sha256, Path(directory), nonce=fixture["nonce"]) as identity:
            for row in observed_cases:
                path = "/chart" if row["path"] == "/" else row["path"]
                actual = request(opener, archive.ORIGIN, row["method"], f"/api/v1/reference/{row['language']}{path}")
                archive.equal("reference body SHA-256", archive.digest(row["body"].encode()), row["sha256"])
                issues = []
                if actual["status"] != row["status"]:
                    issues.append("status")
                expected_body = json.loads(row["body"], parse_float=Decimal)
                try:
                    actual_body = json.loads(actual["body"], parse_float=Decimal)
                    issues.extend("body" + path for path in archive.differences(expected_body, actual_body))
                except json.JSONDecodeError:
                    issues.append("body is not JSON")
                if row["cacheControl"] is not None and actual["cacheControl"] != row["cacheControl"]:
                    issues.append("cacheControl")
                checks.append({"id": row["id"], "referenceSha256": row["sha256"], **actual, "issues": issues})
    return {"version": 1, "referenceRevision": fixture["referenceRevision"], "candidateIdentity": identity,
            "captureSha256": fixture["captureSha256"], "cases": checks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="mode", required=True)
    record = commands.add_parser("record")
    record.add_argument("--source", required=True, type=Path)
    record.add_argument("--revision", required=True)
    record.add_argument("--runtime", required=True, type=Path)
    for name, port in (("python", 18894), ("java", 18902)):
        record.add_argument(f"--{name}-pid", required=True, type=int)
        record.add_argument(f"--{name}-port", default=port, type=int)
    record.add_argument("--output", required=True, type=Path)
    record.add_argument("--fixture", type=Path, help="write a portable copy to the named fixture path")
    check = commands.add_parser("replay")
    check.add_argument("--candidate", required=True, type=Path)
    check.add_argument("--candidate-sha256", required=True)
    check.add_argument("--report", required=True, type=Path)
    args = parser.parse_args()
    if args.mode == "record":
        output = args.output.resolve()
        fixture_path = args.fixture.resolve() if args.fixture else None
        if output.parent != archive.OUTPUT_ROOT or output.suffix != ".json" or (
            fixture_path is not None and fixture_path != FIXTURE
            and (fixture_path.parent != archive.OUTPUT_ROOT or fixture_path.suffix != ".json")
        ):
            parser.error("Use the backend evidence directory and the designated portable fixture path")
        if os.path.lexists(output) or (fixture_path and os.path.lexists(fixture_path)):
            parser.error("Reference receipts must use new files")
        receipt = capture(args)
        write_json(output, receipt)
        if fixture_path:
            write_json(fixture_path, portable(receipt, archive.digest(output.read_bytes())))
        print(f"{len(receipt['cases'])} reference HTTP observations at {receipt['referenceRevision']}")
        return
    report = args.report
    parent = report.parent.resolve()
    if (not (parent == archive.OUTPUT_ROOT or parent.is_relative_to(archive.WORKFLOW_RUNS))
            or os.path.lexists(report) or report.suffix != ".json"):
        parser.error("Use a new JSON report in the backend or workflow evidence directory")
    fixture = json.loads(FIXTURE.read_bytes())
    receipt = replay(fixture, args.candidate.resolve(), args.candidate_sha256, parent)
    write_json(report, receipt)
    passed = sum(not row["issues"] for row in receipt["cases"])
    print(f"{passed}/{len(receipt['cases'])} runtime probe responses match the reference")
    if passed != len(receipt["cases"]):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
