"""Record the real reference CeTian classic lunar chart and pan.

The reference's compute_cetian_ziwei_chart and CeTianSrv.pan run unchanged.
Only their CherryPy/jsonpickle transport and Streamlit cache are replaced;
the source civil-calendar, Swiss and sxtwl functions are not mocked.

The default Windows paths may be overridden via the command line. The
recorded Moshier flags expose the ephemeris actually selected by the source
after its own swe.set_ephe_path("") call.
"""

import argparse
import hashlib
import json
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SWISS = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
OUTPUT = ROOT / "rust/horosa-cnyibu/test-data/backend-cetian-classic-original.json"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def record(reference, swiss_path):
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(swiss_path), str(reference / "astropy")]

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
    import sxtwl
    import _sxtwl
    import zhconv
    from astrostudy.cetian_ziwei import compute_cetian_ziwei_chart
    from websrv.horosa_engine_common import json_safe
    from websrv.webcetiansrv import CeTianSrv

    # The source intentionally falls back to the classic algorithm if sxtwl
    # cannot load; that fallback would invalidate the corrected control cases.
    probe = sxtwl.fromSolar(2023, 4, 5)
    if (probe.getLunarYear(), probe.getLunarMonth(), probe.getLunarDay(), probe.isLunarLeap()) != (2023, 2, 15, True):
        raise RuntimeError("sxtwl is not providing the expected corrected leap-month calendar")

    base = {"date": "2006-10-04", "time": "12:00:00", "zone": "+08:00",
            "latitude": 39.9, "longitude": 116.4, "gender": "male",
            "method": "kentang", "lunarMode": "classic", "starOrder": "reverse"}
    cases = []

    def add(name, **changes):
        request = {**base, **changes}
        date = [int(n) for n in request["date"].split("-")]
        clock = [int(n) for n in request["time"].split(":")]
        zone = request["zone"]
        sign = -1 if zone[0] == "-" else 1
        zone_hour, zone_minute = (int(n) for n in zone[1:].split(":"))
        core = {"year": date[0], "month": date[1], "day": date[2],
                "hour": clock[0], "minute": clock[1],
                "timezone": sign * (zone_hour + zone_minute / 60),
                "latitude": request["latitude"], "longitude": request["longitude"],
                "gender": "女" if request["gender"] == "female" else "男",
                "method": request["method"], "lunar_mode": request["lunarMode"],
                "star_order": request["starOrder"],
                "shen_gong_mode": request.get("shenGongMode", "yizheng"),
                "daxian_mode": request.get("daxianMode", "yiyu"),
                "brightness_school": request.get("brightnessSchool", "yiyu")}
        # Run the real original chart separately so display toggles in pan do
        # not mutate the reference core's palace brightness.
        expected_core = json_safe(compute_cetian_ziwei_chart(**core))
        cherry.request.json = request
        response = json.loads(CeTianSrv().pan())
        if response.get("ResultCode") != 0:
            raise RuntimeError(f"Reference pan failed for {name}: {response}")
        pan = response["Result"]
        expected_pan = {key: pan[key] for key in ("cetian", "sections", "snapshot")}
        cases.append({"name": name, "params": core, "request": request,
                      "expected": expected_core, "expected_pan": expected_pan})

    # Before, during and after real leap months; the source intentionally
    # counts months linearly and does not follow sxtwl's leap-month mapping.
    for date in ("2006-07-25", "2006-08-23", "2006-08-24", "2006-09-06",
                 "2006-09-21", "2006-09-22", "2006-10-04", "2006-12-20",
                 "2020-05-22", "2020-05-23", "2020-06-05", "2020-06-21",
                 "2023-03-21", "2023-03-22", "2023-04-05", "2023-04-20",
                 "2019-02-05", "2019-07-15", "2019-12-31",
                 "2033-12-22", "2034-01-20"):
        add("civil-" + date, date=date)
    for time in ("19:59:00", "20:00:00", "23:00:00", "23:59:00"):
        add("cny-utc-noon-" + time, date="2023-01-22", time=time)
    for time in ("01:22:00", "01:23:00", "01:24:00", "01:25:00"):
        add("new-moon-boundary-" + time, date="2023-03-22", time=time)
    for zone in ("-12:00", "+00:00", "+05:30", "+14:00"):
        add("zone-" + zone, date="2023-03-22", time="00:10:00", zone=zone)
    add("forward-female", date="2023-04-05", starOrder="forward", gender="female")
    add("reverse-female", date="2023-04-05", starOrder="reverse", gender="female")
    add("inactive-book-options", date="2023-04-05", shenGongMode="literal",
        daxianMode="legacy", brightnessSchool="quanji")
    add("display-hidden", date="2023-04-05", showBrightness=0, showSihua=0,
        showFlying=0, showWuXingJu=0, showSolarTerm=0)
    add("direct-time", date="2023-03-22", time="00:10:00", latitude=43.8,
        longitude=87.6, timeAlg=1)
    add("ignored-true-solar-option", date="2023-03-22", time="00:10:00", latitude=43.8,
        longitude=87.6, timeAlg=0)
    add("east-longitude-same-clock", date="2023-03-22", time="00:10:00", latitude=43.8,
        longitude=121.5, timeAlg=0)
    add("book-forces-sxtwl", date="2023-04-05", method="book", starOrder="forward",
        liunianYear=2026)
    add("corrected-control", date="2023-04-05", lunarMode="sxtwl")
    add("range-start-utc-previous-year", date="1900-01-01", time="00:00:00", zone="+14:00")
    add("range-end-utc-next-year", date="2050-12-31", time="23:59:00", zone="-12:00")

    # The source chart itself set the empty ephemeris path on each call.
    flags = {"sun": swe.calc_ut(2454012.5, swe.SUN)[1],
             "moon": swe.calc_ut(2454012.5, swe.MOON)[1]}
    paths = ("astropy/astrostudy/cetian_ziwei.py", "astropy/astrostudy/civil_calendar.py",
             "astropy/websrv/webcetiansrv.py", "astropy/websrv/horosa_engine_common.py")
    return {"source": "Unmodified reference compute_cetian_ziwei_chart and CeTianSrv.pan; transport and cache shims only",
            "referenceCommit": "55c75c5b088252fbd718afeffa6d5bcb59254a0c",
            "sourceSha256": {name: digest(reference / name) for name in paths},
            "swissVersion": swe.version, "swissModuleSha256": digest(Path(swe.__file__)),
            "sxtwlModuleSha256": digest(Path(_sxtwl.__file__)),
            "zhconvFilesSha256": {name: digest(Path(zhconv.__file__).parent / name)
                                  for name in ("zhconv.py", "zhcdict.json")},
            "sourceCalcFlags": flags, "cases": cases}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=SWISS)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(args.reference.resolve()):
        raise SystemExit("Oracle output must be outside the read-only reference tree")
    result = record(args.reference, args.swiss_path)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Recorded {len(result['cases'])} original chart/pan cases; flags={result['sourceCalcFlags']}; output={args.output}")


if __name__ == "__main__":
    main()
