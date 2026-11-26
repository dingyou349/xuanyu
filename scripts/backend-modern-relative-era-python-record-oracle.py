"""Compare current Python Modern.relative source with the running Python engine.

Synthetic inputs reproduce Java ModernChartController's post-conversion
payloads. Output is new-only; the original Python/Java recordings are retained.
The main agent runs this with the reference calculations serialized.
"""
import argparse
import contextlib
import copy
import gzip
import hashlib
import importlib.util
import io
import json
import traceback
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "scripts/backend-modern-relative-record-oracle.py"
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-modern-relative-era-python-original.json.gz"


def cases():
    a = {"date": "1990/01/01", "time": "12:15:31", "zone": "+08:00",
         "lat": "39n54", "lon": "116e24", "name": "Person A", "ad": 1}
    b = {"date": "2000/08/12", "time": "06:30:47", "zone": "-05:30",
         "lat": "40n42", "lon": "74w00", "name": "Person B", "ad": 1}
    ai = {**a, "date": "-0044/03/15", "ad": 0}
    bo = {**b, "date": "-0044/03/15", "ad": 0}
    a2 = {**a, "date": "-0020/03/15", "ad": 0}
    wrap = lambda x, y, mode: {"inner": x, "outer": y, "relative": mode,
                               "hsys": 0, "zodiacal": 0, "_v": "r3"}
    return [
        ("signed-inner-time-space", wrap(ai, b, 3), None),
        ("signed-inner-ad-one-time-space", wrap({**ai, "ad": 1}, b, 3), None),
        ("outer-era-synastry", wrap(a, bo, 2), None),
        ("inner-era-synastry", wrap(ai, b, 2), None),
        ("both-era-synastry", wrap(a2, bo, 2), None),
        ("outer-era-comparison", wrap(a, bo, 0), None),
    ]


def main():
    spec = importlib.util.spec_from_file_location("modern_relative_recorder", BASE)
    recorder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(recorder)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, default=recorder.REFERENCE)
    parser.add_argument("--site", type=Path, default=recorder.SITE)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--live-url", help="Optional already-running loopback Python engine root")
    args = parser.parse_args()
    reference, output = args.reference.resolve(), args.output.resolve()
    if not output.is_relative_to(ROOT.resolve()) or output.is_relative_to(reference):
        raise SystemExit("Output must be inside this workspace and outside the reference")
    if output.exists():
        raise SystemExit(f"Output already exists; choose a new output: {output}")
    if args.live_url:
        parsed = urlparse(args.live_url)
        if parsed.scheme != "http" or parsed.hostname not in ("127.0.0.1", "localhost", "::1"):
            raise SystemExit("Live Python URL must be a loopback HTTP address")
    recorder.cases = cases
    result = recorder.record(reference, args.site.resolve())
    paths = ["astropy/astrostudy/perchart_parts/chart_tables.py",
             "astropy/astrostudy/perchart_parts/su28_moira.py",
             "flatlib-ctrad2/flatlib/resources/swefiles/fixstars.cat"]
    result["sourceSha256"].update({path: recorder.digest(reference / path) for path in paths})
    result["recorderSha256"] = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    result["baseRecorderSha256"] = hashlib.sha256(BASE.read_bytes()).hexdigest()

    # Capture the actual exception where unlike object domains cannot be
    # relocated. The HTTP handler intentionally reduces it to "param error".
    from astrostudy.modern.chartsynastry import ChartSynastry
    request = copy.deepcopy(next(req for name, req, _ in cases() if name == "outer-era-synastry"))
    for side in (request["inner"], request["outer"]):
        side.update({"tradition": False, "predictive": False, "hsys": 0,
                     "zodiacal": 0, "siderealAyanamsa": ""})
    try:
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            ChartSynastry(request["inner"], request["outer"]).compute()
    except Exception as error:
        result["outerEraException"] = {"type": type(error).__name__, "message": str(error),
                                       "traceback": traceback.format_exc()}
    else:
        result["outerEraException"] = None

    if args.live_url:
        result["liveSource"] = "Running loopback Python /modern/relative (complete unwrapped response)"
        result["liveCases"] = []
        for name, request, _ in cases():
            body = json.dumps(request, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            http = Request(args.live_url.rstrip("/") + "/modern/relative", data=body,
                           headers={"Content-Type": "application/json; charset=utf-8"})
            with urlopen(http, timeout=120) as response:
                actual = json.loads(response.read().decode("utf-8"))
                status = response.status
            result["liveCases"].append({"name": name, "request": request,
                                        "httpStatus": status, "expected": actual})
            print(f"{name}: live {'source-error' if 'err' in actual else 'source-success'}", flush=True)

    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as stream:
                json.dump(result, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                stream.write("\n")
    print(f"Recorded {len(result['cases'])} Python era cases to {output}")


if __name__ == "__main__":
    main()
