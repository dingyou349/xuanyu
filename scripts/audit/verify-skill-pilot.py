"""Record real pilot HTTP and compare original reference data without changing fixtures.

Uses existing, externally managed chart services. Does not start/stop services,
write expectations, relax numeric precision, or exercise authenticated AI models.
"""
import argparse
import base64
from datetime import datetime, timezone
import gzip
import hashlib
import json
from pathlib import Path
import urllib.error
import urllib.request


ROOT = Path(__file__).resolve().parents[2]
SCHEMA = "horosa.technique.v1"


def digest(value):
    return hashlib.sha256(value).hexdigest()


def differences(expected, actual, path="$", found=None):
    found = [] if found is None else found
    if type(expected) is not type(actual) and not (type(expected) in (int, float) and type(actual) in (int, float)):
        found.append(path + ": type")
    elif isinstance(expected, dict):
        if expected.keys() != actual.keys():
            found.append(path + ": keys " + str(sorted(expected.keys() ^ actual.keys())))
        for key in expected.keys() & actual.keys():
            differences(expected[key], actual[key], path + "." + key, found)
    elif isinstance(expected, list):
        if len(expected) != len(actual):
            found.append(path + ": length")
        for index, (left, right) in enumerate(zip(expected, actual)):
            differences(left, right, f"{path}[{index}]", found)
    elif expected != actual:
        found.append(path + ": value")
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default="http://127.0.0.1:18792")
    parser.add_argument("--chart-origin", default="http://127.0.0.1:8899")
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--bazi-reference", required=True, type=Path, help="Independent current original-source capture from record-skill-pilot-bazi.mjs")
    args = parser.parse_args()
    for origin in (args.origin, args.chart_origin):
        from urllib.parse import urlsplit
        parsed = urlsplit(origin)
        if parsed.scheme != "http" or parsed.hostname not in ("127.0.0.1", "localhost", "::1") or parsed.path not in ("", "/") or parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise SystemExit("Acceptance origins must be fixed HTTP loopback origins")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    checks, recordings = [], []
    pin = json.loads((ROOT / "backend/skill-bridge/client-pin.json").read_text(encoding="utf-8"))

    def call(name, url, payload):
        sent = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode()
        request = urllib.request.Request(url, data=sent, headers={"Content-Type": "application/json"})
        try:
            response = urllib.request.urlopen(request, timeout=125)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            raw, status = response.read(), response.status
        decoded = json.loads(raw)
        record = {"url": url, "request": payload, "requestBase64": base64.b64encode(sent).decode(),
                  "status": status, "response": decoded, "responseBase64": base64.b64encode(raw).decode(),
                  "requestSha256": digest(sent), "responseSha256": digest(raw)}
        path = output / f"{name}.json.gz"
        path.write_bytes(gzip.compress(json.dumps(record, ensure_ascii=False, allow_nan=False).encode()))
        recordings.append({"file": path.name, "sha256": digest(path.read_bytes()), "status": status})
        return status, decoded

    def check(name, expected, actual):
        diff = differences(expected, actual)
        checks.append({"name": name, "passed": not diff, "differenceCount": len(diff), "differences": diff[:20]})
        print(("PASS " if not diff else "FAIL ") + name + (": " + str(diff[:3]) if diff else ""), flush=True)

    def run(name, kind, value):
        request = {"schema": SCHEMA, "requestId": name, "technique": kind, "input": value}
        status, result = call(name, args.origin.rstrip("/") + "/api/v1/techniques/run", request)
        check(name + " HTTP", 200, status)
        if status != 200:
            raise RuntimeError(str(result))
        check(name + " identity", request, {key: result[key] for key in request})
        check(name + " pin", pin, {key: result["engine"][key] for key in pin})
        check(name + " complete", True, result["complete"])
        check(name + " authoritative text", result["data"]["export_snapshot"]["export_text"], result["export"]["text"])
        return result

    base = {"date": "1990-01-01", "time": "12:00:00", "zone": "+08:00", "lat": "30n00", "lon": "120e00", "hsys": 1, "zodiacal": 0}
    for suffix, extra in (("default", {}), ("sidereal-location", {"zone": "+05:30", "lat": "28n36", "lon": "77e12", "hsys": 2, "zodiacal": 1, "siderealAyanamsa": "LAHIRI"})):
        birth = {**base, **extra}
        for kind in ("astrochart", "solarreturn"):
            value = dict(birth)
            if kind == "solarreturn":
                value.update(datetime="2026-01-01 12:00:00", dirZone="+05:30", dirLat="28n36", dirLon="77e12")
            name = kind + "-" + suffix
            # Capture the reference directly from the original chart HTTP,
            # before asking the bridge. No candidate output creates expectations.
            remote = {**value, "birth": f"{birth['date']} {birth['time']}", "ad": 1, "asporb": 1.0,
                      "tradition": False, "predictive": kind == "astrochart", "southchart": False, "strongRecption": 0}
            endpoint = "/" if kind == "astrochart" else "/predict/solarreturn"
            status, expected = call(name + "-reference", args.chart_origin.rstrip("/") + endpoint, remote)
            check(name + " reference HTTP", 200, status)
            actual = run(name, kind, value)
            check(name + " entire original HTTP tree", expected, {key: actual["data"].get(key) for key in expected})

    fixture_paths = [ROOT / "web/src-tauri/test-data/bazi-ui-oracle.json", ROOT / "web/tests/fixtures/rizi-original-source-oracle.json"]
    bazi = json.loads(fixture_paths[0].read_text(encoding="utf-8"))
    current_reference = json.loads(gzip.decompress(args.bazi_reference.read_bytes()))
    historic_differences = []
    def decode(index):
        node = bazi["nodes"][index]
        if "atom" in node:
            return node["atom"]
        if "array" in node:
            return [decode(child) for child in node["array"]]
        return {key: decode(child) for key, child in node["object"]}
    for case_id in ("option-1-1-1-1-0-shufa", "option-0-0-0-0-0-shufa"):
        case = next(case for case in bazi["cases"] if case["id"] == case_id)
        value = {"after23NewDay": 1, "lateZiHourUseNextDay": 1, **case["params"]}
        actual = run("bazi-" + case_id, "bazi", value)
        reference = next(case for case in current_reference["cases"] if case["id"] == case_id)
        check("bazi " + case_id + " current original explicit input", value, reference["input"])
        check("bazi " + case_id + " entire current original BaZi tree", reference["result"]["bazi"], actual["data"]["bazi"])
        historic_differences.append({"id": case_id, "differences": differences(decode(case["expectedRef"])["bazi"], actual["data"]["bazi"]),
                                     "reason": "Current original baziShenShaLocal checks monthZhi+gan for TianDe; older frozen fixture omitted it. Old fixture preserved."})

    rizi = json.loads(fixture_paths[1].read_text(encoding="utf-8"))
    persons = [{"id": "self", "role": "self", "name": "甲", "gender": 1, "date": "1990-05-18", "time": "23:30:00", "zone": "+08:00"},
               {"id": "spouse", "role": "spouse", "name": "乙", "gender": 0, "date": "1988-11-28", "time": "16:30:25", "zone": "+08:00"}]
    for count in (1, 2):
        value = {"event": "marriage", "year": 2026, "topN": 5, "persons": persons[:count], "after23NewDay": 1, "lateZiHourUseNextDay": 1, "selectedYmd": None}
        expected = next(case["expected"] for case in rizi["cases"] if case["fn"] == "buildPersonalizedDates" and case["args"] == [{"event": "marriage", "set": count - 1, "year": 2026}])
        result = run("rizi-" + str(count), "rizi", value)
        check(f"rizi {count} entire frozen original ranking tree", expected, result["data"]["result"])
        selected = expected["list"][1]["ymd"]
        result = run(f"rizi-{count}-selected", "rizi", {**value, "selectedYmd": selected})
        check(f"rizi {count} non-first selected day", selected, result["data"]["day"]["solar"]["ymd"])
        check(f"rizi {count} non-first selected text", True, f"日期：{selected}" in result["export"]["text"])
        if count == 2:
            text = next(case["expected"] for case in rizi["cases"] if case["fn"] == "buildRiziSnapshotText" and case["args"] == [{"year": 2026, "event": "marriage", "set": 1, "selectedYmd": expected["list"][0]["ymd"]}])
            check("rizi entire frozen original snapshot", text, run("rizi-snapshot", "rizi", value)["export"]["text"])

    status, error = call("invalid-selected", args.origin.rstrip("/") + "/api/v1/techniques/run",
                         {"schema": SCHEMA, "requestId": "invalid-selected", "technique": "rizi", "input": {**value, "selectedYmd": "2025-01-01"}})
    check("invalid selected date rejected", {"status": 400, "code": "INVALID_TECHNIQUE_INPUT"}, {"status": status, "code": error.get("code")})
    report = {"recordedAt": datetime.now(timezone.utc).isoformat(), "enginePin": pin, "checks": checks, "recordings": recordings,
              "fixtures": [{"file": path.relative_to(ROOT).as_posix(), "sha256": digest(path.read_bytes())} for path in fixture_paths],
              "baziCurrentReference": {"file": str(args.bazi_reference), "sha256": digest(args.bazi_reference.read_bytes()), "sources": current_reference["sources"]},
              "historicBaZiDifferences": historic_differences,
              "runtimeBuildProvenanceVerified": False,
              "scope": "Live gateway/Skill HTTP plus independent original chart HTTP and previously frozen original BaZi/Rizi data. No browser interaction, real WebView IPC or AI-provider generation."}
    (output / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if any(not check["passed"] for check in checks):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
