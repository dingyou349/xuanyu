"""Record the unmodified reference qizheng election HTTP method bodies.

Only the HTTP request/JSON envelope and decorators are replaced. Datetime,
civil calendar and Swiss routines execute from the reference sources and real
pyswisseph against the repository's packaged ephemeris and star catalogue.
The output is reproducible with --reference-root and --python-deps.
"""
import argparse
import ast
import contextlib
import hashlib
import importlib.util
import io
import json
import math
import sys
import traceback
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REF = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")


def load_reference(reference, python_deps):
    sys.path[:0] = [str(python_deps), str(reference / "flatlib-ctrad2")]
    import swisseph
    from flatlib.datetime import Datetime

    calendar_path = reference / "astropy/astrostudy/civil_calendar.py"
    spec = importlib.util.spec_from_file_location("reference_civil_calendar", calendar_path)
    calendar = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(calendar)
    swisseph.set_ephe_path(str(ROOT / "web/src-tauri/resources/ephe"))
    source = reference / "astropy/websrv/webqizhengelectionsrv.py"
    tree = ast.parse(source.read_text(encoding="utf-8"))
    nodes = [n for n in tree.body if isinstance(n, (ast.Assign, ast.FunctionDef, ast.ClassDef))]
    for node in nodes:
        if isinstance(node, ast.ClassDef):
            for method in node.body:
                if isinstance(method, ast.FunctionDef):
                    method.decorator_list = []
    cherrypy = types.SimpleNamespace(request=types.SimpleNamespace(json=None))
    env = {
        "math": math, "traceback": traceback, "swisseph": swisseph,
        "Datetime": Datetime, "civil_revjul": calendar.civil_revjul,
        "format_civil_date": calendar.format_civil_date,
        "cherrypy": cherrypy,
        "jsonpickle": types.SimpleNamespace(encode=lambda value, **_: value),
        "enable_crossdomain": lambda: None,
    }
    exec(compile(ast.fix_missing_locations(ast.Module(body=nodes, type_ignores=[])), str(source), "exec"), env)
    return env["QiZhengElectionSrv"](), cherrypy, swisseph, source, calendar_path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, default=DEFAULT_REF)
    parser.add_argument("--python-deps", type=Path, default=ROOT / ".artifacts/qizheng-original-python")
    args = parser.parse_args()
    service, http, swe, source, calendar = load_reference(args.reference_root, args.python_deps)
    cases = [
        ("pan_beijing_default", "pan", {"date":"2026-10-12", "time":"12:00:00", "zone":"8:00", "gpsLat":39.9, "gpsLon":116.4}),
        ("pan_true_static_custom", "pan", {"date":"2024/04/08", "time":"17:13:40", "zone":"-05:30", "gpsLat":40.7128, "gpsLon":-74.006, "height":55, "nodeType":"true", "lilithType":"true", "ayanamsaDeg":24.25, "staticDate":"1988-08-18", "staticTime":"09:25:30", "eleLifeMode":"custom", "eleLifeCustomTime":"06:17:32", "extraBodies":[{"id":"PurpleClouds", "label":"炁", "lon":179.4, "lat":-1.5, "speed":-0.2}, {"id":"Uranus", "label":"天", "lon":420}, {"id":"bad", "lon":"not-a-number"}]}),
        ("pan_south_noon", "pan", {"date":"2000-01-01", "time":"00:03:14", "zone":"+10:00", "gpsLat":-33.8688, "gpsLon":151.2093, "eleLifeMode":"noon"}),
        ("pan_sunset_polar", "pan", {"date":"2024-06-20", "time":"15:45:00", "zone":"+02:00", "gpsLat":70, "gpsLon":25, "eleLifeMode":"sunset"}),
        ("pan_bce", "pan", {"date":"-0300-04-09", "time":"04:12:33", "zone":"+08:00", "gpsLat":31.23, "gpsLon":121.47}),
        ("pan_invalid_custom", "pan", {"date":"2026-03-20", "time":"07:20:00", "gpsLat":0, "gpsLon":0, "eleLifeMode":"custom", "eleLifeCustomTime":"not-time"}),
        ("pan_invalid_static", "pan", {"date":"2025-12-30", "gpsLat":51.5, "gpsLon":-0.12, "staticDate":"not-a-date", "nodeType":"true"}),
        ("solar_beijing", "eclipses", {"date":"2024-01-01", "zone":"+08:00", "count":3, "kind":"solar"}),
        ("lunar_west", "eclipses", {"date":"2026-10-12", "zone":"-05:30", "count":3, "kind":"lunar"}),
        ("solar_historical", "eclipses", {"date":"-0300-04-09", "zone":"+08:00", "count":1}),
        ("eclipse_count_cap", "eclipses", {"date":"2024-01-01", "zone":"+00:00", "count":50, "kind":"lunar"}),
        ("az_north", "azimuthsearch", {"date":"2026-10-12", "time":"00:00:00", "zone":"+08:00", "gpsLat":39.9, "gpsLon":116.4, "height":"ignored by search", "targetAz":0, "days":1, "body":"日"}),
        ("az_venus_southern", "azimuthsearch", {"date":"2024-04-08", "time":"13:17:00", "zone":"-05:30", "gpsLat":-33.8688, "gpsLon":151.2093, "targetAz":455.5, "days":2, "body":"金"}),
        ("az_moon_polar", "azimuthsearch", {"date":"2024-06-20", "time":"07:00:00", "zone":"+02:00", "gpsLat":70, "gpsLon":25, "targetAz":200, "days":1, "body":"月"}),
        ("az_days_and_results_cap", "azimuthsearch", {"date":"2026-10-12", "time":"00:00:00", "zone":"+08:00", "gpsLat":39.9, "gpsLon":116.4, "targetAz":90, "days":100, "body":"火"}),
        # At the equator the Sun reaches 90 degrees near the March equinox.
        # The January request must stop after 30 days; the March case proves
        # this is a real later hit, so the 20-result cap cannot mask a bug.
        ("az_days_cap_before_equinox", "azimuthsearch", {"date":"2025-01-01", "zone":"+00:00", "gpsLat":0, "gpsLon":0, "targetAz":90, "days":100, "body":"日"}),
        ("az_equinoctial_hit", "azimuthsearch", {"date":"2025-03-19", "zone":"+00:00", "gpsLat":0, "gpsLon":0, "targetAz":90, "days":3, "body":"日"}),
    ]
    base = {"date":"2026-10-12", "zone":"+08:00", "gpsLat":39.9, "gpsLon":116.4}
    # Python's `or` supplies the operation-specific defaults only for falsey
    # values. For truthy values flatlib accepts numeric hours, signed lists,
    # booleans and overflow components; malformed types fail at the actual
    # service boundary. These are recordings, not rewritten expectations.
    time_values = [
        ("numeric_half_hour", 6.5), ("numeric_negative", -1.25),
        ("numeric_overflow", 25.5), ("boolean_true", True),
        ("falsey_null", None), ("falsey_zero", 0), ("falsey_boolean", False),
        ("falsey_empty_string", ""), ("falsey_empty_list", []), ("falsey_empty_object", {}),
        ("integer_string", "6"), ("signed_string", "-06:30"),
        ("overflow_string", "25:70:00"), ("signed_list", ["-", 6, 30, 0]),
        ("list_numeric_first", [6, 30]),
    ]
    for name, value in time_values:
        cases.append(("pan_time_"+name, "pan", {**base,"time":value}))
    for name, value in [("numeric", 6.5), ("negative", -1.25),
            ("boolean_true", True), ("falsey_zero", 0), ("falsey_empty_list", []),
            ("signed_list", ["-", 6, 30]), ("invalid_object", {"hour":6}),
            ("invalid_decimal_string", "6.5")]:
        cases.append(("pan_static_life_"+name, "pan", {**base, "time":"07:00:00",
            "staticDate":"1988-08-18", "staticTime":value,
            "eleLifeMode":"custom", "eleLifeCustomTime":value}))
    for name, value in [("numeric", 6.5), ("negative", -1.25),
            ("boolean_true", True), ("falsey_zero", 0), ("signed_list", ["+",6,30])]:
        cases.append(("az_time_"+name, "azimuthsearch", {**base,"time":value,"targetAz":90,"days":1}))
    error_cases = [
        ("pan_invalid_time_object", "pan", {**base,"time":{"hour":6}}),
        ("pan_invalid_time_decimal_string", "pan", {**base,"time":"6.5"}),
        ("pan_invalid_time_list", "pan", {**base,"time":["+",6,"bad"]}),
        ("az_invalid_time_object", "azimuthsearch", {**base,"time":{"hour":6},"targetAz":90,"days":1}),
    ]
    out = []
    for name, method, request in cases + error_cases:
        http.request.json = request
        with contextlib.redirect_stderr(io.StringIO()):
            result = getattr(service, method)()
        wants_error = name in {case[0] for case in error_cases}
        if (result["ResultCode"] != 0) != wants_error:
            raise RuntimeError(f"reference failed for {name}: {result}")
        out.append({"name":name, "method":method, "request":request,
                    "expectedError":wants_error, "expected":result["Result"]})
        print(name, flush=True)
    sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
    ephe_dir = ROOT / "web/src-tauri/resources/ephe"
    flatlib = args.reference_root / "flatlib-ctrad2/flatlib"
    inputs = ["sefstars.txt", "fixstars.cat", "sepl_18.se1", "semo_18.se1", "seplm06.se1", "semom06.se1"]
    artifact = {"meta": {"source":str(source.relative_to(args.reference_root)), "sourceSha256":sha(source),
        "civilCalendarSha256":sha(calendar), "flatlibHashes":{n:sha(flatlib / n) for n in ("datetime.py", "angle.py")},
        "pyswissephVersion":swe.version, "dataHashes":{n:sha(ephe_dir / n) for n in inputs},
        "dataDirectory":"web/src-tauri/resources/ephe", "referenceExecution":"original AST bodies, HTTP and JSON wrappers stubbed"}, "cases":out}
    target = ROOT / "rust/horosa-qizheng/test-data/backend-qizheng-state-original-oracle.json"
    target.write_text(json.dumps(artifact, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {len(out)} cases to {target}")


if __name__ == "__main__":
    main()
