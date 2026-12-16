"""Run the upstream calendar model JUnit tests against its packaged Python and the native HTTP backend."""
import argparse
from collections import Counter
from contextlib import closing, contextmanager
from decimal import Decimal
import gzip
import hashlib
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, HTTPServer
import importlib
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile
from threading import Thread
import time
from urllib.request import ProxyHandler, build_opener

active = importlib.import_module("replay-active-techniques")
server = active.server
ROOT = active.ROOT
REFERENCE_PORT = 18890
CANDIDATE_PORT = 18904
JUNIT_PORT = 8899  # OnlyFourColumnsBcYearTest uses the original Java client's fixed default.
SUITE = "spacex.astrostudycn.model.OnlyFourColumnsBcYearTest"
TEST_PATH = "astrostudysrv/astrostudycn/src/test/java/" + SUITE.replace(".", "/") + ".java"
FIXTURE = ROOT / "rust/xuanyu-contract/test-data/python-nongli-winter-boundary.json.gz"
HORIZON_TEST_PATH = TEST_PATH.replace("OnlyFourColumnsBcYearTest", "BaZiSouthMonthTest")
HORIZON_FIXTURE = FIXTURE.with_name("python-birth-apparent-horizon.json.gz")
# Fixture owners are the original test classes that exercise their boundary inputs.
FIXTURES = {
    "winter-boundary": (TEST_PATH, FIXTURE, "/jieqi/nongli"),
    "birth-horizon": (HORIZON_TEST_PATH, HORIZON_FIXTURE, "/jieqi/birth"),
}
PROFILE = "Fast:Off:KeepSwiss"
ROUTES = {"/jieqi/nongli", "/jieqi/year", "/jieqi/birth", "/jdn/date", "/jdn/num", "/calc/cotrans"}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def file_digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def selected_routes(release):
    _, coverage = active.prepare_inputs(release)
    if digest(active.encoded(coverage)) != release["techniqueReplay"]["effectiveInputSha256"]["coverage"]:
        raise ValueError("Effective release coverage digest differs")
    routes = {}
    projection = {**active.FULL_RESPONSE, "candidatePointer": "/Result"}
    for entry in coverage["entries"]:
        path = entry["referenceEndpoint"]
        if path in ROUTES and entry["referenceKind"] == "python-direct":
            if path in routes or not entry["cases"] or any(c["comparison"] != projection for c in entry["cases"]):
                raise ValueError(f"Ambiguous route or incomplete response comparison: {path}")
            routes[path] = entry["candidate"]["endpoint"]
    if routes.keys() != ROUTES:
        raise ValueError(f"Unregistered JUnit calendar routes: {ROUTES - routes.keys()}")
    return routes


def select_model_tests(release_paths, selected, *, all_models):
    model_dir = Path(TEST_PATH).parent
    available = {p.stem: p.as_posix() for item in release_paths if (p := Path(item)).parent == model_dir
                 and re.fullmatch(r"[A-Za-z_$][A-Za-z0-9_$]*Test\.java", p.name)}
    names = sorted(available) if all_models else (selected or [Path(TEST_PATH).stem])
    if not names or len(set(names)) != len(names) or set(names) - available.keys():
        raise ValueError(f"Expected distinct model tests from the upstream revision. Available: {', '.join(sorted(available))}")
    return [available[name] for name in names]


def checked_runtime(args, commit):
    """Use the same signed package, source-tree and payload checks as the original mount recorder."""
    src, rt = args.source_root.resolve(strict=True), args.runtime.resolve(strict=True)
    git = lambda *a: subprocess.check_output(["git", "-C", str(src), *a], timeout=30).decode().strip()
    repo = Path(git("rev-parse", "--show-toplevel")).resolve(strict=True)
    tag = git("describe", "--exact-match", "--tags", commit)
    prefix = src.relative_to(repo).as_posix()
    manifest = args.payload_manifest or Path(os.environ["LOCALAPPDATA"]) / "Programs/Horosa/resources/rt/payload-manifest.json"
    manifest = manifest.resolve(strict=True)
    # This shared verifier checks the payload manifest, installed code, Git tag, interpreter and bundled Java jars.
    program = """
import { execFileSync } from 'node:child_process';
import { verifyMountReference } from './scripts/audit/lib/ai-mount-reference-provenance.mjs';
const [version, commit, prefix, reference, runtimeRoot, payloadManifestPath] = process.argv.slice(1);
const git = (...args) => execFileSync('git', ['-C', reference, ...args], {maxBuffer: 32*1024*1024});
const proof = verifyMountReference({version, commit, prefix, git, root:process.cwd(), runtimeRoot, payloadManifestPath});
console.log(JSON.stringify({javaClassesSha256:proof.javaClassesSha256, manifestSha256:proof.installedRuntime.installedManifestSha256}));
"""
    raw = subprocess.check_output([shutil.which("node") or "node", "--input-type=module", "-e", program,
                                   tag, commit, prefix, str(repo), str(rt), str(manifest)], cwd=ROOT, timeout=240)
    proof = json.loads(raw)
    manifest_bytes = manifest.read_bytes()
    if digest(manifest_bytes) != proof["manifestSha256"]:
        raise ValueError("Payload manifest changed after verification")
    files = {f["path"]: f for f in json.loads(manifest_bytes)["files"]}
    jdk = (args.jdk or rt / "rt/java").resolve(strict=True)
    boot = (args.boot or rt / "rt/bundle/astrostudyboot-exploded/BOOT-INF").resolve(strict=True)
    def same_artifact(path, name):
        if file_digest(path) != files[name]["sha256"]:
            raise ValueError(f"Classpath or tool differs from the reviewed runtime: {name}")
        return path
    prefix = "rt/bundle/astrostudyboot-exploded/BOOT-INF/"
    jars = [same_artifact(boot / f.removeprefix(prefix), f) for f in sorted(files)
            if f.startswith(prefix + "lib/") and f.endswith(".jar")]
    classes = same_artifact(boot / "horosa-classes.jar", prefix + "horosa-classes.jar")
    javac = same_artifact(jdk / "bin/javac.exe", "rt/java/bin/javac.exe")
    java = same_artifact(jdk / "bin/java.exe", "rt/java/bin/java.exe")
    if args.original_solar_offset:
        paths = [importlib.import_module("import-reference-test-cases").SOLAR_TEST]
    else:
        directory = Path(TEST_PATH).parent.as_posix()
        files = git("ls-tree", "-r", "--name-only", commit, "--", directory).splitlines()
        paths = select_model_tests(files, args.suite, all_models=args.all_model_tests)
    tests = {}
    for path in paths:
        pinned = subprocess.check_output(["git", "-C", str(src), "show", commit + ":./" + path])
        test = (src / path).read_bytes()
        if test.replace(b"\r\n", b"\n") != pinned.replace(b"\r\n", b"\n"):
            raise ValueError(f"Original JUnit test differs from the selected revision: {path}")
        tests[path] = test
    return tests, javac, java, [classes, *jars], proof


def python_identity(owner, project, executable):
    # owned_listener uses the configured candidate port for its Windows parent/child check.
    saved = server.PORT
    try:
        server.PORT = REFERENCE_PORT
        pid = server.owned_listener(owner.pid)
    finally:
        server.PORT = saved
    probe = ROOT / "scripts/reference-test-workflow/adapters/candidate-identity.ps1"
    result = subprocess.check_output(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
        "-File", str(probe), "-ProcessId", str(pid), "-Port", str(REFERENCE_PORT),
        "-ReferencePythonProject", str(project), "-ReadReferencePythonProfile"], timeout=25)
    identity = json.loads(result.decode("utf-8-sig"))
    if Path(identity["executablePath"]).resolve() != executable or identity.get("referencePythonProfile") != PROFILE:
        raise ValueError("Unexpected reference Python executable or launch profile")
    return identity


@contextmanager
def reference_python(rt, state):
    project = rt / "project"
    ephe = str(project / "flatlib-ctrad2/flatlib/resources/swefiles")
    executable = (rt / "rt/python/python.exe").resolve(strict=True)
    env = {**os.environ, "HOROSA_CHART_PORT": str(REFERENCE_PORT), "XUANYU_MOUNT_PYTHON_STATE": str(state),
           "HOROSA_SWISSEPH_PATH": ephe, "HOROSA_SWEPH_PATH": ephe, "SE_EPHE_PATH": ephe}
    with (state / "source.log").open("wb") as log:
        owner = subprocess.Popen([sys.executable, "-B", str(ROOT / "scripts/run-owned.py"), "--claim",
            f"port-{REFERENCE_PORT}", "--stop-on-stdin-close", "--", str(executable), "-E", "-s", "-B", "-X", "utf8",
            str(ROOT / "scripts/audit/run-reference-python.py"), "--horosa-reference-project=" + str(project),
            "--horosa-reference-profile=" + PROFILE], stdin=subprocess.PIPE, stdout=log, stderr=log, env=env, cwd=state)
        try:
            for _ in range(100):
                if owner.poll() is not None:
                    raise RuntimeError("Reference Python exited before accepting requests")
                try:
                    with socket.create_connection(("127.0.0.1", REFERENCE_PORT), timeout=.5):
                        break
                except OSError:
                    time.sleep(.2)
            else:
                raise TimeoutError("Reference Python startup timed out")
            identity = python_identity(owner, project, executable)
            yield identity
            if python_identity(owner, project, executable) != identity:
                raise ValueError("Reference Python changed during replay")
        finally:
            owner.stdin.close()
            if owner.wait(timeout=30):
                raise RuntimeError("Reference Python supervisor reported an error")


def result_bytes(raw):
    """Unwrap the native response for Java, retaining every original numeric lexeme."""
    text = raw.decode("utf-8")
    parsed = json.loads(text, parse_float=Decimal)
    if not isinstance(parsed, dict) or "Result" not in parsed:
        raise ValueError("Native reply has no Result field")
    decoder = json.JSONDecoder(parse_float=Decimal)
    cursor = text.index("{") + 1
    for _ in parsed:
        key, cursor = decoder.raw_decode(text, re.compile(r"\s*").match(text, cursor).end())
        cursor = re.compile(r"\s*:\s*").match(text, cursor).end()
        start = cursor
        _, cursor = decoder.raw_decode(text, cursor)
        if key == "Result":
            return text[start:cursor].encode()
        cursor = re.compile(r"\s*,").match(text, cursor).end()
    raise ValueError("Missing native Result")


def post(conn, path, body):
    conn.request("POST", path, body, {"Content-Type": "application/json; charset=utf-8"})
    reply = conn.getresponse()
    return reply.status, reply.read()


def fixtures_for_tests(tests):
    return [path for suite, path, _ in FIXTURES.values() if suite in tests]


def fixture_cases(commit, *, proposing=False, fixture_path=FIXTURE):
    record = json.loads(gzip.decompress(fixture_path.read_bytes()))
    if not any(path == fixture_path and route == record["endpoint"] for _, path, route in FIXTURES.values()):
        raise ValueError("Unregistered original fixture endpoint")
    if not proposing and record["sourceRevision"] != commit:
        raise ValueError("Refresh the calendar fixture for the selected upstream revision")
    cases = {}
    for case in record["cases"]:
        key = (record["endpoint"], json.dumps(case["request"], sort_keys=True))
        if key in cases or digest(case["decodedText"].encode()) != case["decodedSha256"]:
            raise ValueError("Duplicate or altered original response in the calendar fixture")
        cases[key] = (case["httpStatus"], case["decodedSha256"])
    if not cases:
        raise ValueError("At least one tracked calendar request is required")
    return cases


def java_classpath_arg(state, cp):
    # The verified absolute classpath can exceed Windows CreateProcess' command length.
    path = state / "classpath.args"
    path.write_text('-cp\n"' + cp.replace("\\", "/").replace('"', '\\"') + '"\n', encoding="utf8")
    return "@" + str(path)


def run_junit_phase(rt, state, java, cp, routes, fixtures, native, suites, declared, captured=None):
    rows, errors, fixture_hits = [], [], set()
    mismatch_examples = {}
    state.mkdir()
    (state / "home").mkdir()
    (state / "tmp").mkdir()
    with reference_python(rt, state) as identity, closing(HTTPConnection("127.0.0.1", REFERENCE_PORT, timeout=120)) as original:
        class CalendarBridge(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                try:
                    if self.path not in routes:
                        raise ValueError("Unexpected original calendar route: " + self.path)
                    n = int(self.headers.get("Content-Length", 0))
                    if not 0 < n <= 1024 * 1024:
                        raise ValueError("Invalid calendar request length")
                    body = self.rfile.read(n)
                    params = json.loads(body)
                    source_status, source = post(original, self.path, body)
                    status, result = source_status, source
                    row = {"route": self.path, "requestSha256": digest(body), "sourceStatus": source_status,
                           "sourceSha256": digest(source)}
                    if native:
                        payload = b'{"endpoint":' + json.dumps(routes[self.path]).encode() + b',"params":' + body + b'}'
                        status, raw = post(native, "/api/v1/predict/native", payload)
                        result = result_bytes(raw)
                        a, b = (json.loads(v, parse_float=Decimal) for v in (source, result))
                        row.update(candidateStatus=status, candidateSha256=digest(result),
                                   differences=sorted(server.differences(a, b)))
                        if status != source_status or row["differences"]:
                            # Retain a reproducible wire example once per distinct failure, including numeric lexemes.
                            key = ":".join((row["route"], row["requestSha256"], row["sourceSha256"],
                                            row["candidateSha256"], str(source_status), str(status)))
                            row["example"] = key
                            if key not in mismatch_examples:
                                mismatch_examples[key] = {"requestText": body.decode(), "sourceText": source.decode(),
                                                          "candidateText": result.decode()}
                    key = (self.path, json.dumps(params, sort_keys=True))
                    if key in fixtures:
                        if captured is not None:
                            current = {"request": params, "httpStatus": source_status,
                                       "decodedText": source.decode("utf-8"), "decodedSha256": digest(source)}
                            tree = json.loads(source)
                            valid = (isinstance(tree.get("months"), list) if self.path == "/jieqi/nongli" else
                                     type(tree.get("Jupiter", {}).get("altitudeAppa")) in (int, float))
                            if source_status != 200 or not valid:
                                errors.append(f"Missing original calendar result for {key}")
                            if key in captured and current != captured[key]:
                                errors.append(f"Repeated original calendar response differs for {key}")
                            captured[key] = current
                        elif (source_status, digest(source)) != fixtures[key]:
                            errors.append(f"Fresh reference response differs from the tracked fixture for {key}")
                        fixture_hits.add(key)
                    rows.append(row)
                    self.send_response(status)
                    self.send_header("Content-Type", "application/json; charset=utf-8")
                    self.send_header("Content-Length", str(len(result)))
                    self.end_headers()
                    self.wfile.write(result)
                except Exception as exc:
                    errors.append(str(exc))
                    self.send_error(500)

        with HTTPServer(("127.0.0.1", JUNIT_PORT), CalendarBridge) as bridge:
            worker = Thread(target=bridge.serve_forever, daemon=True)
            worker.start()
            try:
                command = [str(java), "-Dfile.encoding=UTF-8", "-Duser.home=" + str(state / "home"),
                    "-Djava.io.tmpdir=" + str(state / "tmp"), "-Dcachehelper.needcache=false",
                    "-Dparamhash.cache.enable=false", "-Dparamhash.cache.local.enable=false",
                    "-Dparamhash.cache.redis.enable=false", java_classpath_arg(state, cp), "org.junit.runner.JUnitCore", *suites]
                run = subprocess.run(command, cwd=state, capture_output=True, timeout=600)
            finally:
                bridge.shutdown()
                worker.join()
    output = (run.stdout + run.stderr).decode("utf8", errors="replace")
    passed = re.search(r"^OK \((\d+) tests?\)\s*$", output, re.M)
    if not rows or run.returncode or not passed or int(passed[1]) != declared:
        errors.append("Original JUnit suite did not pass every declared test: " + output[-1600:])
    if fixture_hits != fixtures.keys():
        errors.append("The JUnit run did not exercise all selected calendar boundary fixtures")
    return {"rows": rows, "examples": mismatch_examples, "errors": errors, "tested": int(passed[1]) if passed else 0, "exit": run.returncode,
            "fixtureMatches": len(fixture_hits), "fixtureMatchesByRoute": dict(Counter(route for route, _ in fixture_hits)),
            "pythonSha256": identity["sha256"]}


def atomic_output(path, raw):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    try:
        with temporary:
            temporary.write(raw)
        os.replace(temporary.name, path)
    finally:
        Path(temporary.name).unlink(missing_ok=True)


def proposed_fixture(commit, source_hash, baseline, fixtures, captured, *, endpoint="/jieqi/nongli", test_path=TEST_PATH):
    if (not baseline["rows"] or baseline["errors"] or baseline["exit"] != 0
            or baseline["tested"] < 1 or not fixtures or captured.keys() != fixtures.keys()):
        raise ValueError("A passing original JUnit baseline and every registered lunar request are required")
    return {"sourceRevision": commit, "endpoint": endpoint, "originalTest": test_path,
            "originalTestSha256": source_hash, "referenceRecordingSha256": digest(active.encoded(baseline["rows"])),
            "cases": [captured[key] for key in fixtures]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("source-root", "runtime", "junit", "hamcrest"):
        parser.add_argument("--" + option, required=True, type=Path)
    for option in ("boot", "jdk", "payload-manifest", "report"):
        parser.add_argument("--" + option, type=Path)
    parser.add_argument("--candidate", type=Path)
    parser.add_argument("--candidate-sha256")
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument("--suite", action="append", metavar="CLASS",
                           help="run a model test from the selected upstream revision (repeatable)")
    selection.add_argument("--all-model-tests", action="store_true",
                           help="run all *Test.java classes directly in the upstream calendar model test directory")
    selection.add_argument("--original-solar-offset", action="store_true",
                           help="run the upstream RealSunTimeOffsetTest directly on the signed Java classes")
    parser.add_argument("--propose-fixture", nargs="?", const="winter-boundary", choices=FIXTURES,
                        help="capture a reviewable fixture from the upstream JUnit baseline only")
    args = parser.parse_args()
    if args.propose_fixture and any((args.candidate, args.candidate_sha256, args.report, args.suite, args.all_model_tests, args.original_solar_offset)):
        parser.error("--propose-fixture uses only original sources and writes to a fixed proposal path")
    if args.propose_fixture:
        proposal_test, proposal_file, proposal_endpoint = FIXTURES[args.propose_fixture]
        args.suite = [Path(proposal_test).stem]
    if args.original_solar_offset and (args.candidate or args.candidate_sha256):
        parser.error("--original-solar-offset runs the original Java assertions; use bazi-solar-offset for HTTP parity")
    uses_candidate = not (args.propose_fixture or args.original_solar_offset)
    if uses_candidate and not (args.candidate and args.candidate_sha256):
        parser.error("normal replay requires --candidate and --candidate-sha256")
    release = json.loads(active.RELEASE.read_bytes())
    commit = release["referenceRevision"]
    routes = {} if args.original_solar_offset else selected_routes(release)
    if uses_candidate:
        binary = args.candidate.resolve(strict=True)
        server.verify_candidate_binary(binary, args.candidate_sha256)
    rt = args.runtime.resolve(strict=True)
    tests, javac, java, libs, proof = checked_runtime(args, commit)
    fixtures = {key: expected for path in fixtures_for_tests(tests)
                for key, expected in fixture_cases(commit, fixture_path=path, proposing=args.propose_fixture).items()}
    metadata = [{"path": path, "sha256": digest(source),
                 "declaredTests": len(re.findall(rb"(?m)^\s*@Test\b", source))}
                for path, source in tests.items()]
    if any(not item["declaredTests"] for item in metadata):
        raise ValueError("An upstream suite contains no declared JUnit tests")
    declared = sum(item["declaredTests"] for item in metadata)
    suites = [Path(path.split("/src/test/java/", 1)[1]).with_suffix("").as_posix().replace("/", ".") for path in tests]
    tmp = ROOT / "target/tmp"
    if tmp.resolve() != tmp:
        raise ValueError("Temporary directory must be inside the workspace target")
    tmp.mkdir(exist_ok=True)
    if server.OUTPUT_ROOT.resolve() != server.OUTPUT_ROOT:
        raise ValueError("Evidence must use the workspace output directory directly")
    report_path = args.report
    if report_path:
        report_path = report_path.resolve()
        if not report_path.is_relative_to(server.OUTPUT_ROOT.resolve()) or report_path.suffix != ".json":
            raise ValueError("Keep the JSON report inside target/workspace-test-artifacts/backend-source-cases")
    server.PORT, server.ORIGIN = CANDIDATE_PORT, f"http://127.0.0.1:{CANDIDATE_PORT}"
    report = {"sourceRevision": commit, "originalTests": metadata,
              "candidateSha256": args.candidate_sha256, "runtime": proof}
    if len(metadata) == 1:
        report.update(originalTest=metadata[0]["path"], originalTestSha256=metadata[0]["sha256"])
    junit = args.junit.resolve(strict=True)
    hamcrest = args.hamcrest.resolve(strict=True)
    report.update(junitSha256=file_digest(junit), hamcrestSha256=file_digest(hamcrest))
    with tempfile.TemporaryDirectory(dir=tmp, prefix="calendar-junit-") as folder:
        temp = Path(folder)
        classes = temp / "classes"
        classes.mkdir()
        cp = os.pathsep.join(map(str, [classes, junit, hamcrest, *libs]))
        # Compile exactly the bytes verified against Git even if the checkout changes later.
        sources = []
        for path, source in tests.items():
            local = temp / Path(path).name
            local.write_bytes(source)
            sources.append(str(local))
        subprocess.run([str(javac), "-proc:none", "-encoding", "UTF-8", java_classpath_arg(temp, cp),
                        "-d", str(classes), *sources], cwd=temp, check=True, timeout=120)
        if args.original_solar_offset:
            # This class calls Java mathematics directly; it makes no requests to the Python bridge.
            run = subprocess.run([str(java), "-Dfile.encoding=UTF-8", "-Duser.home=" + str(temp),
                                  "-Djava.io.tmpdir=" + str(temp), java_classpath_arg(temp, cp),
                                  "org.junit.runner.JUnitCore", *suites], cwd=temp, capture_output=True, timeout=120)
            output = (run.stdout + run.stderr).decode("utf8", errors="replace")
            passed = re.search(r"^OK \((\d+) tests?\)\s*$", output, re.M)
            count = int(passed[1]) if passed else 0
            ok = not run.returncode and declared == count and count > 0
            report.update(passed=ok, tested=count, output=output, exit=run.returncode)
            if report_path:
                atomic_output(report_path, active.encoded(report))
            print(json.dumps({"passed": ok, "tests": count, "sourceRevision": commit,
                              "originalTestSha256": metadata[0]["sha256"], "output": output}))
            return 0 if ok else 1
        captured = {}
        report["baseline"] = run_junit_phase(rt, temp / "baseline", java, cp, routes, fixtures, None, suites, declared,
                                             captured=captured if args.propose_fixture else None)
        if args.propose_fixture:
            proposal = proposed_fixture(commit, report["originalTestSha256"], report["baseline"], fixtures, captured,
                                        endpoint=proposal_endpoint, test_path=proposal_test)
            output = server.OUTPUT_ROOT / proposal_file.name.replace(".json.gz", ".proposed.json.gz")
            atomic_output(output, gzip.compress(active.encoded(proposal), mtime=0))
            print(json.dumps({"proposal": str(output), "cases": len(captured), "sha256": file_digest(output),
                              "baselineTests": report["baseline"]["tested"], "calls": len(report["baseline"]["rows"])}))
            return 0
        native_state = temp / "native"
        native_state.mkdir()
        opener = build_opener(ProxyHandler({}), server.NoRedirect())
        with server.isolated_candidate(opener, binary, args.candidate_sha256, native_state), closing(
                HTTPConnection("127.0.0.1", CANDIDATE_PORT, timeout=120)) as native:
            report["candidate"] = run_junit_phase(rt, temp / "candidate", java, cp, routes, fixtures, native, suites, declared)
    baseline, candidate = report["baseline"], report["candidate"]
    def signature(row):
        return row["route"], row["requestSha256"], row["sourceStatus"], row["sourceSha256"]
    same_trace = list(map(signature, baseline["rows"])) == list(map(signature, candidate["rows"]))
    rows = candidate["rows"]
    passed = sum(row["candidateStatus"] == row["sourceStatus"] and not row["differences"] for row in rows)
    ok = same_trace and not baseline["errors"] and not candidate["errors"] and passed == len(rows)
    report.update(passed=ok, sameSourceTrace=same_trace, compared=len(rows), matched=passed)
    if report_path:
        raw = (json.dumps(report, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
        atomic_output(report_path, raw)
    print(json.dumps({"passed": ok, "sourceRevision": commit, "candidateSha256": args.candidate_sha256,
        "baselineTests": baseline["tested"], "candidateTests": candidate["tested"], "sameSourceTrace": same_trace,
        "matched": passed, "compared": len(rows), "routes": dict(Counter(r["route"] for r in rows)),
        "lunarFixtureMatches": candidate["fixtureMatchesByRoute"].get("/jieqi/nongli", 0),
        "fixtureMatchesByRoute": candidate["fixtureMatchesByRoute"], "errors": baseline["errors"] + candidate["errors"],
        "firstMismatches": [r for r in rows if r["differences"] or r["sourceStatus"] != r["candidateStatus"]][:3]}))
    return 0 if ok else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as exc:
        sys.exit(str(exc))
