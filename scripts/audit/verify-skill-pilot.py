"""Compare the selected Skill through the application against the original Windows pages.

Starts private, version-checked reference services, bridge and gateway. All four ports
and the reserved database port must be free. Use --list-cases to inspect the denominator.
"""
import argparse
import base64
from collections import Counter
from contextlib import ExitStack
from datetime import datetime, timezone
import gzip
import hashlib
import importlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import ProxyHandler, Request, build_opener
from uuid import uuid4

from skill_pilot_cases import ENTRIES, EXPORT_CASES, EXTENSIONS, cases, inventory

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PILOT = ROOT / "backend/skill-bridge"
ACTIVE = HERE / "manifests/backend-active-release.json"
OUTPUT = ROOT / "target/workspace-test-artifacts/backend-source-cases/skill-pilot"
TEST = "tests/technique-service-live.integration.test.ts"
CANDIDATE_FILES = (
    "backend/skill-bridge/bridge.py", "backend/skill-bridge/skill_runtime.py", "backend/skill-bridge/rizi.mjs",
    "backend/skill-bridge/client-pin.json", "backend/skill-bridge/upstream-lock.json", "backend/skill-bridge/requirements.lock.txt",
    "shared/techniques/pilot.v1.json", "backend/gateway/main.mjs", "backend/gateway/gateway.mjs", "web/src/api.ts", "web/src/platform/apiTransport.ts",
    "web/src/techniques/chartAdapter.ts", "web/src/techniques/client.ts", "web/src/techniques/protocol.ts",
    "web/src/techniques/settings.ts", "web/src/direction/astroPredictiveNativeRpc.ts",
    "web/src/renderers/calendar/RiziDayPanel.tsx", "web/src/platform/aiExport.ts", "web/" + TEST,
    "scripts/audit/skill_pilot_cases.py", "scripts/audit/verify-skill-pilot.py", "scripts/audit/record-skill-pilot-reference.mjs",
    "scripts/audit/lib/ai-mount-reference-runtime.mjs",
)
ORIGINAL_FILES = (
    "astrostudyui/src/services/astro.js", "astrostudyui/src/components/cntradition/BaZi.js", "astrostudyui/src/utils/baziLunarLocal.js",
    "astrostudyui/src/components/astro/AstroSolarReturn.js", "astrostudyui/src/components/calendar/RiziMain.js",
    "astrostudyui/src/components/calendar/riziEngine.js", "astrostudyui/src/components/calendar/riziSnapshot.js",
    "astrostudyui/src/components/calendar/huangliDay.js", "astrostudyui/headless/build.js", "astrostudyui/package-lock.json",
    "astrostudyui/node_modules/lunar-javascript/index.js", "astrostudyui/node_modules/lunar-javascript/lunar.js",
)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encoded(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def file_hash(path):
    return sha(path.read_bytes())


def read_capture(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def differences(left, right, path="$", found=None):
    found = [] if found is None else found
    numeric = (int, float)
    if type(left) is not type(right) and not (type(left) in numeric and type(right) in numeric):
        found.append(path + ": type")
    elif isinstance(left, dict):
        for key in sorted(left.keys() ^ right.keys()):
            found.append(path + "." + key + (": missing" if key in left else ": unexpected"))
        for key in sorted(left.keys() & right.keys()):
            differences(left[key], right[key], path + "." + key, found)
    elif isinstance(left, list):
        if len(left) != len(right):
            found.append(path + ": length")
        for i, (a, b) in enumerate(zip(left, right)):
            differences(a, b, f"{path}[{i}]", found)
    elif left != right:
        found.append(path + ": value")
    return found


def check(condition, message):
    if not condition:
        raise ValueError(message)


def port_of(origin):
    parsed = urlsplit(origin)
    if parsed.scheme != "http" or parsed.hostname != "127.0.0.1" or not parsed.port or parsed.netloc != f"127.0.0.1:{parsed.port}" or parsed.path or parsed.query or parsed.fragment:
        raise ValueError("Supply a dedicated http://127.0.0.1:<port> origin")
    return parsed.port


def original_trace_matches(ref, kind):
    trace = ref["trace"]
    routes = {"astrochart": ["/chart"], "solarreturn": ["/chart", "/predict/solarreturn"], "bazi": [], "rizi": []}[kind]
    if [call["endpoint"] for call in trace] != routes:
        return False
    for i, call in enumerate(trace):
        params = ref["input"]
        result = ref["result"]
        if kind == "solarreturn":
            if i == 0:
                params = {k: v for k, v in params.items() if k not in ("datetime", "dirZone", "dirLat", "dirLon")}
                result = result["natalChart"]
            else:
                result = {k: v for k, v in result.items() if k != "natalChart"}
        decoded = json.loads(call["decodedText"])
        if (call["server"] != "java" or call["method"] != "POST" or call["status"] != 200 or decoded["ResultCode"] != 0
                or sha(base64.b64decode(call["wireRequestBase64"], validate=True)) != call["wireRequestSha256"]
                or sha(base64.b64decode(call["responseBodyBase64"], validate=True)) != call["responseSha256"]
                or differences(json.loads(call["requestText"]), params) or differences(decoded["Result"], result)):
            return False
    return True


def read_identities(inspect):
    # A busy Windows CIM provider may time out before returning any PID.
    # Each attempt rechecks the listener, parent and executable from scratch.
    for attempt in range(3):
        try:
            return inspect()
        except subprocess.TimeoutExpired:
            if attempt == 2:
                raise


def assess(row, directory, report):
    kind, name = row["technique"], row["id"]
    a, b = name + "-reference.json.gz", name + ".json.gz"
    summary = {"id": name, "status": "failed", "referenceFile": a, "candidateFile": b}
    try:
        ref, dst = read_capture(directory / a), read_capture(directory / b)
        sent = base64.b64decode(dst["requestBase64"], validate=True)
        raw = base64.b64decode(dst["responseBase64"], validate=True)
        req, res = json.loads(sent), json.loads(raw)
        expected = ref["result"]
        actual = {k: v for k, v in res["data"].items() if k not in EXTENSIONS[kind]}
        check(not expected.keys() & EXTENSIONS[kind], "An original result field now collides with a Skill-only extension")
        delta = differences(expected, actual)
        scenario = next(item for item in cases() if item["technique"] == kind and item["id"] == name)
        scenario_input = dict(scenario["input"])
        if "selectIndex" in scenario:
            scenario_input["selectedYmd"] = expected["result"]["list"][scenario["selectIndex"]]["ymd"]
        checks = {
            "referenceIdentity": (ref["id"], ref["technique"], ref["referenceRevision"], ref["referenceProject"]) ==
                                 (name, kind, report["referenceRevision"], report["referenceProject"]),
            "referenceTrace": original_trace_matches(ref, kind),
            "http": dst["url"] == report["gatewayOrigin"] + "/api/v1/techniques/run" and dst["status"] == 200,
            "rawHashes": sha(sent) == dst["requestSha256"] and sha(raw) == dst["responseSha256"],
            "rawDecoded": not differences(req, dst["request"]) and not differences(res, dst["response"]),
            "sameInput": not differences(ref["input"], req["input"]) and not differences(req["input"], res["input"]),
            "declaredInput": not differences(scenario_input, ref["input"]),
            "selectedConsumer": dst["runId"] == report["runId"] and dst["consumerVerified"] is True and dst["technique"] == kind,
            "contract": req["schema"] == res["schema"] == "horosa.technique.v1" and req["requestId"] == res["requestId"] and req["technique"] == res["technique"] == kind,
            "enginePin": res["engine"]["provider"] == "horosa-skill" and all(res["engine"][k] == v for k, v in report["enginePin"].items()),
            "complete": res["complete"] is True and res["export"]["missingSections"] == [],
            "sameRunExport": res["export"]["text"] == res["data"]["export_snapshot"]["export_text"] and bool(res["export"]["sections"]),
            "fullOriginalResult": not delta,
        }
        if name in EXPORT_CASES:
            exported = json.loads((directory / (name + "-exports.json")).read_bytes())
            files = exported["artifacts"]
            checks["realFileExports"] = (exported["engine"] == res["engine"] and exported["pdfPages"] > 0 and
                [f["file"] for f in files] == [name + "." + ext for ext in ("txt", "docx", "pdf")] and all(
                    (directory / f["file"]).stat().st_size == f["bytes"] > 0 and file_hash(directory / f["file"]) == f["sha256"] for f in files))
        if kind == "rizi":
            checks["originalSnapshot"] = expected["snapshot_text"] == res["export"]["text"]
        if kind in ("astrochart", "solarreturn"):
            routes = ["/chart"] if kind == "astrochart" else ["/predict/solarreturn", "/chart"]
            checks["selectedJavaRoutes"] = res["engine"].get("javaChartEndpoints") == routes
        summary.update(status="passed" if all(checks.values()) else "failed", checks=checks,
                       inputSha256=sha(encoded(ref["input"])), expectedSha256=sha(encoded(expected)),
                       actualSha256=sha(encoded(actual)), differenceCount=len(delta), differences=delta[:20],
                       skillOnlyFields=sorted(res["data"].keys() & EXTENSIONS[kind]))
        # The source and candidate full trees remain available, including values at failing paths.
    except (OSError, KeyError, TypeError, ValueError) as exc:
        summary["error"] = str(exc)
    return summary


def invalid_selected(origin, directory):
    value = {**cases()[-1]["input"], "selectedYmd": "2025-01-01"}
    req = {"schema": "horosa.technique.v1", "requestId": "invalid-selected", "technique": "rizi", "input": value}
    sent = encoded(req)
    opener = build_opener(ProxyHandler({}))
    try:
        response = opener.open(Request(origin + "/api/v1/techniques/run", data=sent, headers={"Content-Type": "application/json"}), timeout=12)
    except HTTPError as error:
        response = error
    with response:
        raw = response.read()
        status = response.status
    body = json.loads(raw)
    evidence = {"request": req, "requestBase64": base64.b64encode(sent).decode(), "status": status,
                "response": body, "responseBase64": base64.b64encode(raw).decode(), "requestSha256": sha(sent), "responseSha256": sha(raw)}
    (directory / "invalid-selected.json.gz").write_bytes(gzip.compress(encoded(evidence), mtime=0))
    return status == 400 and body.get("code") == "INVALID_TECHNIQUE_INPUT"


def sources(root, files):
    return {name: file_hash(root / name) for name in files}


def capture(args, report, directory, state):
    original = importlib.import_module("capture-technique-source-order")
    catalogue = original.active.inventory_tool
    reference = catalogue.reference_project()
    check(args.reference_root.resolve(strict=True) == catalogue.REFERENCE_CHECKOUT.resolve(strict=True), "Wrong reference checkout")
    rev = report["referenceRevision"]
    active = json.loads(ACTIVE.read_bytes())["referenceRevision"]
    check(rev == active or args.java_proof is not None, "A pending reference release needs an independently verified Java proof")
    runtime = args.runtime.resolve(strict=True) if args.runtime else original.clock.runtime_root()
    proof = original.snapshot(reference, runtime, rev, args.java_proof)
    report.update(referenceHead=proof["checkout"]["checkoutHead"], referenceProject=str(reference),
                  referenceProof=proof, referenceSources=sources(reference, ORIGINAL_FILES), candidateSources=sources(ROOT, CANDIDATE_FILES))
    venv = PILOT / ".venv/Scripts/python.exe"
    skill = args.skill_root.resolve(strict=True)
    subprocess.run([venv, "-B", ROOT / "scripts/skill-pilot-lock.py", "--skill-root", skill], check=True, timeout=100)
    uv = shutil.which("uv")
    check(uv, "Missing uv for the installed Skill dependency check")
    command = [uv, "pip", "sync", "--offline", "--dry-run", "--system-certs", "--require-hashes", "--python", str(venv),
               str(PILOT / "requirements.lock.txt")]
    deps = subprocess.run(command, capture_output=True, text=True, timeout=90)
    check(deps.returncode == 0 and "Would make no changes" in (deps.stderr + deps.stdout).splitlines(),
          "Pinned Python dependencies require installation: " + deps.stderr[-400:])
    report["skillCheckout"] = {"root": str(skill), "revision": json.loads((PILOT / "upstream-lock.json").read_bytes())["repositoryCommit"],
                              "pythonDependenciesChecked": True, "lockedSourceFiles": len(json.loads((PILOT / "upstream-lock.json").read_bytes())["files"])}
    reference_ports = port_of(args.chart_origin), port_of(args.java_origin), args.database_port
    bridge_port, gateway_port = port_of(args.bridge_origin), port_of(args.origin)
    ports = (*reference_ports, bridge_port, gateway_port)
    check(len(set(ports)) == len(ports), "Five distinct dedicated ports are required")
    for port in ports:
        with original.original.reserved(port):
            pass
    node = Path(shutil.which("node") or "node").resolve(strict=True)
    with ExitStack() as stack:
        def released():
            observed = [*report.get("referenceIdentityBefore", {}).values(), *report.get("candidateIdentityBefore", {}).values()]
            original.verify_released(ports, [obj["pid"] for obj in observed], identities=observed)
            report["releasedPorts"] = list(ports)
        stack.callback(released)
        # The installed interpreter can write its normal application state directory.
        # Use a fresh child for this test so archived profiles never enter the run.
        skill_state_root = PILOT / ".state"
        skill_state_root.mkdir(exist_ok=True)
        skill_state = stack.enter_context(tempfile.TemporaryDirectory(prefix="acceptance-", dir=skill_state_root))
        boot = Path(proof["javaBootInf"]) if args.java_proof else None
        identities = original.launch(stack, state, runtime, *reference_ports, boot=boot)
        first = read_identities(identities)
        report["referenceIdentityBefore"] = first
        report["referenceWarmup"] = original.warmup_evidence(state, first["java"]["pid"])
        bridge = stack.enter_context(original.original.service(state, bridge_port, [venv, "-B", "-X", "utf8", PILOT / "bridge.py",
            "--skill-root", skill, "--port", str(bridge_port), "--java-origin", args.java_origin, "--chart-origin", args.chart_origin,
            "--state-dir", skill_state], os.environ.copy(), state / "bridge.log"))
        gateway = stack.enter_context(original.original.service(state, gateway_port, [node, ROOT / "backend/gateway/main.mjs"],
            {**os.environ, "XUANYU_GATEWAY_PORT": str(gateway_port), "XUANYU_GATEWAY_SKILL_ORIGIN": args.bridge_origin}, state / "gateway.log"))
        report["candidateSupervisors"] = {"bridge": bridge.pid, "gateway": gateway.pid}
        def candidate_identity():
            gateway_id = original.original.identity(gateway, gateway_port, node)
            # uv's Windows venv launcher normally creates one base-Python child.
            # Check both the run-owned ancestry and the bridge command of the listener.
            ps = f"""
$ErrorActionPreference='Stop'
$l=@(Get-NetTCPConnection -LocalPort {bridge_port} -State Listen)
if ($l.Count -ne 1 -or $l[0].LocalAddress -ne '127.0.0.1') {{ exit 1 }}
$p=Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $l[0].OwningProcess)
$parent=Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $p.ParentProcessId)
if ($p.ParentProcessId -ne {bridge.pid} -and $parent.ParentProcessId -ne {bridge.pid}) {{ exit 2 }}
@{{pid=[int]$p.ProcessId;startTicks=(Get-Process -Id $p.ProcessId).StartTime.ToUniversalTime().Ticks.ToString();executable=$p.ExecutablePath;command=$p.CommandLine}} | ConvertTo-Json -Compress
"""
            raw = subprocess.check_output(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", ps], timeout=30)
            bridge_id = json.loads(raw.decode("utf-8-sig"))
            check(str(PILOT / "bridge.py").lower() in bridge_id["command"].lower(), "Unexpected live Skill process")
            bridge_id["executableSha256"] = file_hash(Path(bridge_id["executable"]))
            return {"bridge": bridge_id, "gateway": gateway_id}
        report["candidateIdentityBefore"] = read_identities(candidate_identity)
        plan = {"runId": report["runId"], "referenceProject": str(reference), "referenceRevision": rev,
                "javaOrigin": args.java_origin, "chartOrigin": args.chart_origin, "origin": args.origin,
                "output": str(directory), "clock": datetime.now(timezone.utc).isoformat(), "cases": cases()}
        subprocess.run([node, HERE / "record-skill-pilot-reference.mjs"], input=encoded(plan), cwd=ROOT, timeout=300, check=True)
        for row in plan["cases"]:
            row["input"] = read_capture(directory / (row["id"] + "-reference.json.gz"))["input"]
        plan_path = state / "plan.json"
        plan_path.write_bytes(encoded(plan))
        result = subprocess.run([node, "node_modules/vitest/vitest.mjs", "run", TEST, "--reporter=json", "--outputFile",
            str(directory / "consumer-tests.json")], cwd=ROOT / "web", timeout=1200,
            env={**os.environ, "XUANYU_SKILL_PILOT_PLAN": str(plan_path), "XUANYU_SKILL_PILOT_RECORDINGS": str(directory)})
        report["consumerExitCode"] = result.returncode
        tests = json.loads((directory / "consumer-tests.json").read_bytes())
        assertions = [a for suite in tests["testResults"] for a in suite["assertionResults"]]
        expected_names = [r["id"] + " records the result consumed by the application" for r in plan["cases"]]
        expected_names += [name + " retains authoritative text in every export" for name in EXPORT_CASES]
        report["consumerTestsPassed"] = (result.returncode == 0 and Counter(a["title"] for a in assertions) == Counter(expected_names)
                                         and all(a["status"] == "passed" for a in assertions))
        report["invalidSelectedRejected"] = invalid_selected(args.origin, directory)
        for technique in report["techniques"]:
            rows = [assess(row, directory, report) for row in plan["cases"] if row["technique"] == technique["id"]]
            technique.update(cases=rows, status="passed" if all(row["status"] == "passed" for row in rows) else "failed")
        report["referenceIdentityAfter"] = read_identities(identities)
        report["candidateIdentityAfter"] = read_identities(candidate_identity)
        check(report["referenceIdentityAfter"] == first and report["candidateIdentityBefore"] == report["candidateIdentityAfter"], "Service identity changed during this run")
    check(proof == original.snapshot(reference, runtime, rev, args.java_proof) and report["referenceSources"] == sources(reference, ORIGINAL_FILES)
          and report["candidateSources"] == sources(ROOT, CANDIDATE_FILES), "Source, runtime or comparison logic changed during this run")
    report["status"] = "passed" if all(t["status"] == "passed" for t in report["techniques"]) and report["consumerTestsPassed"] and report["invalidSelectedRejected"] else "failed"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--list-cases", action="store_true")
    parser.add_argument("--run-id")
    catalogue = importlib.import_module("reference-backend-inventory")
    parser.add_argument("--reference-root", type=Path, default=catalogue.REFERENCE_CHECKOUT)
    parser.add_argument("--reference-revision", default=json.loads(ACTIVE.read_bytes())["referenceRevision"])
    parser.add_argument("--runtime", type=Path, help="verified installed Windows runtime")
    parser.add_argument("--java-proof", type=Path, help="verified classpath report for the selected reference revision")
    parser.add_argument("--skill-root", type=Path, default=ROOT.parent / "horosa-skill")
    parser.add_argument("--origin", default="http://127.0.0.1:18961")
    parser.add_argument("--bridge-origin", default="http://127.0.0.1:18960")
    parser.add_argument("--java-origin", default="http://127.0.0.1:18962")
    parser.add_argument("--chart-origin", default="http://127.0.0.1:18963")
    parser.add_argument("--database-port", type=int, default=18964)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--bazi-reference", type=Path, help="Optional historical capture, retained as a digest only")
    args = parser.parse_args()
    if args.list_cases:
        print(json.dumps(inventory()))
        return 0
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    report = {"schemaVersion": 2, "runId": args.run_id or str(uuid4()), "status": "blocked", "recordedAt": datetime.now(timezone.utc).isoformat(),
              "referenceRevision": args.reference_revision, "referenceRoot": str(args.reference_root.resolve()), "gatewayOrigin": args.origin,
              "enginePin": json.loads((PILOT / "client-pin.json").read_bytes()),
              "scope": "Complete original calculation trees; Rizi also includes its entire original snapshot. Skill-only AI enrichments/formatting are retained separately. TXT/DOCX/PDF check transport of the selected Skill output.",
              "techniques": [{"id": k, "status": "blocked", "referenceEntry": v[0], "candidateEntry": v[1], "cases": []} for k, v in ENTRIES.items()]}
    state_root = ROOT / "target/tmp"
    state_root.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".capture-", dir=output) as temp, tempfile.TemporaryDirectory(prefix="skill-pilot-", dir=state_root) as scratch:
        directory = Path(temp)
        try:
            if args.bazi_reference:
                report["historicalBaziReferenceSha256"] = file_hash(args.bazi_reference)
            capture(args, report, directory, Path(scratch))
        except (OSError, KeyError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
            report.update(error=str(error), status="blocked")
            for filename in ("bridge.log", "gateway.log", "python.log", "java.log"):
                log = Path(scratch) / filename
                if log.is_file():
                    report.setdefault("serviceLogTail", {})[filename] = log.read_bytes()[-1800:].decode("utf8", errors="replace")
            for technique in report["techniques"]:
                if technique["status"] == "passed":
                    technique["status"] = "unverified"
        report["recordings"] = [{"file": p.name, "sha256": file_hash(p)} for p in sorted(directory.iterdir())]
        for p in directory.iterdir():
            p.replace(output / p.name)
        temp_report = directory / "report.json"
        temp_report.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
        temp_report.replace(output / "report.json")
    print(json.dumps({k: report.get(k) for k in ("status", "runId", "error", "consumerExitCode")}, ensure_ascii=True))
    for row in report["techniques"]:
        print(f"{row['id']}: {row['status']} ({sum(c['status'] == 'passed' for c in row['cases'])}/{len(row['cases'])})")
    return int(report["status"] != "passed")


if __name__ == "__main__":
    sys.exit(main())
