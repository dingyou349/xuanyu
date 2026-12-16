"""Run a fresh anonymous comparison on the designated 3ce47211 Windows reference."""
import argparse
from contextlib import ExitStack
from copy import deepcopy
from datetime import datetime
import http.client
import importlib
import json
import os
from pathlib import Path
import re
import tempfile
from urllib.parse import urlencode
from urllib.request import ProxyHandler, build_opener
from zoneinfo import ZoneInfo

capture = importlib.import_module("capture-technique-source-order")
probes = importlib.import_module("reference-runtime-probes")
archive = probes.archive
clock = capture.clock
ROOT = capture.ROOT
BASE = archive.OUTPUT_ROOT
REV = "3ce47211ae9a433cc4a621d9c0496c980a8a4750"
PORTS = (19230, 19231, 19232)
CANDIDATE = 19233
ZONE = ZoneInfo("Asia/Shanghai")
INVENTORY = BASE / "v316-projected/inventory.json"
FIXTURE = BASE / "v316-dianji-native-fixture/fixture.json"
PATTERNS = ROOT / "rust/xuanyu-service/test-data/bazi-pattern-source.json"
IMAGE = "7937983bf63546d60c92375cfa946da33ffadb39cb62c126cbab9e3ebabe4a9e"
BOOK = "zangfa-zhujing-gjtsjc"
NAME = IMAGE[:20] + ".png"
ROUTES = {
    "clock": {"SystemController." + name for name in ("time", "timeJson", "timeDetail", "prevmonth")},
    "figures": {"DianJiSrv.figure_put", "DianJiSrv.figures_remove"},
    "runtime": {"WebChartSrv.healthz", "WebChartSrv.horosaIdentity", "HorosaIdentityController.execute"},
    "anonymousPattern": {"BaZiPatternController.pattern", "BaZiPatternController.update"},
    "notRun": {"UserChartsController." + name for name in ("addChart", "charts", "deleteChart", "saveMemo", "updateChart")}
              | {"UserDataTransferController.exportData", "QueryChartController.chart"},
}


def require_value(label, actual, expected):
    issues = sorted(archive.differences(expected, actual))
    if issues:
        raise ValueError(f"{label}: values differ at {issues[:10]}")


def inventory(source):
    rows = [row for row in json.loads(INVENTORY.read_bytes())["entries"]
            if row["implementation"].get("replayMode") == "stateful-http"]
    if len(rows) != 18 or {row["symbol"] for row in rows} != set.union(*ROUTES.values()):
        raise ValueError("Review the stateful inventory before running")
    for row in rows:
        path = (source / row["source"]["path"]).resolve(strict=True)
        if not path.is_relative_to(source) or path.suffix not in (".java", ".py"):
            raise ValueError("Unexpected inventory source")
        row["currentSha256"] = capture.original.file_hash(path)
        row["sameSource"] = row["currentSha256"] == row["source"]["sha256"]
        row["scope"] = next(name for name, symbols in ROUTES.items() if row["symbol"] in symbols)
    return rows


def figure_bytes():
    meta = json.loads(FIXTURE.read_bytes())
    data = (FIXTURE.parent / NAME).read_bytes()
    if (meta["book"], meta["img"], meta["sha256"], clock.sha(data)) != (BOOK, NAME, IMAGE, IMAGE):
        raise ValueError("Unexpected public figure fixture")
    return data


def figure_request(port, path, payload):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
    try:
        binary = isinstance(payload, bytes)
        body = payload if binary else json.dumps(payload).encode()
        mime = "application/octet-stream" if binary else "application/json"
        conn.request("POST", path, body, {"Content-Type": mime})
        response = conn.getresponse()
        raw = response.read(65537)
        if len(raw) > 65536:
            raise ValueError("Unexpectedly large figure response")
        content_type = response.getheader("Content-Type", "")
        value = {"png": clock.sha(raw)} if content_type == "image/png" else json.loads(raw)
        return {"path": path, "status": response.status, "value": value, "contentType": content_type,
                "sha256": clock.sha(raw), "requestSha256": clock.sha(body)}
    finally:
        conn.close()


def verify_figures(rows, digest, size):
    empty = {"installed": 0, "bytes": 0, "total": rows[0]["value"].get("total"), "complete": False}
    if type(empty["total"]) is not int or empty["total"] < 2:
        raise ValueError("Expected a populated figure registry")
    missing = {"err": "dianji.figure.not_installed"}
    expected = [empty, missing, {"err": "dianji.figure.bad"}, {"written": True}, {"written": False},
                {**empty, "installed": 1, "bytes": size}, {"png": digest}, {"removed": 1},
                {"removed": 0}, empty, missing]
    require_value("figure transitions", [[r["status"], r["value"]] for r in rows],
                  [[200, value] for value in expected])


def figures(port, root, image):
    prefix = "/api/v1/dianji/" if port == CANDIDATE else "/dianji/"
    key = {"book": BOOK, "img": NAME}
    put = "figure_put?" + urlencode(key)
    file = root / "dianji_figures" / BOOK / NAME
    rows = []
    for action, data in [("figures_status", {}), ("figure", key), (put, b"invalid"), (put, image),
                         (put, image), ("figures_status", {}), ("figure", key), ("figures_remove", {}),
                         ("figures_remove", {}), ("figures_status", {}), ("figure", key)]:
        if action == "figures_remove" and len(rows) == 7:
            if file.resolve(strict=True) != file or file.read_bytes() != image:
                raise ValueError("Figure was not installed in the owned temporary directory")
        row = figure_request(port, prefix + action, data)
        if not rows and (row["status"] != 200 or row["value"].get("installed") != 0):
            raise ValueError("Expected empty temporary figure storage")
        rows.append(row)
    if file.exists():
        raise ValueError("Figure file survived removal")
    verify_figures(rows, IMAGE, len(image))
    return rows


def pattern_value(row, value, cache, created=None):
    value = deepcopy(value)
    result = value.get("Result")
    if not isinstance(result, dict) or "Male" not in result:
        return value
    for gender in ("Male", "Female"):
        fields = result[gender]
        ms, text = fields.pop("tm"), fields.pop("tmStr")
        key = (gender, *(fields.get(name) for name in ("year", "month", "date", "time")), ms)
        if type(ms) is not int or text != datetime.fromtimestamp(ms / 1000, ZONE).strftime("%Y-%m-%d %H:%M:%S"):
            raise ValueError("Invalid pattern timestamp")
        if key not in cache:
            origin = created if created and created["startMs"] <= ms <= created["endMs"] else row
            if not origin["startMs"] <= ms <= origin["endMs"]:
                raise ValueError("Pattern timestamp outside request window")
            cache[key] = origin.get("caseId", origin["startMs"])
        fields["timeOrigin"] = cache[key]
    return value


def java_rows(port, source=None):
    settings = None
    if source:
        ui = source / "astrostudyui/src"
        constants = (ui / "utils/constants.js").read_text(encoding="utf8")
        settings = {key: re.search("export const " + key + r""" = ['"]([^'"]+)""", constants)[1]
                    for key in ("ClientChannel", "ClientApp", "ClientVer", "SignatureKey")}
    rows = [clock.observe_clock(port, method, path, params, settings)
            for method in ("POST", "GET") for path in clock.CLOCK_ROUTES
            for params in ({}, {"time": 0, "zone": "UTC"})]
    cases = [case for case in json.loads(PATTERNS.read_bytes())["cases"]
             if case["role"] == "anonymous" and case["endpoint"] in ("/bazi/pattern", "/bazi/pattern/update")
             and not case["id"].startswith(("pattern/birth-", "pattern/direct-"))]
    for case in cases:
        path = ("" if source else "/api/v1/reference/java") + case["endpoint"]
        row = clock.observe_clock(port, "POST", path, json.loads(case["requestText"]), settings)
        rows.append({**row, "caseId": case["id"]})
    if source:
        decoded = json.loads(clock.checked(["node", capture.HERE / "lib/reference-system-decoder.cjs", ui],
                                           cwd=ui.parent, input=json.dumps(rows).encode()))
    else:
        decoded = [row["text"] for row in rows]
    for row, text in zip(rows, decoded, strict=True):
        row["decodedText"] = text
        del row["text"]
        if "caseId" not in row:
            clock.verify_clock(row, ZONE, encrypted=bool(source))
    return {"clock": rows[:16], "anonymousPattern": rows[16:]}


def calculation_rows(port, source=None):
    settings = None
    if source:
        ui = source / "astrostudyui/src"
        constants = (ui / "utils/constants.js").read_text(encoding="utf8")
        settings = {key: re.search("export const " + key + r""" = ['"]([^'"]+)""", constants)[1]
                    for key in ("ClientChannel", "ClientApp", "ClientVer", "SignatureKey")}
    cases = [case for case in json.loads(PATTERNS.read_bytes())["cases"]
             if case["role"] == "anonymous" and case["endpoint"] in ("/bazi/birth", "/bazi/direct", "/bazi/pattern")
             and case["id"].startswith(("pattern/birth-", "pattern/direct-"))]
    expected = [f"pattern/{route}-{step}" for route in ("birth", "direct")
                for step in ("initializes", "first-read", "repeat")]
    require_value("ordered pattern initialization cases", [case["id"] for case in cases], expected)
    rows = []
    for case in cases:
        path = ("" if source else "/api/v1/reference/java") + case["endpoint"]
        row = observe_large(port, path, json.loads(case["requestText"]), settings)
        rows.append({**row, "caseId": case["id"]})
    if source:
        ui = source / "astrostudyui/src"
        decoded = json.loads(clock.checked(["node", capture.HERE / "lib/reference-system-decoder.cjs", ui],
                                           cwd=ui.parent, input=json.dumps(rows).encode()))
    else:
        decoded = [row["text"] for row in rows]
    for row, text in zip(rows, decoded, strict=True):
        row["decodedText"] = text
        del row["text"]
    return rows


def observe_large(port, path, params, signing=None):
    data = json.dumps(params, separators=(",", ":"), ensure_ascii=False).encode()
    headers = {"Content-Type": "application/json"}
    if signing:
        client = {key: signing[key] for key in ("ClientChannel", "ClientApp", "ClientVer")}
        headers.update(client)
        headers.update(Token="", Signature=clock.sha(
            (signing["SignatureKey"] + "".join(client.values())).encode() + data))
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=120)
    try:
        start = clock.observation_millis()
        conn.request("POST", path, body=data, headers=headers)
        res = conn.getresponse()
        body = res.read(4 * 1024 * 1024 + 1)
        end = clock.observation_millis()
        if len(body) > 4 * 1024 * 1024:
            raise ValueError("Oversized calculation response")
        return {"method": "POST", "path": path, "params": params, "startMs": start, "endMs": end,
                "status": res.status, "contentType": res.getheader("Content-Type"),
                "encrypted": res.getheader("Encrypted") == "1",
                "rawSha256": clock.sha(body), "text": body.decode("utf-8")}
    finally:
        conn.close()


def runtime_rows(opener, candidate):
    rows = []
    for case, lang, method, path in probes.REQUESTS:
        if path == "/":
            continue
        port = CANDIDATE if candidate else (PORTS[1] if lang == "java" else PORTS[0])
        route = f"/api/v1/reference/{lang}{path}" if candidate else path
        reply = probes.request(opener, f"http://127.0.0.1:{port}", method, route)
        if reply["status"] != 200 or (path == "/healthz" and json.loads(reply["body"]).get("warm") is not True):
            raise ValueError(f"Runtime not ready for {case}")
        rows.append({"id": case, **reply})
    return rows


def compare(source, candidate, groups=None):
    issues = []
    for group in groups or ("figures", "runtime", "clock", "anonymousPattern", "calculations"):
        caches = [{}, {}]
        created = [None, None]
        for i, (ref, local) in enumerate(zip(source[group], candidate[group], strict=True)):
            def project(row, index):
                if group == "figures":
                    return [row["status"], row["requestSha256"], row["value"]]
                if group == "runtime":
                    return [row["id"], row["status"], row["cacheControl"], json.loads(row["body"])]
                if group == "clock":
                    return [row[k] for k in ("method", "path", "params", "contentType", "status")]
                body = json.loads(row["decodedText"], object_pairs_hook=clock.unique_object)
                if group == "calculations":
                    if row["status"] != 200:
                        raise ValueError("Expected a successful initialization or pattern read")
                    if row["caseId"].endswith("-initializes"):
                        created[index] = row
                        if "bazi" not in body["Result"]:
                            raise ValueError("Missing calculated chart")
                    elif not all(key in body["Result"] for key in ("Male", "Female")):
                        raise ValueError("Missing pattern results")
                value = pattern_value(row, body, caches[index], created[index])
                return [row["caseId"], row["params"], row["status"], value]

            try:
                left, right = project(ref, 0), project(local, 1)
                require_value(f"{group}/{i}", right, left)
            except (ValueError, KeyError, TypeError) as error:
                issues.append({"group": group, "index": i, "error": str(error)})
    return issues


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", type=Path, required=True)
    parser.add_argument("--java-proof", type=Path, required=True)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--candidate-sha256", required=True)
    parser.add_argument("--focus", choices=("all", "calculations"), default="all")
    args = parser.parse_args()
    source = capture.active.inventory_tool.reference_project()
    runtime = args.runtime.resolve(strict=True)
    binary = args.candidate.resolve(strict=True)
    proof = args.java_proof.resolve(strict=True)
    archive.verify_candidate_binary(binary, args.candidate_sha256)
    report_dir = proof.parent
    if not report_dir.is_relative_to((ROOT / "target").resolve(strict=True)):
        raise ValueError("Use a Java proof within target")
    output = Path(tempfile.mkdtemp(prefix="stateful-", dir=report_dir))
    print("Evidence", output, flush=True)
    report = {"referenceRevision": REV, "started": capture.timestamp(), "inventory": inventory(source),
              "inputSha256": {str(p.relative_to(ROOT)): capture.original.file_hash(p)
                             for p in (INVENTORY, FIXTURE, PATTERNS, Path(__file__).resolve())}}
    image = figure_bytes()
    opener = build_opener(ProxyHandler({}), archive.NoRedirect())
    for key in ("HOROSA_DIANJI_DB", "XUANYU_DIANJI_DATA_DIR", "XUANYU_DB_PATH", "DATABASE_URL"):
        if os.environ.get(key):
            raise ValueError(f"Unset {key} before running a synthetic test")
    try:
        report["snapshot"] = capture.snapshot(source, runtime, REV, proof)
        print("Verified reference", flush=True)
        with tempfile.TemporaryDirectory(prefix="state-", dir=output) as tmp:
            work = Path(tmp).resolve(strict=True)
            with ExitStack() as stack:
                identity = capture.launch(stack, work, runtime, *PORTS, boot=Path(report["snapshot"]["javaBootInf"]))
                owners = report["originalOwners"] = identity()
                report["warmup"] = capture.warmup_evidence(work, owners["java"]["pid"])
                print("Warmup complete", flush=True)
                ref = report["reference"] = {}
                ref["calculations"] = calculation_rows(PORTS[1], source)
                if args.focus == "all":
                    ref["runtime"] = runtime_rows(opener, False)
                    nonce = json.loads(ref["runtime"][2]["body"])["nonce"]
                    if not re.fullmatch("[0-9a-f]{48}", nonce):
                        raise ValueError("Unexpected launch marker")
                    ref["figures"] = figures(PORTS[0], work / "data", image)
                    ref.update(java_rows(PORTS[1], source))
                else:
                    nonce = "stateful-calculation"
                require_value("source ownership", identity(), owners)
            capture.verify_released(PORTS, [v["pid"] for v in owners.values()], identities=owners.values())
            report["sourceReleased"] = True
            print("Source observations", {k: len(v) for k, v in ref.items()}, flush=True)
            archive.PORT = CANDIDATE
            archive.ORIGIN = f"http://127.0.0.1:{CANDIDATE}"
            data = work / "candidate"
            data.mkdir()
            with (work / "candidate.log").open("wb") as log, archive.isolated_candidate(
                    opener, binary, args.candidate_sha256, data, nonce=nonce, log=log) as owner:
                report["candidateOwner"] = owner
                local = report["candidate"] = {}
                local["calculations"] = calculation_rows(CANDIDATE)
                if args.focus == "all":
                    local["runtime"] = runtime_rows(opener, True)
                    local["figures"] = figures(CANDIDATE, data, image)
                    local.update(java_rows(CANDIDATE))
            capture.verify_released((CANDIDATE,), [owner["pid"]], identities=[owner])
            report["candidateReleased"] = True
        report["scratchRemoved"] = not work.exists()
        require_value("source snapshot", capture.snapshot(source, runtime, REV, proof), report["snapshot"])
        report["issues"] = compare(ref, local, ("calculations",) if args.focus == "calculations" else None)
        print("Differences", report["issues"], flush=True)
        report["complete"] = True
        return int(bool(report["issues"]))
    except Exception as error:
        report.update(complete=False, error=str(error))
        raise
    finally:
        report["finished"] = capture.timestamp()
        (output / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf8")


if __name__ == "__main__":
    raise SystemExit(main())
