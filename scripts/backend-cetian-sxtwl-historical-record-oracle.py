"""Record the real reference corrected-calendar and book historical charts.

The real source chart and pan execute unchanged with bundled sxtwl, Swiss and
zhconv. Only CherryPy/jsonpickle transport and Streamlit caching are shimmed.
The direct sxtwl getters are also recorded to expose source fallback behavior.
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
OUTPUT = ROOT / "rust/horosa-cnyibu/test-data/backend-cetian-sxtwl-historical-original.json"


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

    import sxtwl
    import _sxtwl
    import swisseph as swe
    import zhconv
    from astrostudy.cetian_ziwei import compute_cetian_ziwei_chart
    from astrostudy.civil_calendar import astro_year, display_year
    from websrv.horosa_engine_common import json_safe, parse_datetime, timezone_to_float
    from websrv.webcetiansrv import CeTianSrv

    base = {"date": "1500-02-29", "time": "12:00:00", "zone": "+08:00",
            "latitude": 39.9, "longitude": 116.4, "gender": "male", "liunianYear": 2026,
            "method": "kentang", "lunarMode": "sxtwl", "starOrder": "reverse"}
    cases = []

    def add(name, **changes):
        request = {**base, **changes}
        cherry.request.json = request
        stderr = io.StringIO()
        with contextlib.redirect_stderr(stderr):
            response = json.loads(CeTianSrv().pan())
        if response.get("ResultCode") != 0:
            raise RuntimeError(f"Reference pan failed for {name}: {response}; {stderr.getvalue()}")
        dt = parse_datetime(request)
        direct = sxtwl.fromSolar(astro_year(dt.year), dt.month, dt.day)
        sxtwl_result = {"lunar_year": display_year(int(direct.getLunarYear())),
                        "lunar_month": int(direct.getLunarMonth()),
                        "lunar_day": int(direct.getLunarDay()),
                        "is_leap_month": bool(direct.isLunarLeap())}
        core = {"year": dt.year, "month": dt.month, "day": dt.day,
                "hour": dt.hour, "minute": dt.minute,
                "timezone": timezone_to_float(request["zone"], 8.0),
                "latitude": request["latitude"], "longitude": request["longitude"],
                "gender": "女" if request["gender"] == "female" else "男",
                "method": request["method"], "lunar_mode": request["lunarMode"],
                "star_order": request["starOrder"],
                "shen_gong_mode": request.get("shenGongMode", "yizheng"),
                "daxian_mode": request.get("daxianMode", "yiyu"),
                "brightness_school": request.get("brightnessSchool", "yiyu")}
        original = json_safe(compute_cetian_ziwei_chart(**core))
        if any(original[key] != value for key, value in sxtwl_result.items()):
            raise RuntimeError(f"Reference silently fell back from sxtwl for {name}")
        pan = response["Result"]
        expected_pan = {key: pan[key] for key in ("cetian", "sections", "snapshot")}
        if "yiyu" in pan:
            expected_pan["yiyu"] = pan["yiyu"]
        cases.append({"name": name, "params": core, "request": request,
                      "sxtwl": sxtwl_result, "expected": original, "expected_pan": expected_pan})

    def add_source_pan_error(name, **changes):
        request = {**base, **changes}
        cherry.request.json = request
        stderr = io.StringIO()
        with contextlib.redirect_stderr(stderr):
            response = json.loads(CeTianSrv().pan())
        if response.get("ResultCode") == 0:
            raise RuntimeError(f"Expected actual reference pan failure for {name}: {response}")
        dt = parse_datetime(request)
        raw = sxtwl.fromSolar(astro_year(dt.year), dt.month, dt.day)
        cases.append({"name": name, "request": request, "expected_error": response,
                      "reference_error": stderr.getvalue().strip().splitlines()[-1],
                      "source_lunar_month": int(raw.getLunarMonth())})

    for date in ("-2990-06-01", "-1000-11-07", "-0720-06-01", "-0301-02-29",
                 "-0300-03-10", "-0101-06-01", "-0001-12-31", "0001-01-01",
                 "0001-06-01", "0500-12-31", "1000-01-01", "1500-02-29",
                 "1582-10-04", "1582-10-15", "1583-01-01", "1600-02-29",
                 "1700-03-01", "1899-12-31", "2051-01-01", "2400-02-29", "2990-06-01"):
        add("original-" + date, date=date)
    for date in ("-1000-11-07", "-0300-03-10", "-0001-12-31", "0001-01-01",
                 "0500-12-31", "1500-02-29", "1582-10-04", "1582-10-15",
                 "1899-12-31", "2051-01-01", "2990-06-01"):
        add("book-" + date, date=date, method="book")
    add("bce-ad-forward", date="0300-03-10", ad=-1, starOrder="forward", gender="female")
    add("book-bce-options", date="-0300-03-10", method="book", gender="female",
        shenGongMode="literal", daxianMode="legacy", brightnessSchool="quanji",
        liunianQishaMode="suishu", tianluoMode="zhongtian")
    add("utc-cross-reform", date="1582-10-04", time="23:59:00", zone="-12:00")
    for date in ("0023-12-01", "0023-12-31", "0239-12-12", "0240-01-12"):
        add("boundary-" + date, date=date)
    for date in ("-0723-12-27", "-0723-12-28", "-0723-12-31", "-0722-01-01"):
        add("source-year-transition-" + date, date=date)
    add_source_pan_error("source-month-136-book", date="0023-12-02", method="book")
    add_source_pan_error("source-month-136-original", date="0239-12-13")

    source_files = ("astropy/astrostudy/cetian_ziwei.py", "astropy/astrostudy/cetian_yiyu.py",
                    "astropy/astrostudy/civil_calendar.py", "astropy/websrv/webcetiansrv.py",
                    "astropy/websrv/horosa_engine_common.py")
    return {"source": "Reference CeTianSrv.pan and compute_cetian_ziwei_chart executed unchanged; direct sxtwl getters; transport and cache shims only",
            "referenceCommit": "55c75c5b088252fbd718afeffa6d5bcb59254a0c",
            "sourceSha256": {name: digest(reference / name) for name in source_files},
            "swissVersion": swe.version, "swissModuleSha256": digest(Path(swe.__file__)),
            "sxtwlModuleSha256": digest(Path(_sxtwl.__file__)),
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
    print(f"Recorded {len(result['cases'])} reference sxtwl historical chart/pan cases to {args.output}")


if __name__ == "__main__":
    main()
