#!/usr/bin/env python3
"""Compare the local service over TCP with the existing source fixtures.

The 15 reference selections and comparison rules mirror
rust/horosa-service/src/reference_protocol_cases.rs. The 26 XuanShi cases
mirror xuanshi_http_tests.rs: the first case for each action in fixture order.
This script only sends read-only requests and never starts or changes a service.
The 24 final Java calendar cases additionally use direct, gateway and BFF HTTP.
It accepts literal loopback addresses only, ignores proxies, and does not follow
redirects. No credentials or user data files are read.
"""

import argparse
import copy
import gzip
import hashlib
import ipaddress
import json
import math
from pathlib import Path
import struct
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


ROOT = Path(__file__).resolve().parents[2]
FIXTURES = {
    "modern_python": "rust/horosa-contract/test-data/backend-modern-relative-scoped-python-original.json.gz",
    "modern_java": "rust/horosa-contract/test-data/backend-modern-relative-java-original.json.gz",
    "modern_relative_current": "rust/horosa-contract/test-data/backend-modern-relative-v315-projections.json.gz",
    "cetian": "rust/horosa-contract/test-data/backend-cetian-pan-original.json.gz",
    "dated_java": "rust/horosa-contract/test-data/backend-predictive-java-original.json.gz",
    "calc": "rust/horosa-western/test-data/backend-calc-python-original.json",
    "planetarium_java": "rust/horosa-western/test-data/backend-planetarium-state-java-candidate.json",
    "germany_python": "rust/horosa-contract/test-data/backend-germany-raw-protocol-original.json",
    "germany_java": "rust/horosa-contract/test-data/backend-germany-java-protocol-candidate.json.gz",
    "germany_current": "rust/horosa-contract/test-data/backend-germany-v315-delta.json",
    "predictive_python": "rust/horosa-service/test-data/backend-predictive-protocol-python-original.json.gz",
    "predictive_java": "rust/horosa-service/test-data/backend-predictive-protocol-java-original.json.gz",
    "planetarium_python": "rust/horosa-western/test-data/backend-planetarium-state-original-oracle.json",
    "calendar_java": "rust/horosa-contract/test-data/backend-calendar-final-java.json.gz",
    "calendar_legacy": "rust/server-rs/tests/goldens/calendar.json.gz",
    "xuanshi_core": "rust/horosa-core/tests/data/xuanshi-core-oracle.json",
    "xuanshi_editorial": "rust/horosa-core/tests/data/xuanshi-editorial-oracle.json",
    "xuanshi_celestial": "rust/horosa-core/tests/fixtures/xuanshi-celestial-oracle.json",
    "xuanshi_events": "rust/horosa-core/tests/fixtures/xuanshi-events-original.json",
}
XUANSHI_ORDER = ("xuanshi_core", "xuanshi_editorial", "xuanshi_celestial", "xuanshi_events")
PD_ENDPOINTS = {"predict/java/pd", "predict/python/pd"}
PLANETARIUM_ENDPOINTS = {"planetarium/state", "planetarium/python/state"}
MAX_RESPONSE_BYTES = 64 * 1024 * 1024
EXPECTED_REQUESTS = 128


def reject_constant(value):
    raise ValueError(f"invalid JSON number {value}")


def parse_json(data):
    return json.loads(data, parse_constant=reject_constant)


def read_fixtures():
    sources, provenance = {}, {}
    for name, relative in FIXTURES.items():
        raw = (ROOT / relative).read_bytes()
        decoded = gzip.decompress(raw) if relative.endswith(".gz") else raw
        sources[name] = parse_json(decoded)
        provenance[name] = {
            "path": relative,
            "sha256": hashlib.sha256(raw).hexdigest(),
            "bytes": len(raw),
        }
    return sources, provenance


def row(source, key, value):
    return next(case for case in source["cases"] if case.get(key) == value)


def project_germany(sources, provenance, fixture, group, name, historical):
    source = sources["germany_current"]
    if source["tagCommit"] != "b4c252f0d8aa7844c2983baf4bc727f72e2670fc":
        raise ValueError("unexpected source for current Germany projections")
    baseline = source["baseline"][group]
    origin = provenance[fixture]
    if baseline["fixture"] != Path(origin["path"]).name or baseline["sha256"] != origin["sha256"]:
        raise ValueError(f"Germany reference fixture changed: {fixture}")
    expected = copy.deepcopy(historical)
    for change in source["changes"][group][name]:
        pointer = change["path"]
        if pointer not in ("/midpoints", "/aspects/North Node", "/aspects/South Node"):
            raise ValueError(f"unexpected Germany change: {name}{pointer}")
        rows = expected
        for key in pointer[1:].split("/"):
            rows = rows[key]
        start, delete = change["start"], change["delete"]
        if not 0 <= start <= start + delete <= len(rows):
            raise ValueError(f"invalid Germany splice: {name}{pointer}")
        rows[start:start + delete] = change["items"]
    return expected


def reference_cases(sources, provenance):
    cases = []

    def add(endpoint, fixture, key, name, input_key, expected_key, tolerance):
        case = row(sources[fixture], key, name)
        cases.append({"endpoint": endpoint, "fixture": fixture, "selection": name,
                      "input": case[input_key], "expected": case[expected_key],
                      "tolerance": tolerance})

    current = sources["modern_relative_current"]
    if current["commit"] != "b4c252f0d8aa7844c2983baf4bc727f72e2670fc" or current["endpoint"] != "/modern/relative":
        raise ValueError("unexpected source for current relative projections")
    for endpoint, fixture, key, name in (("modern/python/relative", "modern_python", "name", "comparison-whole-sign"),
                                        ("modern/relative", "modern_java", "id", "numeric-string-chart-settings")):
        add(endpoint, fixture, key, name, "request", "expected", 1e-8)
        case = cases[-1]
        source = current["fixtures"][Path(provenance[fixture]["path"]).name]
        projection = source["cases"][name]
        if source["sha256"] != provenance[fixture]["sha256"] or projection["request"] != case["input"]:
            raise ValueError(f"relative reference input changed: {name}")
        expected = copy.deepcopy(case["expected"])
        for pointer, value in projection["changes"].items():
            path = [part.replace("~1", "/").replace("~0", "~") for part in pointer[1:].split("/")]
            parent = expected
            for part in path[:-1]:
                parent = parent[part]
            if parent[path[-1]] == value:
                raise ValueError(f"unchanged relative projection {name}{pointer}")
            parent[path[-1]] = value
        case["expected"] = expected
    add("calc/python/cotrans", "calc", "name", "negative-float-type", "request", "expected", 1e-8)
    add("planetarium/state", "planetarium_java", "id", "unlisted-python-options", "params", "expected", 2e-7)
    add("germany/python/midpoint", "germany_python", "name", "nested-zodiac", "request", "expected", 1e-8)
    cases[-1]["expected"] = project_germany(sources, provenance, "germany_python", "rawPython", "nested-zodiac", cases[-1]["expected"])
    add("predict/python/pd", "predictive_python", "name", "pd-nested-options-years-ignored", "request", "expected", 1e-7)
    add("predict/java/pd", "predictive_java", "name", "pd-ad-string-float-zero", "request", "expected", 1e-7)
    add("predict/python/zr", "predictive_python", "name", "zr-ad-bool-false", "request", "expected", 1e-8)
    add("predict/zr", "predictive_java", "name", "zr-ad-string-float-zero", "request", "expected", 1e-8)

    case = row(sources["cetian"], "name", "requested-classic")
    cases.append({"endpoint": "cetian/pan", "fixture": "cetian", "selection": "requested-classic",
                  "input": case["request"], "expected": case["response"]["Result"], "tolerance": 1e-7})
    for endpoint, name in (("predict/profection", "profection-java-coercions"),
                           ("predict/solararc", "solararc-coercion-defaults")):
        case = row(sources["dated_java"], "id", name)
        if case["ok"] is not True:
            raise ValueError(f"fixture source case {name} is not successful")
        cases.append({"endpoint": endpoint, "fixture": "dated_java", "selection": name,
                      "input": parse_json(case["requestJson"]),
                      "expected": case["response"]["Result"], "tolerance": 1e-8})
    case = row(sources["germany_java"], "id", "zodiac-decimal-text")
    cases.append({"endpoint": "germany/midpoint", "fixture": "germany_java",
                  "selection": "zodiac-decimal-text", "input": parse_json(case["requestJson"]),
                  "expected": project_germany(sources, provenance, "germany_java", "java", "zodiac-decimal-text", case["expected"]),
                  "tolerance": 1e-8})
    case = next(case for case in sources["calc"]["cases"]
                if case["kind"] == "azimuth" and "err" in case["expected"])
    cases.append({"endpoint": "calc/python/azimuth", "fixture": "calc",
                  "selection": case.get("name", "first azimuth error"), "input": case["request"],
                  "expected": case["expected"], "tolerance": 1e-8})
    case = sources["planetarium_python"]["cases"][0]
    cases.append({"endpoint": "planetarium/python/state", "fixture": "planetarium_python",
                  "selection": case.get("name", case.get("id", "first case")),
                  "input": case["params"], "expected": case["expected"], "tolerance": 2e-7})
    if len(cases) != 15:
        raise ValueError(f"expected 15 reference cases, found {len(cases)}")
    return cases


def xuanshi_cases(sources):
    seen, cases = set(), []
    for fixture in XUANSHI_ORDER:
        for case in sources[fixture]["cases"]:
            action = case["action"]
            if action in seen:
                continue
            seen.add(action)
            payload = case["request"] if "request" in case else case["payload"]
            cases.append({"action": action, "fixture": fixture,
                          "selection": case.get("name", case.get("id", "first action case")),
                          "input": payload, "expected": case["expected"]})
    if len(cases) != 26:
        raise ValueError(f"expected 26 distinct XuanShi actions, found {len(cases)}")
    return cases


def calendar_cases(sources, fixtures):
    if fixtures["calendar_java"]["sha256"] != "5fa9c3d12417df8bfd3f9b7a307b954efcadd446377fbad6873a8146d74c2914":
        raise ValueError("final Java calendar recording changed")
    if fixtures["calendar_legacy"]["sha256"] != "f94dd23e08d5b0196803012f3243f637890a03c5ab24a547ea023b02b1ff39c6":
        raise ValueError("original calendar fixture changed")
    source = sources["calendar_java"]
    cases, originals = source["cases"], sources["calendar_legacy"]["cases"]
    if source["meta"]["complete"] is not True or source["meta"]["faults"] != 0 or len(cases) != 24 or len(originals) != 24:
        raise ValueError("calendar recording incomplete")
    for case, original in zip(cases, originals):
        if (case["id"] != original["id"] or case["endpoint"] != "/calendar/month"
                or case["httpStatus"] != 200 or case["decoded"]["ResultCode"] != 0
                or first_difference(case["original"], original["request"], "input", 0.0)
                or first_difference(case["decoded"]["Result"], original["response"]["result"], "result", 0.0)):
            raise ValueError(f"calendar source identity/result mismatch: {case['id']}")
    return list(zip(cases, originals))


def numeric(value):
    return type(value) in (int, float)


def total_float_key(value):
    # IEEE ordering matches Rust f64::total_cmp, including negative zero.
    bits = struct.unpack(">Q", struct.pack(">d", float(value)))[0]
    return (~bits & 0xffffffffffffffff) if bits >> 63 else (bits | (1 << 63))


def pd_group(value, path):
    if not isinstance(value, dict) or not isinstance(value.get("pd"), list):
        return None, f"{path}: missing pd list"
    grouped = copy.deepcopy(value)
    for item in grouped["pd"]:
        if not isinstance(item, list) or len(item) != 5 or not numeric(item[0]):
            return None, f"{path}: invalid pd row"

    def key(item):
        # Rust compares Option<&str>: None precedes Some, then compares arc.
        labels = tuple((1, v) if isinstance(v, str) else (0, "") for v in item[1:4])
        return labels + (total_float_key(item[0]),)

    grouped["pd"].sort(key=key)
    return grouped, None


def first_difference(expected, actual, path, tolerance, excluded_timing=False, exact=False):
    if excluded_timing and path.endswith(".meta.timingMs.total"):
        return None
    if isinstance(expected, dict) and isinstance(actual, dict):
        if set(expected) != set(actual):
            missing = sorted(set(expected) - set(actual))
            extra = sorted(set(actual) - set(expected))
            return f"{path}: object keys differ (missing {missing}, extra {extra})"
        for key in expected:
            diff = first_difference(expected[key], actual[key], f"{path}.{key}", tolerance,
                                    excluded_timing, exact)
            if diff:
                return diff
        return None
    if isinstance(expected, list) and isinstance(actual, list):
        if len(expected) != len(actual):
            return f"{path}: expected {len(expected)} items, got {len(actual)}"
        for index, (want, got) in enumerate(zip(expected, actual)):
            diff = first_difference(want, got, f"{path}[{index}]", tolerance,
                                    excluded_timing, exact)
            if diff:
                return diff
        return None
    if numeric(expected) and numeric(actual):
        if exact:
            return None if type(expected) is type(actual) and expected == actual else f"{path}: number differs"
        try:
            want, got = float(expected), float(actual)
            return None if math.isfinite(want) and math.isfinite(got) and abs(want - got) <= tolerance else f"{path}: number differs (tolerance {tolerance})"
        except (OverflowError, ValueError):
            return f"{path}: number cannot be compared as f64"
    return None if type(expected) is type(actual) and expected == actual else f"{path}: value differs"


def reference_difference(case, body):
    endpoint = case["endpoint"]
    if not isinstance(body, dict) or set(body) != {"ResultCode", "Result"}:
        return f"{endpoint}: invalid envelope keys"
    if type(body["ResultCode"]) is not int or body["ResultCode"] != 0:
        return f"{endpoint}: ResultCode is not 0"
    expected, actual = case["expected"], body["Result"]
    if endpoint in PD_ENDPOINTS:
        expected, error = pd_group(expected, endpoint)
        if error:
            return error
        actual, error = pd_group(actual, endpoint)
        if error:
            return error
        endpoint += ".grouped"
    return first_difference(expected, actual, endpoint, case["tolerance"],
                            excluded_timing=case["endpoint"] in PLANETARIUM_ENDPOINTS)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def base_url(value):
    parsed = urlsplit(value)
    if (parsed.scheme != "http" or not parsed.hostname or parsed.username is not None
            or parsed.password is not None or parsed.path not in ("", "/")
            or parsed.query or parsed.fragment):
        raise ValueError("base URL must be an HTTP loopback origin without credentials or path")
    try:
        address = ipaddress.ip_address(parsed.hostname)
        port = parsed.port
    except ValueError as error:
        raise ValueError("base URL must use a literal loopback IP and a valid port") from error
    if not address.is_loopback:
        raise ValueError("only literal loopback IPs are allowed")
    host = f"[{address}]" if address.version == 6 else str(address)
    return f"http://{host}" + (f":{port}" if port is not None else "")


def send(opener, base, path, payload, timeout):
    data = json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")
    request = Request(base + path, data=data, headers={"Content-Type": "application/json"}, method="POST")
    started = time.monotonic()
    try:
        with opener.open(request, timeout=timeout) as response:
            status = response.status
            raw = response.read(MAX_RESPONSE_BYTES + 1)
        if len(raw) > MAX_RESPONSE_BYTES:
            return status, None, "response exceeds 64 MiB", time.monotonic() - started
        try:
            body = parse_json(raw)
        except (ValueError, UnicodeDecodeError) as error:
            return status, None, f"invalid JSON response: {error}", time.monotonic() - started
        return status, body, None, time.monotonic() - started
    except HTTPError as error:
        status = error.code
        error.close()
        return status, None, f"HTTP {status}", time.monotonic() - started
    except (URLError, OSError, TimeoutError) as error:
        return None, None, f"request failed: {error}", time.monotonic() - started


def run(base, timeout):
    sources, fixtures = read_fixtures()
    reference = reference_cases(sources, fixtures)
    xuanshi = xuanshi_cases(sources)
    calendar = calendar_cases(sources, fixtures)
    opener = build_opener(ProxyHandler({}), NoRedirect())
    results = []
    for case in reference:
        endpoint = case["endpoint"]
        for transport, path, payload in (
            ("direct", f"/api/v1/{endpoint}", case["input"]),
            ("gateway", "/api/v1/predict/native", {"endpoint": endpoint, "params": case["input"]}),
        ):
            status, body, error, elapsed = send(opener, base, path, payload, timeout)
            if error is None and status != 200:
                error = f"HTTP {status}"
            if error is None:
                error = reference_difference(case, body)
            results.append({"group": "reference", "transport": transport, "endpoint": endpoint,
                            "fixture": case["fixture"], "selection": case["selection"],
                            "status": status, "passed": error is None,
                            "difference": error, "elapsedSeconds": round(elapsed, 3)})
    for case, original in calendar:
        for transport, path, payload in (
            ("direct", "/api/v1/calendar/month", case["request"]),
            ("gateway", "/api/v1/predict/native", {"endpoint": "calendar/month", "params": case["request"]}),
            ("bff", "/api/v1/charts/calculate", original["request"]),
        ):
            status, body, error, elapsed = send(opener, base, path, payload, timeout)
            if error is None and status != 200:
                error = f"HTTP {status}"
            if error is None:
                if transport == "bff":
                    # Same two volatile fields as the existing BFF golden suite.
                    actual = {key: value for key, value in body.items()
                              if key not in {"calculatedAt", "coreVersion"}} if isinstance(body, dict) else body
                    error = first_difference(original["response"], actual, "calendar.bff", 0.0)
                else:
                    error = reference_difference({"endpoint": "calendar/month", "tolerance": 0.0,
                                                  "expected": case["decoded"]["Result"]}, body)
            results.append({"group": "calendar", "transport": transport, "endpoint": "calendar/month",
                            "fixture": "calendar_java", "selection": case["id"], "input": payload,
                            "status": status, "passed": error is None, "difference": error,
                            "elapsedSeconds": round(elapsed, 3), "actual": body})
    for case in xuanshi:
        action = case["action"]
        status, body, error, elapsed = send(opener, base, f"/api/v1/xuanshi/{action}", case["input"], timeout)
        if error is None and status != 200:
            error = f"HTTP {status}"
        if error is None:
            error = first_difference(case["expected"], body, action, 0.0, exact=True)
        results.append({"group": "xuanshi", "action": action, "fixture": case["fixture"],
                        "selection": case["selection"], "status": status,
                        "passed": error is None, "difference": error,
                        "elapsedSeconds": round(elapsed, 3)})
    passed = sum(result["passed"] for result in results)
    return {"baseUrl": base, "fixtures": fixtures,
            "comparison": {"referenceCases": 15, "referenceRequests": 30,
                           "calendarCases": 24, "calendarRequests": 72,
                           "calendar": "all decoded fields, numeric f64 equality, original array order; BFF calculatedAt/coreVersion excluded",
                           "xuanshiActions": 26, "expectedRequests": EXPECTED_REQUESTS,
                           "pdOrder": "grouped by labels and arc; source order not checked",
                           "excludedField": "planetarium Result.meta.timingMs.total",
                           "xuanshi": "exact JSON"},
            "summary": {"total": len(results), "passed": passed, "failed": len(results) - passed},
            "results": results}


def output_path(value):
    path = Path(value).absolute()
    # Never allow an output path inside user data, including through symlinks.
    for candidate in (path, path.resolve()):
        if any(part.casefold() == ".data" for part in candidate.parts):
            raise ValueError("output cannot be written inside .data")
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8090",
                        help="HTTP origin with a literal loopback IP (default: %(default)s)")
    parser.add_argument("--timeout", type=float, default=120.0,
                        help="per-request timeout in seconds (default: %(default)s)")
    parser.add_argument("--output", help="optional new JSON report path; existing files are never overwritten")
    args = parser.parse_args()
    try:
        base = base_url(args.base_url)
        if not math.isfinite(args.timeout) or args.timeout <= 0:
            raise ValueError("timeout must be a positive finite number")
        # Reserve exclusively before any request; never overwrite an existing file.
        report_file = output_path(args.output).open("x", encoding="utf-8", newline="\n") if args.output else None
    except (ValueError, OSError) as error:
        print(f"audit setup failed: {error}", file=sys.stderr)
        return 2
    try:
        try:
            report = run(base, args.timeout)
            success = report["summary"]["total"] == EXPECTED_REQUESTS and report["summary"]["failed"] == 0
        except Exception as error:
            report = {"baseUrl": base, "summary": {"total": 0, "passed": 0, "failed": 1},
                      "fatal": f"{type(error).__name__}: {error}"}
            success = False
        report["passed"] = success
        # ASCII escaping makes the report safe on Windows consoles of any code page.
        rendered = json.dumps(report, ensure_ascii=True, indent=2, allow_nan=False) + "\n"
        if report_file is not None:
            report_file.write(rendered)
        sys.stdout.write(rendered)
        return 0 if success else 1
    finally:
        if report_file is not None:
            report_file.close()


if __name__ == "__main__":
    sys.exit(main())
