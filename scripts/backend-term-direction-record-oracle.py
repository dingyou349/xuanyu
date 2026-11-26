"""Record the original PredictSrv.td, PerChart and TermDirection end to end.

Only CherryPy transport and jsonpickle encoding of primitive JSON trees are
shimmed. The source handlers, classical-request context, Swiss calculations,
and event/date algorithms execute unchanged. No local service is started.
"""
import argparse
import contextlib
import copy
import hashlib
import io
import json
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
DEFAULT_SWISS = ROOT / ".artifacts/qizheng-original-python"
DEFAULT_OUTPUT = ROOT / "rust/horosa-western/test-data/backend-term-direction-original.json"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def record(reference, swiss_path):
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(swiss_path), str(reference / "astropy"),
                    str(reference / "flatlib-ctrad2"), str(reference / "vendor")]

    cherry = types.ModuleType("cherrypy")
    cherry.request = types.SimpleNamespace(method="POST", json=None)
    cherry.response = types.SimpleNamespace(headers={})
    cherry.expose = lambda fn: fn
    cherry.config = lambda **_: (lambda fn: fn)
    cherry.tools = types.SimpleNamespace(json_in=lambda: (lambda fn: fn))
    pickle = types.ModuleType("jsonpickle")
    pickle.encode = lambda value, unpicklable=False: json.dumps(value, allow_nan=False)
    sys.modules["cherrypy"] = cherry
    sys.modules["jsonpickle"] = pickle

    with contextlib.redirect_stdout(io.StringIO()):
        import swisseph
        from websrv.webpredictsrv import PredictSrv

    base = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 1, "pdaspects": [0, 90]}
    custom_day = [["jupiter", 6], ["venus", 6], ["mercury", 6], ["mars", 6], ["saturn", 6]]
    custom_night = [["saturn", 8], ["jupiter", 7], ["mercury", 6], ["venus", 5], ["mars", 4]]
    repeated_ruler = [["jupiter", 6], ["venus", 6], ["jupiter", 6], ["mars", 6], ["saturn", 6]]
    cases = [
        ("default-clockwise", base),
        ("explicit-clockwise", {**base, "clockwise": True}),
        ("anticlockwise", {**base, "clockwise": False}),
        ("null-clockwise", {**base, "clockwise": None}),
        ("truthy-string-clockwise", {**base, "clockwise": "false"}),
        ("empty-array-clockwise", {**base, "clockwise": []}),
        ("full-unrelated-primary-options", {**base, "clockwise": False, "termsVariant": 1,
            "pdtype": 0, "pdFramework": "bounds", "pdProjection": "unrecognized",
            "pdYears": 0, "pdDirect": 0, "pdConverse": 0, "pdAntiscia": 0,
            "pdTerms": 0, "pdTimeKey": "Naibod"}),
        ("lilly-bounds", {**base, "clockwise": True, "termsVariant": 2}),
        ("chaldean-bounds-night", {**base, "time": "00:30:00", "clockwise": False, "termsVariant": 3}),
        ("custom-bounds-night", {**base, "time": "00:30:00", "clockwise": False, "termsVariant": 4,
                                 "customTermsDay": [custom_day] * 12, "customTermsNight": [custom_night] * 12}),
        ("custom-repeated-ruler", {**base, "termsVariant": 4, "customTermsDay": [repeated_ruler] * 12}),
        ("invalid-custom-day-default", {**base, "termsVariant": 4, "customTermsDay": []}),
        ("invalid-custom-night-uses-day", {**base, "time": "00:30:00", "termsVariant": 4,
                                         "customTermsDay": [custom_day] * 12, "customTermsNight": []}),
        ("string-bound-variant", {**base, "termsVariant": "1"}),
        ("invalid-bound-variant-default", {**base, "termsVariant": 99}),
        ("southern-reading", {**base, "date": "2024/04/05", "time": "05:06:00", "zone": "+10:00",
                               "lat": "33s52", "lon": "151e13", "southchart": True, "clockwise": False}),
        ("sidereal", {**base, "zodiacal": 1, "siderealAyanamsa": "lahiri", "clockwise": True}),
        ("empty-aspects-default", {**base, "pdaspects": []}),
        ("nonmajor-aspect", {**base, "pdaspects": [45], "clockwise": True}),
        ("fractional-aspect", {**base, "pdaspects": [22.5]}),
        ("negative-aspect", {**base, "pdaspects": [-45]}),
        ("float-major-label", {**base, "pdaspects": [180.0]}),
        ("boolean-aspect", {**base, "pdaspects": [True]}),
        ("duplicate-aspect", {**base, "pdaspects": [0, 0], "clockwise": False}),
        ("missing-date", {key: value for key, value in base.items() if key != "date"}),
        ("invalid-latitude", {**base, "lat": "91"}),
        ("invalid-gps-latitude", {**base, "gpsLat": 91}),
        ("nonnumeric-aspect", {**base, "pdaspects": ["bad"]}),
    ]
    server = PredictSrv()
    recorded = []
    for name, request in cases:
        cherry.request.json = copy.deepcopy(request)
        # Source catches bad input and prints a traceback before returning err.
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            response = json.loads(server.td())
        if name not in {"missing-date", "invalid-latitude", "invalid-gps-latitude", "nonnumeric-aspect"}:
            if not isinstance(response.get("td"), list) or not response["td"]:
                raise RuntimeError(f"reference case {name} failed: {response}")
        elif "err" not in response:
            raise RuntimeError(f"reference invalid case {name} unexpectedly succeeded")
        print(f"{name}: {len(response['td'])} rows" if 'td' in response else f"{name}: {response['err']}")
        recorded.append({"name": name, "request": request, "expected": response})

    source_paths = ["astropy/websrv/webpredictsrv.py", "astropy/websrv/_guards.py",
                    "astropy/astrostudy/perchart.py", "astropy/astrostudy/perpredict.py",
                    "astropy/astrostudy/termdirection.py", "astropy/astrostudy/signasctime.py",
                    "flatlib-ctrad2/flatlib/dignities/tables.py"]
    return {"source": "Original PredictSrv.td with original PerChart and TermDirection; CherryPy/jsonpickle transport shim only",
            "referenceCommit": "55c75c5b088252fbd718afeffa6d5bcb59254a0c",
            "sourceSha256": {path: sha(reference / path) for path in source_paths},
            "swissVersion": swisseph.version,
            "swissModuleSha256": sha(Path(swisseph.__file__)),
            "cases": recorded}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=DEFAULT_REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=DEFAULT_SWISS)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    data = record(args.reference, args.swiss_path)
    args.output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Recorded {len(data['cases'])} cases to {args.output}")


if __name__ == "__main__":
    main()
