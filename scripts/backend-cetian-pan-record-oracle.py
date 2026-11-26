"""Record complete original CeTianSrv.pan responses without modifying source.

Only CherryPy/jsonpickle transport and Streamlit cache are shimmed. Source
calendar, astrology, Swiss and sxtwl calculations are executed unchanged.
"""

import argparse
import contextlib
import gzip
import hashlib
import io
import json
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
PYTHON = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-cetian-pan-original.json.gz"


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
    import sxtwl
    import _sxtwl
    import zhconv
    from websrv.webcetiansrv import CeTianSrv

    probe = sxtwl.fromSolar(2023, 4, 5)
    if (probe.getLunarYear(), probe.getLunarMonth(), probe.getLunarDay(), probe.isLunarLeap()) != (2023, 2, 15, True):
        raise RuntimeError("sxtwl corrected-calendar control failed")

    base = {"date": "2006-07-25", "time": "12:00:00", "zone": "+08:00",
            "latitude": 39.9, "longitude": 116.4, "gender": "male",
            "method": "kentang", "lunarMode": "classic", "liunianYear": 2026}
    cases = []

    def add(name, changes=None, omit=()):
        request = {**base, **(changes or {})}
        for key in omit:
            request.pop(key, None)
        cherry.request.json = request
        stderr = io.StringIO()
        with contextlib.redirect_stderr(stderr):
            response = json.loads(CeTianSrv().pan())
        if response.get("ResultCode") not in (0, -1):
            raise RuntimeError(f"Unexpected response {name}: {response!r}")
        cases.append({"name": name, "request": request, "response": response,
                      "referenceError": stderr.getvalue().strip().splitlines()[-1:]})
        print(f"{name}: ResultCode={response['ResultCode']}", flush=True)

    add("requested-classic")
    add("corrected-leap-month", {"date": "2023-04-05", "lunarMode": "sxtwl"})
    add("legacy-leap-month", {"date": "2023-04-05", "lunarMode": "classic"})
    add("kentang-forward-female", {"starOrder": "forward", "gender": "female", "location": "北京"})
    add("kentang-display-flags", {"showBrightness": 0, "showSihua": 0, "showFlying": 0,
                                   "showWuXingJu": 0, "showSolarTerm": 0})
    add("book-default", {"method": "book", "date": "2023-04-05", "lunarMode": "sxtwl"})
    add("book-schools", {"method": "book", "gender": "female", "shenGongMode": "literal",
                         "daxianMode": "legacy", "brightnessSchool": "quanji", "tianluoMode": "zhongtian",
                         "liunianQishaMode": "suishu", "palaceNameMode": "monk", "starOrder": "forward"})
    add("book-hidden", {"method": "book", "showLiunian": 0, "showShensha": 0, "showZaYao": 0,
                         "showDuanjue": 0, "showXiu": 0, "showBianyao": 0, "showBrightness": 0})
    add("coordinate-aliases", {"lat": "39n54", "lon": "116e24", "place": "北京", "gender": "女"},
        omit=("latitude", "longitude"))
    add("zero-coordinate-defaults", {"latitude": 0, "longitude": 0, "zone": 0})
    add("missing-coordinate-defaults", omit=("latitude", "longitude", "zone", "gender"))
    add("field-date-default-time", {"year": 2006, "month": 7, "day": 25,
                                    "hour": 5, "minute": 6, "second": 7},
        omit=("date", "time"))
    add("historical-julian", {"date": "1500-02-29", "lunarMode": "sxtwl"})
    add("historical-bce", {"date": "-0300-03-10", "lunarMode": "sxtwl", "gender": "female"})
    add("time-zone-crossing", {"date": "1582-10-04", "time": "23:59:00", "zone": "-12:00"})
    add("missing-date", omit=("date",))
    add("invalid-date", {"date": "2023-02-30"})
    add("reform-gap", {"date": "1582-10-10"})
    add("year-zero", {"date": "0000-01-01"})
    add("source-invalid-sxtwl-month", {"date": "0023-12-02", "lunarMode": "sxtwl"})

    source_files = ["astropy/websrv/webcetiansrv.py", "astropy/websrv/horosa_engine_common.py",
                    "astropy/astrostudy/cetian_ziwei.py", "astropy/astrostudy/cetian_yiyu.py",
                    "astropy/astrostudy/cetian_yiyu_data.py", "astropy/astrostudy/cetian_yiyu_texts.py",
                    "astropy/astrostudy/civil_calendar.py"]
    return {"source": "Original Python CeTianSrv.pan; only transport and streamlit cache shimmed",
            "referencePathName": reference.name,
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
    target = args.output.resolve()
    if not target.is_relative_to(ROOT.resolve()) or target.is_relative_to((ROOT / ".data").resolve()):
        raise SystemExit("Oracle must be inside the workspace and outside user data")
    if target.is_relative_to(args.reference.resolve()):
        raise SystemExit("Oracle must be outside the reference tree")
    if target.exists():
        raise SystemExit(f"Refusing to overwrite {target}")
    result = record(args.reference.resolve(), args.python_path.resolve())
    data = (json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    with target.open("xb") as out:
        out.write(gzip.compress(data, compresslevel=9, mtime=0))
    print(f"Recorded {len(result['cases'])} complete source responses to {target}")


if __name__ == "__main__":
    main()
