"""Replay frozen Swiss request archives against isolated original processes.

Run without --batch to record and assemble all ten sequences. Each successful
recording is resumable under target, keyed by exact inputs and original runtime.
For a clean recapture use a fresh --evidence-dir. The original archives remain
the immutable request sources and are never replaced.
"""
import argparse
from base64 import b64decode
from contextlib import ExitStack
from decimal import Decimal
import gzip
import importlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time

capture = importlib.import_module("capture-technique-source-order")
ROOT = capture.ROOT
DATA = ROOT / "rust/xuanyu-service/test-data"
REV = "3ce47211ae9a433cc4a621d9c0496c980a8a4750"
PORTS = 19220, 19221, 19222
OUT = ROOT / "target/workspace-test-artifacts/backend-source-cases/current-3161-3ce47211/swiss-order"
SEEDS = {
    "raw-swiss-workers": "8b86d317942e7eeb82641956b1ea440bb1270ea5e1e80ba9bd059409c96fcac3",
    "java-divisional-worker": "be5d0f237d25c9b5bb454c2ff73651e29713068cc16855d9378812dcd4c9f4e2",
    "java-forwarded-workers": "ae5b4e5dba126d22d12a637c8c8f525ca8322782690ecdfc467188d75d7e1c11",
}
TRANSPORT = """
import {sourceTransport} from './scripts/audit/lib/capture-technique-source-order.mjs';
import {readFileSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const [source, py, java, plan, out] = process.argv.slice(1);
const send = await sourceTransport(source, py, java);
const evidence = [];
for (const row of JSON.parse(readFileSync(plan))) {
  const response = await send(row.kind, row.endpoint, row.requestText);
  if (response.requestSha256 !== row.requestSha256 || response.httpStatus !== row.httpStatus)
    throw Error('Unexpected HTTP response for ' + row.route + ' at ' + evidence.length + ': ' + response.httpStatus);
  JSON.parse(response.decodedText);
  evidence.push(response);
}
writeFileSync(out, gzipSync(JSON.stringify(evidence)), {flag:'wx'});
"""


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def load_seeds():
    result = []
    for name, pin in SEEDS.items():
        raw = (DATA / (name + ".json.gz")).read_bytes()
        if capture.digest(raw) != pin:
            raise ValueError(f"Original worker request archive changed: {name}")
        result.append(json.loads(gzip.decompress(raw)))
    return result


def groups(raw, divisional, forwarded):
    for name, seq in raw["sequences"].items():
        yield name, True, [seq]
    for name, pair in raw["pairs"].items():
        yield name, True, pair["captures"]
    for name, seq in raw["defaultPool"].items():
        yield name, False, [seq]
    yield "java-divisional-worker", False, [divisional]
    for name, rows in forwarded["sequences"].items():
        yield name, False, [{"cases": rows}]


def request(row):
    route = row["route"]
    family, language, action = route.split("/", 2)
    endpoint = "/" if route == "reference/python/chart" else ("/astroextra/" if family == "astroextra" else "/") + action
    if row.get("endpoint", endpoint) != endpoint or capture.digest(row["requestText"].encode()) != row["requestSha256"]:
        raise ValueError(f"Unexpected source mapping or request bytes: {route}")
    # The revised Java calendar rejects literal year zero before Xiaohan
    # (NongliHelper.getNongli, monthjie is null). Preserve the entire HTTP error.
    expected = 500 if route == "reference/java/chart" and row.get("caseId") == "chart/year-zero" else row["httpStatus"]
    return {"kind": language + "-direct", "endpoint": endpoint, "httpStatus": expected,
            **{k: row[k] for k in ("route", "requestText", "requestSha256")}}


def read_identity(probe):
    # A listening JVM can still be loading its first controller on a busy host.
    for attempt in range(4):
        try:
            return probe()
        except TimeoutError:
            if attempt == 3:
                raise
            time.sleep(2)


def record(source, runtime, snap, name, single, parts):
    capture.PROFILE = "Fast:Observe:KeepSwiss" if single else "Fast:Off:KeepSwiss"
    rows = [r for p in parts for r in p["cases"]]
    plan = encode([request(r) for r in rows])
    output = OUT / (name + ".json.gz")
    receipt = OUT / (name + ".json")
    pins = {"snapshot": snap, "requestPlanSha256": capture.digest(plan), "profile": capture.PROFILE,
                "referenceRevision": REV, "total": len(rows)}
    if receipt.exists():
        report = json.loads(receipt.read_bytes())
        if (any(report.get(k) != v for k, v in pins.items())
                or report["evidenceSha256"] != capture.digest(output.read_bytes())
                or report["identities"]["python"]["referencePythonProfile"] != capture.PROFILE
                or report["warmup"]["ledger"]["pid"] != report["identities"]["java"]["pid"]
                or not report["warmup"]["completedBeforeRequests"]):
            raise ValueError(f"Unverified existing recording: {name}")
    else:
        print(capture.timestamp(), "starting", name, len(rows), flush=True)
        with tempfile.TemporaryDirectory(prefix="swiss-", dir=ROOT / "target/tmp", ignore_cleanup_errors=True) as tmp:
            state = Path(tmp)
            try:
                with ExitStack() as stack:
                    identity = capture.launch(stack, state, runtime, *PORTS, boot=Path(snap["javaBootInf"]))
                    before = read_identity(identity)
                    warmup = capture.warmup_evidence(state, before["java"]["pid"])
                    (state / "plan.json").write_bytes(plan)
                    subprocess.run(["node", "--input-type=module", "-e", TRANSPORT, source, *map(str, PORTS[:2]),
                                    state / "plan.json", state / "responses.gz"], cwd=ROOT, check=True, timeout=900)
                    if read_identity(identity) != before:
                        raise ValueError(f"Worker identity changed during {name}")
                capture.verify_released(PORTS, [i["pid"] for i in before.values()], identities=before.values())
                body = (state / "responses.gz").read_bytes()
                report = {**pins, "identities": before, "warmup": warmup, "evidenceSha256": capture.digest(body),
                          "released": list(PORTS), "finished": capture.timestamp()}
                output.write_bytes(body)
                receipt.write_bytes(encode(report))
            except BaseException:
                for log in state.glob("*.log"):
                    (OUT / (name + "-" + log.name)).write_bytes(log.read_bytes())
                raise
    evidence = json.loads(gzip.decompress(output.read_bytes()))
    changed = []
    for index, (old, new) in enumerate(zip(rows, evidence, strict=True)):
        wire = b64decode(new["rawBodyBase64"], validate=True)
        if (capture.digest(wire) != new["rawBodySha256"]
                or (new["responseHeaders"].get("encrypted") == "1") != new["encrypted"]
                or not new["encrypted"] and wire != new["decodedText"].encode()):
            raise ValueError(f"Invalid original response for {name} #{index+1}")
        if (new["requestSha256"] != old["requestSha256"] or new["requestText"] != old["requestText"]
                or new["httpStatus"] != request(old)["httpStatus"] or capture.digest(new["decodedText"].encode()) != new["decodedSha256"]):
            raise ValueError(f"HTTP evidence mismatch for {name} #{index+1}")
        if json.loads(old["decodedText"], parse_float=Decimal) != json.loads(new["decodedText"], parse_float=Decimal):
            changed.append(index + 1)
        for key in ("decodedText", "decodedSha256", "httpStatus"):
            old[key] = new[key]
    print(capture.timestamp(), "verified", name, len(rows), "full JSON differences", changed, flush=True)
    return report


def trace_startup(runtime, snap):
    """Observe normal Java self-warmup on an additional, untouched reference pool."""
    capture.PROFILE = "Fast:TraceWorkers:KeepSwiss"
    os.environ["XUANYU_TRACE_FIXTURE_INPUTS"] = "1"
    with tempfile.TemporaryDirectory(prefix="swiss-prelude-", dir=ROOT / "target/tmp", ignore_cleanup_errors=True) as tmp:
        state = Path(tmp)
        with ExitStack() as stack:
            identity = capture.launch(stack, state, runtime, *PORTS, boot=Path(snap["javaBootInf"]))
            before = read_identity(identity)
            warmup = capture.warmup_evidence(state, before["java"]["pid"])
            rows = [json.loads(line) for line in (state / "worker-fixture-inputs.jsonl").read_bytes().splitlines()]
            if not rows or read_identity(identity) != before:
                raise ValueError("Missing or invalid original startup trace")
        capture.verify_released(PORTS, [i["pid"] for i in before.values()], identities=before.values())
    return {"snapshot": snap, "warmup": warmup, "identities": before, "requests": rows}


def project(seeds, reports, snap, source):
    raw, divisional, forwarded = seeds
    trace = json.loads((OUT / "startup-trace.json").read_bytes())
    routes = ["/jieqi/nongli", "/jieqi/nongli", "/jieqi/year", "/jieqi/birth", "/jieqi/birth"] * 4
    if (trace["snapshot"] != snap or not trace["warmup"]["completedBeforeRequests"]
            or [r[1] for r in trace["requests"]] != routes
            or len({r[0] for r in trace["requests"]}) != len(routes)):
        raise ValueError("The original startup sequence changed")
    source_config = source / "astropy/websrv/webchartsrv.py"
    if "'server.thread_pool': 30" not in source_config.read_text(encoding="utf-8-sig"):
        raise ValueError("Default pool configuration changed")
    receipts = {name: capture.digest(encode(report)) for name, report in reports.items()}
    if json.loads((OUT / "verified.json").read_bytes()) != receipts:
        raise ValueError("Unverified worker recordings")
    for lang in ("java", "python"):
        identities = [r["identities"][lang] for r in reports.values()]
        if len({(i["pid"], i["startTicks"]) for i in identities}) != len(reports):
            raise ValueError("Reference processes reused across independent sequences")
    manifest = {"version": 1, "referenceRevision": REV, "seedRevision": raw["referenceRevision"],
                "seedArchiveSha256": SEEDS, "coverageSha256": raw["coverageSha256"],
                "javaPackageProofSha256": snap["javaPackageProofSha256"],
                "pythonPackageSha256": snap["pythonPackageSha256"],
                "startupTraceSha256": capture.digest(encode(trace)),
                "startupRequests": [[route.replace("/jieqi/", "jieqi/python/"), body]
                                    for _, route, body in trace["requests"]],
                "defaultSwissWorkerConfig": {"source": "astropy/websrv/webchartsrv.py",
                    "sha256": capture.digest(source_config.read_bytes()), "count": 30},
                "sourceReports": receipts}
    for data in seeds:
        data["referenceRevision"] = REV
    for key, field in [("sequences", "rawSwissWorkerSequences"), ("defaultPool", "defaultSwissWorkerSequences"),
                       ("pairs", "pairedSwissWorkerRecordings")]:
        manifest[field] = {}
        for name, group in raw[key].items():
            paired = key == "pairs"
            if paired:
                group["workerIdentitySha256"] = capture.digest(encode(reports[name]["identities"]["python"]))
                manifest[field][name] = {}
            for part in group["captures"] if paired else [group]:
                meta = part["meta"]
                if not all(request(r)["kind"] == meta["source"] for r in part["cases"]):
                    raise ValueError("Worker capture source mismatch")
                count = len(part["cases"])
                part["meta"] = {"referenceRevision": REV, "source": meta["source"], "complete": True,
                                "faults": 0, "sourceUnchanged": True, "runtimeUnchanged": True,
                                "inputsUnchanged": True, "caseCount": count, "planned": count,
                                "profile": reports[name]["profile"], "sourceReportSha256": receipts[name]}
                part["sha256"] = capture.digest(encode(part["cases"]))
                receipt = {"sha256": part["sha256"], "fullCoverage": {"sha256": part["coverageSha256"]},
                           "caseCount": count, "sourceReportSha256": receipts[name]}
                if paired:
                    manifest[field][name][meta["source"]] = receipt
                else:
                    manifest[field][name] = receipt
    for data in [divisional, forwarded]:
        for key in ("javaPackageProofSha256", "pythonPackageSha256"):
            data[key] = snap[key]
    divisional["sourceReceiptSha256"] = receipts["java-divisional-worker"]
    forwarded["sourceSha256"] = {k: receipts[k] for k in forwarded["sequences"]}
    for name, data, pin in zip(SEEDS, seeds, ("rawSwissFixtureDecodedSha256", "divisionalDecodedSha256",
                                            "forwardedDecodedSha256"), strict=True):
        body = encode(data)
        manifest[pin] = capture.digest(body)
        (DATA / ("v3161-" + name + ".json.gz")).write_bytes(gzip.compress(body, compresslevel=9, mtime=0))
    (DATA / "v3161-swiss-worker-release.json").write_bytes(json.dumps(manifest, indent=2).encode() + b"\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--evidence-dir", type=Path)
    parser.add_argument("--trace-startup", action="store_true")
    parser.add_argument("--batch", type=int, choices=(1,2,3), help="Run only one isolated batch for parallel capture")
    parser.add_argument("--runtime", type=Path, required=True)
    parser.add_argument("--java-proof", type=Path, required=True)
    args = parser.parse_args()
    global PORTS, OUT
    if args.evidence_dir:
        OUT = args.evidence_dir.resolve()
        if not OUT.is_relative_to((ROOT / "target/workspace-test-artifacts").resolve()):
            raise ValueError("Evidence must remain within workspace test artifacts")
    if args.batch:
        base = {1: 19220, 2: 19240, 3: 19244}[args.batch]
        PORTS = base, base+1, base+2
    source = capture.active.inventory_tool.reference_project()
    OUT.mkdir(parents=True, exist_ok=True)
    (ROOT / "target/tmp").mkdir(exist_ok=True)
    seeds = load_seeds()
    tasks = list(groups(*seeds))
    if args.batch:
        tasks = tasks[{1: slice(0,4), 2: slice(4,7), 3: slice(7,10)}[args.batch]]
    print("Verifying source, Python and Java packages", flush=True)
    snap = capture.snapshot(source, args.runtime, REV, args.java_proof)
    if args.trace_startup or not args.batch and not (OUT / "startup-trace.json").exists():
        trace = trace_startup(args.runtime, snap)
        if snap != capture.snapshot(source, args.runtime, REV, args.java_proof):
            raise ValueError("Source changed during startup capture")
        (OUT / "startup-trace.json").write_bytes(encode(trace))
        os.environ.pop("XUANYU_TRACE_FIXTURE_INPUTS", None)
        if args.trace_startup:
            return
    reports = {name: record(source, args.runtime, snap, name, single, parts) for name, single, parts in tasks}
    if snap != capture.snapshot(source, args.runtime, REV, args.java_proof):
        raise ValueError("Reference source or installed runtime changed during capture")
    load_seeds()
    if args.batch:
        return
    (OUT / "verified.json").write_bytes(encode({name: capture.digest(encode(r)) for name, r in reports.items()}))
    project(seeds, reports, snap, source)


if __name__ == "__main__":
    main()
