"""Compare cold and reused upstream Python Babylon workers with pinned Java and optional formal replay evidence."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stdout
from decimal import Decimal
import gzip
import hashlib
import importlib
import json
import mimetypes
import os
from pathlib import Path
import sys
import tempfile

order = importlib.import_module("inspect-reference-recording-order")
package = importlib.import_module("reference-python-package")
differences = importlib.import_module("replay-reference-archive-storage").differences
ROOT = order.ROOT
SOURCE = ("java:astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/"
          "AstroExtraController.java:AstroExtraController.babylontables")
CASE = "babylontables/nondefault"
ENDPOINT = "/astroextra/babylontables"


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def parse(raw):
    return json.loads(raw, parse_float=Decimal)


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def same(a, b):
    return next(differences(a, b), None) is None


def classify(actual, cold, warm):
    require(not same(cold, warm), "The two recorded worker states are indistinguishable; review the new reference")
    if same(actual, cold):
        return "fresh-worker"
    if same(actual, warm):
        return "used-worker"
    raise ValueError(f"Response differs from both states; first paths: "
                     f"{next(differences(cold, actual))}, {next(differences(warm, actual))}")


def load_evidence(release):
    coverage = order.coverage_for(release)
    groups, (shard, case) = order.catalog(coverage, SOURCE, CASE)
    path = ROOT / shard
    with path.open("rb") as stream:
        require(hashlib.file_digest(stream, "sha256").hexdigest() == groups[shard]["sha256"], "Java shard SHA mismatch")
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        reader = order.Recording(stream)
        java_meta = reader.header()
        row = reader.at(case["index"])
    receipt = release["defaultSwissWorkerSequences"]["pythonBabylon"]
    raw = (ROOT / receipt["path"]).read_bytes()
    require(digest(raw) == receipt["sha256"], "Python worker recording SHA mismatch")
    recorded = json.loads(gzip.decompress(raw))
    meta = recorded["meta"]
    revision = release["referenceRevision"]
    for m, kind in [(java_meta, "java-direct"), (meta, "python-direct")]:
        require(m["source"] == kind and m["referenceRevision"] == revision and m["complete"]
                and m["faults"] == 0 and all(m[k] for k in ("sourceUnchanged", "runtimeUnchanged", "inputsUnchanged")),
                "Inconsistent upstream capture provenance")
    require(row["id"] == case["recordedId"] and row["endpoint"] == ENDPOINT and row["httpStatus"] == 200
            and digest(row["requestText"].encode()) == row["requestSha256"]
            and digest(row["decodedText"].encode()) == row["decodedSha256"], "Java row identity mismatch")
    pool = recorded["cases"]
    count = release["defaultSwissWorkerConfig"]["count"]
    require(0 < count < len(pool), "Worker recording does not include a second pool rotation")
    bodies = []
    for sample in pool:
        require(sample["httpStatus"] == 200 and sample["endpoint"] == ENDPOINT
                and sample["requestSha256"] == row["requestSha256"] and sample["requestText"] == row["requestText"]
                and digest(sample["decodedText"].encode()) == sample["decodedSha256"], "Python sample identity mismatch")
        bodies.append(parse(sample["decodedText"]))
    cold, warm = bodies[0], bodies[count]
    for index, value in enumerate(bodies):
        require(classify(value, cold, warm) == ("fresh-worker" if index < count else "used-worker"),
                f"Recorded state does not follow the documented worker sequence at row {index}")
    return row, meta, cold, warm, {**case, "path": shard}


def candidate_evidence(run, revision, original):
    raw_summary = (run / "summary.json").read_bytes()
    summary = json.loads(raw_summary)
    gates = [g for g in summary["gates"] if g["id"] == "reference-techniques"]
    require(len(gates) == 1, "Expected one formal reference-techniques gate")
    gate = gates[0]
    before, after = gate["identityBefore"], gate["identityAfter"]
    require(gate["complete"] and gate["inputSnapshot"]["unchanged"] and gate["referenceRevision"] == revision
            and gate["candidateIdentity"] == {"beforeVerified": True, "afterVerified": True}
            and before["ok"] and after["ok"] and before["observed"] == after["observed"],
            "Formal candidate identity, input snapshot or reference revision mismatch")
    rows = [r for r in gate["cases"] if (r["sourceId"], r["id"]) == (SOURCE, CASE)]
    require(len(rows) == 1, "Expected one Babylon nondefault case in the formal replay")
    row = rows[0]
    require(row["candidateRoute"] == {"adapter": "native-endpoint", "endpoint": "astroextra/java/babylontables"}
            and row["httpStatus"] == 200 and row["requestSha256"] == original["requestSha256"]
            and row["referenceSha256"] == original["decodedSha256"], "Formal case is for a different Java input or baseline")
    require(row.get("evidence") and row["evidence"].get("response"), "Formal run did not retain this response")
    # Resolve only numeric filenames inside this run, including reports moved to a new machine.
    evidence = row["evidence"]
    n = Path(evidence["request"]).name.removesuffix(".json")
    require(n.isdigit() and Path(evidence["response"]).name == n + ".json.gz", "Unexpected retained evidence path")
    directory = run / "reference-techniques"
    request = (directory / "requests" / (n + ".json")).read_bytes()
    response = gzip.decompress((directory / "responses" / (n + ".json.gz")).read_bytes())
    require(digest(request) == row["candidateRequestSha256"] and digest(response) == row["candidateResponseSha256"]
            and same(parse(request), {"endpoint": row["candidateRoute"]["endpoint"], "params": parse(original["requestText"])}),
            "Retained request or response does not match the formal case")
    return parse(response), {"run": run.name, "summarySha256": digest(raw_summary),
                             "gateStatus": gate["status"], "caseStatus": row["status"],
                             "candidateSha256": before["observed"]["sha256"], "responseSha256": digest(response)}


def verify_runtime(meta, source, project):
    runtime = meta["runtimeIdentity"]
    process = runtime["process"]
    require(process["referencePythonProfile"] == "Fast:Off:KeepSwiss", "Expected ordinary reference worker profile")
    require(digest(Path(sys.executable).read_bytes()) == process["sha256"], "Run with the recorded packaged Python interpreter")
    observed = package.audit_package(source, meta["referenceRevision"], project)
    require(observed["matching"] and observed["packageSha256"] == runtime["pythonPackage"]["packageSha256"],
            "Installed Python project differs from the pinned upstream package")
    recorded_root = Path(process["referencePythonProject"]).parent
    require(any("swisseph" in Path(p).name for p in runtime["artifacts"]), "Swiss extension identity is missing")
    for path, expected in runtime["artifacts"].items():
        local = project.parent / Path(path).relative_to(recorded_root)
        with local.open("rb") as stream:
            require(hashlib.file_digest(stream, "sha256").hexdigest() == expected, f"Changed runtime artifact: {local.name}")


def run_workers(project, request_text, cold, warm):
    ephe = str(project / "flatlib-ctrad2/flatlib/resources/swefiles")
    for key in ("HOROSA_SWISSEPH_PATH", "HOROSA_SWEPH_PATH", "SE_EPHE_PATH"):
        os.environ[key] = ephe
    os.environ["HOROSA_EPHE_PATH_FASTPATH"] = "1"
    sys.path[:0] = [str(project / sub) for sub in ("astropy", "flatlib-ctrad2", "vendor")]
    mimetypes.MimeTypes.read_windows_registry = lambda self, strict=True: None
    # Match ordinary service module initialization on the main thread.
    importlib.import_module("websrv.webchartsrv")
    import cherrypy
    import swisseph
    from flatlib.datetime import Datetime
    from websrv.webastroextrasrv import AstroExtraSrv
    require(Path(swisseph.__file__).resolve().is_relative_to(project.parent / "rt/python"),
            "Swiss extension loaded from outside the packaged interpreter")
    params = json.loads(request_text)
    jd = Datetime(params["date"], params["time"], params["zone"]).jd
    def worker(open_moon):
        if open_moon:
            swisseph.calc_ut(jd, swisseph.MOON, swisseph.FLG_SWIEPH | swisseph.FLG_SPEED)
        moon = swisseph.get_current_file_data(1)
        require(bool(moon[0]) == open_moon, "Unexpected initial Moon ephemeris file state")
        result = []
        for _ in range(2):
            cherrypy.request.method = "POST"
            cherrypy.request.json = json.loads(request_text)
            response = parse(AstroExtraSrv().babylontables())
            result.append(classify(response, cold, warm))
        return {"initialMoonFile": Path(moon[0]).name or None, "denum": moon[3], "responses": result}
    results = []
    for open_moon in (False, True):
        with ThreadPoolExecutor(max_workers=1) as pool:
            outcome = pool.submit(worker, open_moon).result()
        require(outcome["responses"] == (["used-worker", "used-worker"] if open_moon else ["fresh-worker", "used-worker"]),
                "Upstream worker behavior changed")
        results.append(outcome)
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference-root", type=Path, help="upstream Git checkout; defaults to capture metadata")
    parser.add_argument("--runtime-project", type=Path, help="packaged project directory; defaults to capture metadata")
    parser.add_argument("--replay-run", type=Path, help="formal run directory retaining the candidate request and response")
    args = parser.parse_args()
    release = json.loads(order.active.RELEASE.read_bytes())
    row, meta, cold, warm, case = load_evidence(release)
    source = (args.reference_root or Path(meta["referenceRoot"])).resolve(strict=True)
    project = (args.runtime_project or Path(meta["runtimeIdentity"]["process"]["referencePythonProject"])).resolve(strict=True)
    verify_runtime(meta, source, project)
    java = parse(row["decodedText"])
    report = {"referenceRevision": release["referenceRevision"], "javaCase": CASE, "recordingPath": case["path"],
              "recordingIndex": case["index"], "fullReplayIndex": case["fullReplayIndex"],
              "javaResponseSha256": row["decodedSha256"], "javaRecordedState": classify(java["Result"], cold, warm)}
    if args.replay_run:
        body, candidate = candidate_evidence(args.replay_run.resolve(strict=True), release["referenceRevision"], row)
        state = classify(body["Result"], cold, warm)
        require(same({**body, "Result": None}, {**java, "Result": None}), "Java response envelope changed")
        report["formalCandidate"] = {**candidate, "state": state}
    with tempfile.TemporaryDirectory(prefix="xuanyu-babylon-worker-") as temp:
        old = Path.cwd()
        os.chdir(temp)
        try:
            with redirect_stdout(sys.stderr):
                report["originalPythonWorkers"] = run_workers(project, row["requestText"], cold, warm)
        finally:
            os.chdir(old)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError) as exc:
        print(f"Babylon worker diagnostic failed: {exc}", file=sys.stderr)
        sys.exit(1)
