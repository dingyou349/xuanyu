"""Record reference CeTian classic charts across historical civil dates.

The actual Python chart and pan run unchanged; only CherryPy/jsonpickle
transport and Streamlit caching are shimmed.  Source errors are retained as
errors, including the default Moshier ephemeris limit and invalid civil dates.
"""

import argparse
import contextlib
import hashlib
import io
import json
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
PYTHON = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
OUTPUT = ROOT / "rust/horosa-cnyibu/test-data/backend-cetian-classic-historical-original.json"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def record(reference, python_path):
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(python_path), str(reference / "astropy")]
    cherry = types.ModuleType("cherrypy")
    cherry.request = types.SimpleNamespace(method="POST", json=None)
    cherry.response = types.SimpleNamespace(headers={})
    cherry.expose = lambda fn: fn
    cherry.config = lambda **_: (lambda fn: fn)
    cherry.tools = types.SimpleNamespace(json_in=lambda: (lambda fn: fn))
    jsonpickle = types.ModuleType("jsonpickle")
    jsonpickle.encode = lambda value, unpicklable=False: json.dumps(value, ensure_ascii=False)
    streamlit = types.ModuleType("streamlit")
    streamlit.cache_data = lambda **_: (lambda fn: fn)
    sys.modules.update(cherrypy=cherry, jsonpickle=jsonpickle, streamlit=streamlit)

    import swisseph as swe
    import zhconv
    from astrostudy.cetian_ziwei import compute_cetian_ziwei_chart
    from websrv.horosa_engine_common import json_safe, parse_datetime, timezone_to_float
    from websrv.webcetiansrv import CeTianSrv

    base = {"date": "1500-02-29", "time": "12:00:00", "zone": "+08:00",
            "latitude": 39.9, "longitude": 116.4, "gender": "male",
            "method": "kentang", "lunarMode": "classic", "starOrder": "reverse"}
    cases = []

    def add(name, expected_success=True, **changes):
        request = {**base, **changes}
        cherry.request.json = request
        stderr = io.StringIO()
        with contextlib.redirect_stderr(stderr):
            response = json.loads(CeTianSrv().pan())
        success = response.get("ResultCode") == 0
        if success != expected_success:
            raise RuntimeError(f"Unexpected reference result for {name}: {response}; {stderr.getvalue()}")
        if not success:
            cases.append({"name": name, "request": request, "expected_error": response,
                          "reference_error": stderr.getvalue().strip().splitlines()[-1]})
            return
        dt = parse_datetime(request)
        core = {"year": dt.year, "month": dt.month, "day": dt.day,
                "hour": dt.hour, "minute": dt.minute,
                "timezone": timezone_to_float(request["zone"], 8.0),
                "latitude": request["latitude"], "longitude": request["longitude"],
                "gender": "女" if request["gender"] == "female" else "男",
                "method": "kentang", "lunar_mode": "classic",
                "star_order": request["starOrder"]}
        pan = response["Result"]
        cases.append({"name": name, "params": core, "request": request,
                      "expected": json_safe(compute_cetian_ziwei_chart(**core)),
                      "expected_pan": {key: pan[key] for key in ("cetian", "sections", "snapshot")}})

    for date in ("-2990-06-01", "-1000-11-07", "-0301-02-29", "-0300-03-10",
                 "-0002-12-31", "-0001-01-01", "-0001-12-31", "0001-01-01",
                 "0001-06-01", "0500-12-31", "1000-01-01", "1500-02-29",
                 "1582-10-04", "1582-10-15", "1583-01-01", "1600-02-29",
                 "1700-03-01", "1899-12-31", "2051-01-01", "2400-02-29",
                 "2990-06-01"):
        add("civil-" + date, date=date)
    add("bce-ad-field", date="0300-03-10", ad=-1)
    add("bce-forward-female", date="-0300-03-10", time="23:10:00",
        gender="female", starOrder="forward")
    add("reform-last-julian-utc-next", date="1582-10-04", time="23:59:00", zone="-12:00")
    add("reform-first-gregorian-utc-previous", date="1582-10-15", time="00:00:00", zone="+14:00")
    add("julian-to-gregorian-year-cross", date="1500-12-31", time="23:30:00", zone="-05:00")
    add("missing-civil-year-zero", expected_success=False, date="0000-01-01")
    add("nonexistent-reform-date", expected_success=False, date="1582-10-10")
    add("invalid-gregorian-leap-day", expected_success=False, date="1700-02-29")
    add("moshier-before-range", expected_success=False, date="-3200-06-01")
    add("moshier-after-range", expected_success=False, date="4000-06-01")

    source_files = ("astropy/astrostudy/cetian_ziwei.py", "astropy/astrostudy/civil_calendar.py",
                    "astropy/websrv/webcetiansrv.py", "astropy/websrv/horosa_engine_common.py")
    return {"source": "Reference CeTianSrv.pan and compute_cetian_ziwei_chart executed unchanged; transport and cache shims only",
            "referenceCommit": "55c75c5b088252fbd718afeffa6d5bcb59254a0c",
            "sourceSha256": {name: digest(reference / name) for name in source_files},
            "swissVersion": swe.version, "swissModuleSha256": digest(Path(swe.__file__)),
            "zhconvDictSha256": digest(Path(zhconv.__file__).parent / "zhcdict.json"),
            "cases": cases}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--python-path", type=Path, default=PYTHON)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(args.reference.resolve()):
        raise SystemExit("Oracle output must be outside the read-only reference tree")
    result = record(args.reference, args.python_path)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Recorded {len(result['cases'])} original historical chart/pan cases to {args.output}")


if __name__ == "__main__":
    main()
