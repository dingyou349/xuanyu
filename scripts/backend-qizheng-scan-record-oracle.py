"""Record the real reference Qizheng scan and explanation functions.

The reference packages are imported directly, with pyswisseph loaded from the
existing local dependency cache. No source functions or guards are replaced.
The output is a small reproducible contract fixture; the recorded source hashes
make reference changes visible.
"""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
sys.dont_write_bytecode = True
sys.path[:0] = [str(ROOT / ".artifacts/qizheng-original-python"),
                str(REFERENCE / "astropy"), str(REFERENCE / "flatlib-ctrad2")]

import swisseph
from astrostudy import qizheng_election_scan as original
from astrostudy import election_scan_kernel


def record():
    palaces = list("戌酉申未午巳辰卯寅丑子亥")
    leaves = [
        ("body_in_gong", {"body": "月", "values": ["戌", "酉", "申", "未"]}),
        ("body_in_xiu", {"body": "月", "values": ["角", "亢", "氐", "房", "心", "尾", "箕"]}),
        ("dignity", {"body": "火", "values": ["庙", "旺", "平"]}),
        ("dignity_seven", {"body": "水", "values": ["垣", "庙", "旺", "乐", "喜"]}),
        ("deg_lord", {"body": "月", "values": ["木", "金", "土"]}),
        ("speed_state", {"body": "金", "state": "retro"}),
        ("combust", {"body": "水", "mode": "fu"}),
        ("day_night", {"value": "day"}),
        ("asc_gong", {"values": ["戌", "酉", "申", "未"]}),
        ("body_rel", {"bodyA": "日", "bodyB": "月", "rel": "same"}),
        ("hua_lu", {"where": "gong", "values": palaces}),
    ]
    base = {"startDate": "2026-10-12", "startTime": "08:00:00",
            "endDate": "2026-10-12", "endTime": "12:15:00",
            "zone": "+08:00", "gpsLat": 39.9, "gpsLon": 116.4,
            "nodeType": "mean", "lilithType": "mean"}
    cases = []

    def add(name, updates, explain=False, omit=(), explain_time="09:00"):
        req = {**base, **updates}
        for key in omit:
            req.pop(key, None)
        result = original.scan(req)
        row = {"name": name, "request": req, "scan": result}
        if explain:
            detail = {**req, "t": req["startDate"] + " " + explain_time}
            row["explain"] = {"request": detail, "result": original.explain_at(detail)}
        cases.append(row)

    for mode in (2, 3):
        for kind, params in leaves:
            add(f"{kind}-mode-{mode}", {"su28Mode": mode,
                "conditions": {"type": kind, "params": params}}, explain=True)

    leaf1 = {"type": "day_night", "params": {"value": "day"}}
    leaf2 = {"type": "asc_gong", "params": {"values": ["戌", "酉", "申", "未"]}}
    for kind in ("all", "any", "not", "xor"):
        add(f"group-{kind}", {"conditions": {"type": kind,
            "conditions": [leaf1] if kind == "not" else [leaf1, leaf2]}}, explain=True)

    whole = {"type": "body_in_gong", "params": {"body": "日", "values": palaces}}
    for mode in (0, 1, 2, 3):
        add(f"su28-{mode}", {"su28Mode": mode, "conditions": whole})
    for name, start, end, zone in [
        ("negative-zone", "2026-10-12", "2026-10-12", "-05:30"),
        ("quarter-zone", "2026-10-12", "2026-10-12", "+05:45"),
        ("julian-leap", "1500-02-29", "1500-02-29", "+00:00"),
        ("reform", "1582-10-04", "1582-10-15", "+00:00"),
        ("bce", "-0300-07-05", "-0300-07-05", "+00:00"),
    ]:
        add(name, {"startDate": start, "endDate": end, "zone": zone,
                   "conditions": whole})
    add("bce-ad-flag", {"startDate": "0300/07/05", "endDate": "0300/07/05",
                        "ad": -1, "zone": "+00:00", "conditions": whole})
    for date in ("-1000-07-05", "-3000-07-05", "5000-07-05", "10000-07-05"):
        add(f"extended-year-{date}", {"startDate": date, "endDate": date,
            "zone": "+00:00", "conditions": whole}, explain=date in ("-3000-07-05", "10000-07-05"))
    add("defaults", {"conditions": whole}, omit=("startTime", "endTime", "zone"))
    add("string-parameters", {"conditions": whole, "gpsLat": "39.9", "gpsLon": "116.4",
                              "su28Mode": "3", "nodeType": "TRUE"})
    add("hua-lu-other-where", {"conditions": {"type": "hua_lu", "params": {
        "where": "anything", "values": list("角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸")}}})
    for name, updates in [
        ("unused-body", {"conditions": {"type": "day_night", "params": {"value": "day", "body": "不存在"}}}),
        ("string-values", {"conditions": {"type": "body_in_gong", "params": {"body": "日", "values": "戌酉申未午巳辰卯寅丑子亥"}}}),
        ("numeric-values", {"conditions": {"type": "body_in_gong", "params": {"body": "日", "values": 1}}}),
        ("object-values", {"conditions": {"type": "body_in_gong", "params": {"body": "日", "values": [{}]}}}),
        ("null-values", {"conditions": {"type": "hua_lu", "params": {"values": None}}}),
        ("string-threshold", {"conditions": {"type": "speed_state", "params": {"body": "水", "state": "stationary", "threshold": "0.15"}}}),
        ("height-null", {"height": None, "conditions": {"type": "day_night", "params": {}}}),
        ("cardinal-coordinate", {"lat": "26N", "lon": "121E", "conditions": {"type": "day_night", "params": {}}}),
        ("high-altitude", {"height": 12001, "conditions": {"type": "day_night", "params": {"value": "day"}}}),
        ("negative-orb", {"combustOrb": -1, "conditions": {"type": "combust", "params": {"body": "金", "mode": "free"}}}),
        ("wide-orb", {"fuOrb": 100, "conditions": {"type": "combust", "params": {"body": "金", "mode": "fu"}}}),
    ]:
        add(name, updates)
    for zone in (None, ""):
        add("null-zone" if zone is None else "empty-zone", {"zone": zone, "endTime": "20:00:00",
            "conditions": {"type": "day_night", "params": {"value": "day"}}},
            explain=zone is None, explain_time="16:00")
    slow_whole = {"type": "body_in_gong", "params": {"body": "土", "values": palaces}}
    add("span-93-days", {"startDate": "2026-01-01", "endDate": "2026-04-04",
                         "endTime": "08:00:00", "conditions": slow_whole})
    for name, updates in [
        ("invalid-reform-gap", {"startDate": "1582-10-10"}),
        ("invalid-zero-year", {"startDate": "0000-01-01"}),
        ("invalid-date", {"startDate": "2026-02-30"}),
        ("invalid-range", {"endTime": "08:00:00"}),
        ("span-too-large", {"endDate": "2027-02-01"}),
        ("span-one-second-too-large", {"startDate": "2026-01-01", "endDate": "2026-04-04",
                                        "endTime": "08:00:01"}),
        ("string-zero-mode", {"su28Mode": "0"}),
        ("invalid-gps", {"gpsLat": 91}),
        ("invalid-conditions", {"conditions": {"type": "unknown", "params": {}}}),
        ("invalid-not", {"conditions": {"type": "not", "conditions": [whole, whole]}}),
        ("unknown-body", {"conditions": {"type": "body_in_gong",
                                          "params": {"body": "不存在", "values": ["子"]}}}),
    ]:
        add(name, {"conditions": whole, **updates})
    files = ["astropy/astrostudy/qizheng_election_scan.py",
             "astropy/astrostudy/election_scan.py",
             "astropy/astrostudy/election_scan_kernel.py",
             "astropy/astrostudy/civil_calendar.py",
             "astropy/astrostudy/astroextra_parts/common.py",
             "astropy/astrostudy/guolao_const.py", "astropy/astrostudy/perchart.py",
             "flatlib-ctrad2/flatlib/geopos.py",
             "astropy/websrv/_guards.py", "astropy/websrv/webqizhengelectionscansrv.py"]
    missing_request = {**base, "startDate": "-20000-07-05", "endDate": "-20000-07-05", "conditions": whole}
    try:
        original.scan(missing_request)
    except Exception as exc:
        missing = {"request": missing_request, "sourceException": {"type": type(exc).__name__, "detail": str(exc)}}
    else:
        raise RuntimeError("expected real reference Swiss call to reject missing -20000 ephemeris")
    explanation_exceptions = []
    for name, condition in [
        ("unknown-body", {"type": "body_in_gong", "params": {"body": "不存在", "values": ["子"]}}),
        ("unhashable-values", {"type": "body_in_gong", "params": {"body": "日", "values": [{}]}}),
    ]:
        req = {**base, "t": "2026-10-12 09:00", "conditions": condition}
        try:
            original.explain_at(req)
        except Exception as exc:
            explanation_exceptions.append({"name": name, "request": req,
                "sourceException": {"type": type(exc).__name__, "detail": str(exc)}})
        else:
            raise RuntimeError(f"expected source explain exception for {name}")
    invalid_context = {**base, "t": "2026-10-12 09:00", "su28Mode": 1, "conditions": whole}

    def record_api_call(method, request):
        """Capture source output, and reference service's exception payload."""
        try:
            result = getattr(original, "explain_at" if method == "explain" else "scan")(request)
            return {"result": result}
        except Exception as exc:
            # webqizhengelectionscansrv catches uncaught source exceptions.
            return {"result": {"err": "internal", "detail": f"{method} failed"},
                    "sourceException": {"type": type(exc).__name__, "detail": str(exc)}}

    def record_pair(name, condition, updates=None):
        request = {**base, "t": "2026-10-12 09:00", "conditions": condition, **(updates or {})}
        return {"name": name, "request": request,
                "scan": record_api_call("scan", request),
                "explain": record_api_call("explain", request)}

    parameter_cases = [record_pair("missing", {"type": "day_night"})]
    for name, value in [("null", None), ("empty-list", []), ("empty-string", ""),
                        ("false", False), ("zero", 0), ("zero-float", 0.0),
                        ("empty-object", {}), ("bad-string", "bad"),
                        ("list", [1]), ("number", 1), ("true", True),
                        ("object", {"value": "night"})]:
        parameter_cases.append(record_pair(name, {"type": "day_night", "params": value}))
    for name, value in [("empty-list", []), ("empty-string", ""), ("false", False),
                        ("zero", 0), ("bad-string", "bad"), ("number", 1),
                        ("true", True), ("list-keys", ["body", "values"]),
                        ("string-keys", "body values")]:
        parameter_cases.append(record_pair("required-" + name,
            {"type": "body_in_gong", "params": value}))
    for name, children in [
        ("nested-empty-list", [{"type": "day_night", "params": []}]),
        ("nested-bad-string", [{"type": "day_night", "params": "bad"}]),
        ("short-circuit", [{"type": "day_night", "params": {"value": "night"}},
                           {"type": "day_night", "params": "bad"}]),
    ]:
        parameter_cases.append(record_pair(name, {"type": "all", "conditions": children}))

    truthy_cases = []
    mansions = list("角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸")
    for name, value in [("true", True), ("false", False), ("one", 1), ("zero", 0),
                        ("empty-list", []), ("list", [1]), ("empty-object", {}),
                        ("object", {"x": 1})]:
        for field, condition in [
            ("day_night", {"type": "day_night", "params": {"value": value}}),
            ("body_rel", {"type": "body_rel", "params": {"bodyA": "日", "bodyB": "日", "rel": value}}),
            ("speed_state", {"type": "speed_state", "params": {"body": "罗睺", "state": value}}),
            ("hua_lu", {"type": "hua_lu", "params": {"where": value, "values": mansions}}),
        ]:
            truthy_cases.append(record_pair(field + "-" + name, condition))
    for kind, key, mode in [("combust", "combustOrb", "free"), ("fu", "fuOrb", "fu")]:
        for name, value in [("string-zero", "0"), ("string-float-zero", "0.0"),
                            ("number-zero", 0), ("null", None)]:
            truthy_cases.append(record_pair(kind + "-" + name,
                {"type": "combust", "params": {"body": "月", "mode": mode}},
                {"startDate": "2024-04-08", "endDate": "2024-04-08", "startTime": "15:00:00",
                 "endTime": "17:00:00", "t": "2024-04-08 16:00", "zone": "+00:00", key: value}))

    coordinate_cases = []
    for name, updates in [
        ("unsigned-dms", {"lat": "26:04", "lon": "121:30"}),
        ("signed-dms", {"lat": "-26:04:10", "lon": "+121:30:20"}),
        ("latitude-out-of-range", {"lat": "90:01"}),
        ("longitude-out-of-range", {"lon": "181:00"}),
        ("invalid-dms", {"lat": "26::04"}),
    ]:
        coordinate_cases.append(record_pair(name, {"type": "day_night", "params": {}}, updates))

    out = {"meta": {"sourceHashes": {f: hashlib.sha256((REFERENCE / f).read_bytes()).hexdigest() for f in files},
                    "pyswissephVersion": swisseph.version,
                    "source": "unmodified imported reference functions and real geographic guard"},
           "conditiontypes": {"types": sorted(original.CONDITION_TYPES),
                              "groups": list(election_scan_kernel.GROUP_TYPES)},
           "cases": cases, "missingEphemeris": missing,
           "explainExceptions": explanation_exceptions,
           "explainInvalidContext": {"request": invalid_context, "result": original.explain_at(invalid_context)},
           "parameterCases": parameter_cases, "truthyCases": truthy_cases,
           "coordinateCases": coordinate_cases}
    target = ROOT / "rust/horosa-qizheng/test-data/backend-qizheng-scan-original.json"
    target.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    print(f"recorded {len(cases)} source scans, {sum('explain' in c for c in cases)} explanations: {target}")


if __name__ == "__main__":
    record()
