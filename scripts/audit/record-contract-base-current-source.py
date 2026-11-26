"""Record current Python source responses for historical contract inputs.

Diagnostic ONLY: output is the Python component response, not a Java or BFF
response. The Java request mapper below is a small reconstruction of the
documented controllers for these exact historical input shapes; both the BFF
request and the reconstructed Python request are recorded for review.

Default: one b01 sample for each BFF kind and the first historical direct
predictive sample per fixture. --all retains every original input. No Rust
output, database, server, credentials or reference-tree writes are involved.
Run only under the main agent's serial source-computation schedule.
"""
from __future__ import annotations

import argparse
import contextlib
import copy
import datetime as clock_module
from datetime import datetime as RealDatetime, timezone
import gzip
import hashlib
import io
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import types

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
EPHE = ROOT / "web/src-tauri/resources/ephe"
BFF_KINDS = ("analysis", "astrology", "composite", "india", "lunarreturn",
             "planetaryarc", "profection", "solararc", "solarreturn", "synastry")
DIRECT = {"givenyear312": "givenyear-v312-matrix.json",
          "givenyear313": "givenyear-v313-matrix.json.gz",
          "persian312": "persianchart-v312-matrix.json"}
SOURCE_FILES = (
    "astropy/websrv/webchartsrv.py", "astropy/websrv/webmodernsrv.py",
    "astropy/websrv/webindiasrv.py", "astropy/websrv/webpredictsrv.py",
    "astropy/websrv/webastroextrasrv.py", "astropy/astrostudy/helper.py",
    "astropy/astrostudy/perchart.py", "astropy/astrostudy/perchart_parts/lots.py",
    "astropy/astrostudy/astroextra_parts/analysis.py", "astropy/astrostudy/india/jyotish_engine.py",
    "astropy/astrostudy/india/india_chart_kernel.py", "flatlib-ctrad2/flatlib/ephem/swe.py",
    "flatlib-ctrad2/flatlib/tools/arabicparts.py", "flatlib-ctrad2/flatlib/chart.py",
    "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ChartController.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/ModernChartController.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/IndiaChartController.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/PredictiveController.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java",
    "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/PdWire.java",
    "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/RuntimeWire.java",
)
PREDICTIVE_KEYS = {
    "dirLat", "dirLon", "dirZone", "zodiacal", "siderealAyanamsa", "arcSource",
    "rateKey", "direction", "persianYear", "termsVariant", "triplicity", "lotReversal",
    "userAyanT0", "userAyanDeg",
}


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def json_file(path: Path):
    opener = gzip.open if path.name.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)


def direction(value, lat):
    # Match ModuleArguments.java Math.round(abs(value) * 60), not bankers' round.
    minutes = math.floor(abs(float(value)) * 60.0 + 0.5)
    mark = ("s" if value < 0 else "n") if lat else ("w" if value < 0 else "e")
    return f"{minutes // 60}{mark}{minutes % 60:02d}"


def common(params, prefix=""):
    def key(name):
        return name if not prefix else prefix + name[0].upper() + name[1:]
    return {"date": params[key("date")], "time": params[key("time")],
            "zone": params[key("zone")], "lat": direction(params[key("latitude")], True),
            "lon": direction(params[key("longitude")], False),
            "gender": params[key("gender")] == "male", "hsys": params.get("hsys", 0),
            "zodiacal": params.get("zodiacal", 0), "ad": 1}


def bff_to_java(request):
    kind, params = request["kind"], request["params"]
    options = params.get("options", {})
    args = common(params)
    if kind in ("synastry", "composite"):
        required = {"secondDate", "secondTime", "secondZone", "secondLatitude", "secondLongitude", "secondGender"}
        if set(options) != required:
            raise ValueError(f"Unexpected {kind} options: {sorted(options)}")
        outer = common(options, "second")
        outer.update(hsys=params.get("hsys", 0), zodiacal=params.get("zodiacal", 0))
        return {"inner": args, "outer": outer, "relative": 2 if kind == "synastry" else 1,
                "hsys": params.get("hsys", 0), "zodiacal": params.get("zodiacal", 0)}
    if kind in ("lunarreturn", "planetaryarc", "profection", "solararc", "solarreturn"):
        allowed = {"targetDate", "targetTime", "targetZone", "targetLatitude", "targetLongitude", "arcSource"}
        if set(options) - allowed or not {"targetDate", "targetTime"} <= set(options):
            raise ValueError(f"Unexpected {kind} options: {sorted(options)}")
        args.update(datetime=options["targetDate"] + " " + options["targetTime"],
                    dirZone=options.get("targetZone", params["zone"]),
                    dirLat=direction(options.get("targetLatitude", params["latitude"]), True),
                    dirLon=direction(options.get("targetLongitude", params["longitude"]), False))
        if kind == "planetaryarc":
            args["arcSource"] = options.get("arcSource", "Moon")
        return args
    if options:
        raise ValueError(f"Unexpected {kind} options: {sorted(options)}")
    return args


def controller_to_python(kind, data):
    """Reconstruct controller's Python body for this corpus, not the Java output."""
    if kind in ("synastry", "composite"):
        return copy.deepcopy(data)
    if kind == "analysis":
        return {key: data[key] for key in ("date", "time", "zone", "lat", "lon", "hsys", "ad", "zodiacal")}
    base = {key: data[key] for key in ("date", "time", "zone", "lat", "lon")}
    if "ad" in data:
        base["ad"] = data["ad"]
    if kind == "astrology":
        return {**base, "_wireRev": "pd_method_sync_v28", "_runtimeVer": "3.14.0-runtime1",
                "hsys": data.get("hsys", 0), "tradition": False, "doubingSu28": 0,
                "strongRecption": False, "virtualPointReceiveAsp": False, "simpleAsp": False,
                "predictive": True, "includePrimaryDirection": False, "southchart": False,
                "zodiacal": data.get("zodiacal", 0)}
    if kind == "india":
        hsys = data.get("indiaHsys", data.get("hsys", 0))
        return {**base, "_wireRev": "pd_method_sync_v28", "_indiaOptionsRev": "india_kernel_yoga_v1",
                "hsys": hsys, "indiaHsys": hsys, "indiaAyanamsa": "lahiri", "ayanamsa": "lahiri",
                "siderealMode": "lahiri", "nodeType": "mean", "tradition": False,
                "strongRecption": False, "virtualPointReceiveAsp": False, "simpleAsp": False,
                "predictive": False, "includePrimaryDirection": False, "southchart": False,
                "zodiacal": 1, "chartnum": 0}
    allowed = {"date", "time", "zone", "lat", "lon", "latitude", "longitude", "ad", "gender",
               "hsys", "tradition", "predictive", "southchart", "asporb", "nodeRetrograde", "datetime"} | PREDICTIVE_KEYS
    unknown = set(data) - allowed
    if unknown:
        raise ValueError(f"Unmapped predictive controller keys: {sorted(unknown)}")
    base.update({"_wireRev": "pd_method_sync_v28", "_runtimeVer": "3.14.0-runtime1",
                 "hsys": data.get("hsys", 0), "tradition": data.get("tradition", False),
                 "predictive": data.get("predictive", False), "southchart": data.get("southchart", False),
                 "asporb": float(data.get("asporb", 1)), "nodeRetrograde": data.get("nodeRetrograde", False),
                 "datetime": data.get("datetime")})
    base.update({key: data[key] for key in PREDICTIVE_KEYS if key in data})
    return base


def git_info(reference):
    def query(*args):
        return subprocess.run(["git", "-C", str(reference), *args], capture_output=True,
                              text=True, encoding="utf-8", check=True).stdout.strip()
    try:
        return {"head": query("rev-parse", "HEAD"), "toplevel": query("rev-parse", "--show-toplevel"),
                "trackedChangesUnderReference": query("status", "--porcelain", "--untracked-files=no", "--", ".")}
    except (OSError, subprocess.CalledProcessError) as exc:
        return {"error": str(exc)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference-root", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--ephe-path", type=Path, default=EPHE)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--groups", default=",".join((*BFF_KINDS, *DIRECT)),
                        help="Comma-separated BFF kinds or givenyear312,givenyear313,persian312")
    parser.add_argument("--all", action="store_true", help="Record all historical inputs in selected groups")
    parser.add_argument("--case", action="append", default=[], help="Record matching BFF id or direct index (repeatable)")
    args = parser.parse_args()
    root, reference, site, ephe, output = ROOT.resolve(), args.reference_root.resolve(strict=True), args.site.resolve(strict=True), args.ephe_path.resolve(strict=True), args.output.resolve()
    if not output.is_relative_to(root) or output.is_relative_to(root / ".data") or output.is_relative_to(reference) or output.exists() or not output.parent.is_dir():
        raise SystemExit("Output must be a new file in this workspace, outside .data and the reference")
    groups = args.groups.split(",")
    if len(set(groups)) != len(groups) or any(group not in (*BFF_KINDS, *DIRECT) for group in groups):
        raise SystemExit("Unknown or duplicate group")
    if args.all and args.case:
        raise SystemExit("Use --all or --case, not both")
    # Fail closed if the two controller constants copied into the adapter drift.
    pdwire = (reference / SOURCE_FILES[-2]).read_text(encoding="utf-8")
    runtimewire = (reference / SOURCE_FILES[-1]).read_text(encoding="utf-8")
    if 'REV = "pd_method_sync_v28"' not in pdwire or 'RUNTIME_VERSION = "3.14.0-runtime1"' not in runtimewire:
        raise SystemExit("Reference Java wire constants changed; re-review the input mapper")

    # Force an explicit source configuration inside this short-lived process.
    os.environ["HOROSA_SWISSEPH_PATH"] = str(ephe)
    os.environ["HOROSA_SWISSEPH_MODE"] = "SWIEPH"
    os.environ["HOROSA_EPHE_PATH_FASTPATH"] = "0"
    # webchartsrv imports a startup ledger; suppress any inherited log target.
    os.environ["HOROSA_STARTUP_LEDGER"] = "0"
    os.environ["HOROSA_PY_CHART_TIMING"] = "0"
    os.environ.pop("HOROSA_SWISSEPH_JPL_FILE", None)
    sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2"), str(reference / "vendor"), str(site)]
    cherry = types.ModuleType("cherrypy")
    cherry.request = types.SimpleNamespace(method="POST", json=None)
    cherry.response = types.SimpleNamespace(headers={})
    cherry.expose = lambda fn: fn
    cherry.config = lambda **_: (lambda fn: fn)
    cherry.tools = types.SimpleNamespace(json_in=lambda: (lambda fn: fn))
    sys.modules["cherrypy"] = cherry
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        import jsonpickle
        import swisseph
        import flatlib
        from flatlib.ephem import swe
        from astrostudy.india import jyotish_engine
        from astrostudy.india.jyotish_parts import dashas as source_dashas
        from websrv.webchartsrv import WebChartSrv
        from websrv.webmodernsrv import ModernAstroSrv
        from websrv.webindiasrv import IndiaAstroSrv
        from websrv.webpredictsrv import PredictSrv
        from websrv.webastroextrasrv import AstroExtraSrv
    if not Path(flatlib.__file__).resolve().is_relative_to(reference):
        raise SystemExit("flatlib was not imported from the requested reference")
    if not Path(swisseph.__file__).resolve().is_relative_to(site):
        raise SystemExit("swisseph was not imported from the requested site directory")
    if swisseph.version != "2.10.03":
        raise SystemExit(f"Unexpected Swiss version {swisseph.version}")
    handlers = {"analysis": AstroExtraSrv().analysis, "astrology": WebChartSrv().index,
                "composite": ModernAstroSrv().relative, "synastry": ModernAstroSrv().relative,
                "india": IndiaAstroSrv().chart, "givenyear312": PredictSrv().givenyear,
                "givenyear313": PredictSrv().givenyear, "persian312": PredictSrv().persianchart}
    handlers.update({kind: getattr(PredictSrv(), kind) for kind in ("lunarreturn", "planetaryarc", "profection", "solararc", "solarreturn")})
    old_hashes, observations = {}, []
    class FrozenDatetime(RealDatetime):
        @classmethod
        def now(cls, tz=None):
            if tz is not None:
                raise RuntimeError("Unexpected timezone-aware India clock")
            return RealDatetime(2026, 10, 23, 0, 0, 0)

    for group in groups:
        old_path = (root / "rust/server-rs/tests/goldens" / f"{group}.json.gz") if group in BFF_KINDS else (root / "rust/horosa-contract/test-data" / DIRECT[group])
        old = json_file(old_path)
        old_hashes[str(old_path.relative_to(root)).replace("\\", "/")] = digest(old_path)
        cases = old["cases"] if isinstance(old, dict) and "cases" in old else old
        if group == "persian312":
            baseline = root / "rust/horosa-contract/test-data/persianchart-v312-baseline.json"
            if json_file(baseline) != cases[0]["expected"]:
                raise ValueError("Persian matrix first expectation differs from the separate baseline")
            old_hashes[str(baseline.relative_to(root)).replace("\\", "/")] = digest(baseline)
        selected = [(str(case.get("id", index)), case) for index, case in enumerate(cases)]
        if args.case:
            selected = [(name, case) for name, case in selected if name in args.case]
        elif not args.all:
            selected = selected[:1]
        if not selected:
            raise SystemExit(f"No selected case in {group}")
        for name, case in selected:
            if group in BFF_KINDS:
                if case["status"] != 200:
                    raise ValueError(f"{group}/{name} expected status {case['status']}; no source call")
                old_request = case["request"]
                java_request = bff_to_java(old_request)
            else:
                old_request = case["params"]
                java_request = copy.deepcopy(old_request)
            source_request = controller_to_python(group, java_request)
            cherry.request.json = copy.deepcopy(source_request)
            swe.setPath(str(ephe))
            old_datetime = clock_module.datetime
            old_jyotish_datetime = jyotish_engine.datetime
            old_dasha_now_at_zone = source_dashas.now_at_zone
            if group == "india":
                clock_module.datetime = FrozenDatetime
                jyotish_engine.datetime = FrozenDatetime
                # dashas imported this function directly before datetime was
                # patched. Freeze its wall clock independently for replay.
                source_dashas.now_at_zone = lambda _offset: RealDatetime(2026, 10, 23, 0, 0, 0)
            captured = io.StringIO()
            try:
                with contextlib.redirect_stdout(captured), contextlib.redirect_stderr(captured):
                    response = json.loads(handlers[group]())
                ok = not (isinstance(response, dict) and "err" in response)
                observation = {"group": group, "id": name, "oldRequest": old_request,
                               "javaRequestReconstructed": java_request,
                               "pythonRequestReconstructed": source_request,
                               "clockOverride": "2026-10-23T00:00:00 service datetime and dashas.now_at_zone" if group == "india" else None,
                               "ok": ok, "pythonResponse": response}
                if not ok:
                    observation["diagnostic"] = captured.getvalue()[-6000:]
            except Exception as exc:
                observation = {"group": group, "id": name, "oldRequest": old_request,
                               "javaRequestReconstructed": java_request, "pythonRequestReconstructed": source_request,
                               "ok": False, "errorType": type(exc).__name__, "error": str(exc)}
            finally:
                clock_module.datetime = old_datetime
                jyotish_engine.datetime = old_jyotish_datetime
                source_dashas.now_at_zone = old_dasha_now_at_zone
            observations.append(observation)
            print(f"{group}/{name}: {'ok' if observation['ok'] else 'error'}", flush=True)

    imported = {}
    for module in list(sys.modules.values()):
        path = getattr(module, "__file__", None)
        if path:
            path = Path(path).resolve()
            if path.is_file() and path.is_relative_to(reference) and path.suffix in (".py", ".pyd"):
                imported[str(path.relative_to(reference)).replace("\\", "/")] = digest(path)
    ephe_hashes = {p.name: digest(p) for p in sorted(ephe.iterdir()) if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat")}
    result = {"createdUtc": RealDatetime.now(timezone.utc).isoformat(),
              "source": "Current reference Python handlers; CherryPy transport shim; reconstructed Java input only",
              "scope": "Python response, not Java controller or legacy Spring BFF response",
              "referenceRoot": str(reference), "git": git_info(reference),
              "recorderSha256": digest(Path(__file__).resolve()),
              "sourceHashes": {path: digest(reference / path) for path in SOURCE_FILES},
              "importedReferenceModuleHashes": imported, "oldFixtureHashes": old_hashes,
              "bffMapperSha256": digest(root / "backend/src/main/java/com/horosa/mobile/ModuleArguments.java"),
              "python": sys.version, "pythonExecutable": str(Path(sys.executable).resolve()),
              "swissephVersion": swisseph.version, "swissephModuleSha256": digest(Path(swisseph.__file__)),
              "jsonpickleVersion": jsonpickle.__version__, "jsonpickleModuleSha256": digest(Path(jsonpickle.__file__)),
              "ephemerisPath": str(ephe), "ephemerisFilesSha256": ephe_hashes,
              "ephemerisRuntime": swe.getRuntimeConfig(), "cases": observations}
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as stream:
                json.dump(result, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                stream.write("\n")
    failures = sum(not item["ok"] for item in observations)
    print(f"Recorded {len(observations)} source observations ({failures} errors) to {output}")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
