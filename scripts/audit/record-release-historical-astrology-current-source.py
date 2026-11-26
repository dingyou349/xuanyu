"""Record the current Python chart response for 14 historical test inputs.

This is a diagnostic source capture, not a Java /chart or legacy BFF response.
The original 12 direct /chart inputs and two BFF-derived Java inputs are read
from their unchanged, hash-guarded fixtures.  The Java controller's input
mapping is reconstructed only for the finite types and keys in those inputs.
Both inputs and the mapped Python requests are preserved with complete Python
responses; the Java-owned nongli, LifeMaster, GPS and predictive projection
must be evaluated separately.

The shared fixture did not save its generated _su28Rev cache-buster.  The
direct fixture did save it.  It is omitted only for the two shared requests,
and this omission is recorded; no live cache is used by this recorder.

Run only under the main agent's serial source-computation schedule:
  <bundled-python> -B -X utf8 scripts/audit/record-release-historical-astrology-current-source.py --output .scratch/backend-technique-completion/release-historical-astrology-current-source.json.gz
Use --manifest for input/mapping checks without importing or calling the source.
The output is create-new, outside .data and the reference tree.
"""
from __future__ import annotations

import argparse
import contextlib
import copy
from datetime import datetime, timezone
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import traceback
import types

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
EPHE = ROOT / "web/src-tauri/resources/ephe"
HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"
OLD_FIXTURES = {
    "rust/astrostudycn/test-data/release-v312-bce-astrology.json": "402a46a3ec60acf5bdda5c21a5b502e879f7d7b49e86a28c326ddfe6f964a1bd",
    "rust/horosa-contract/test-data/release-v312-historical-shared.json": "52b8d2cb5fa3a3b0605470b40868a8a130e7bb6fd0eaa3ef5cc1236a6c99549e",
}
GENERATORS = (
    "scripts/audit/record-v312-bce-astrology.mjs",
    "scripts/audit/record-v312-historical-shared.mjs",
)
JAVA_SOURCE = (
    "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ChartController.java",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java",
    "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/PdWire.java",
    "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/RuntimeWire.java",
)
# These are the complete key sets actually present in the guarded fixtures.
# A new key/type is rejected for human review rather than silently dropped.
REQUIRED = {"date", "time", "zone", "lat", "lon"}
BOOLEAN_DEFAULTS = {"tradition": False, "strongRecption": False,
                    "virtualPointReceiveAsp": False, "simpleAsp": False,
                    "predictive": True, "includePrimaryDirection": False,
                    "southchart": False}
PASSTHROUGH = {"termsVariant", "orbs", "orbScale", "pdaspects", "pdtype",
               "pdMethod", "pdTimeKey", "siderealAyanamsa", "starOrb",
               "starOrbMode", "customTermsDay", "customTermsNight",
               "userAyanT0", "userAyanDeg", "after23NewDay", "lateZiHourUseNextDay"}
# These fields never reach Python: getParams omits them, or /chart removes GPS
# before calling AstroHelper. Java may use GPS or default showPdBounds later.
NOT_FORWARDED = {"cid", "name", "pos", "group", "gender", "showPdBounds", "gpsLat", "gpsLon"}
KNOWN = REQUIRED | set(BOOLEAN_DEFAULTS) | PASSTHROUGH | NOT_FORWARDED | {
    "ad", "hsys", "zodiacal", "doubingSu28", "guolaoLifeMode", "_su28Rev"
}


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def java_boolean(value, default: bool) -> bool:
    # All observed values are JSON bool or integer 0/1. Do not generalize the
    # mapper to Java's other coercions without fresh source review.
    if value is None:
        return default
    if type(value) is bool:
        return value
    if type(value) is int and value in (0, 1):
        return value == 1
    raise ValueError(f"Unexpected boolean in historical input: {value!r}")


def java_chart_to_python(raw: dict) -> dict:
    """Reconstruct ChartController.getParams -> chart -> AstroHelper.getChart.

    The recognized integer values in these fixtures are deliberately bounded.
    Java /chart removes gpsLat/gpsLon and _calRev from the cached call; mode 4
    rewrites zodiacal, but no fixture uses it.  This function never infers a
    Java response from Python data.
    """
    unknown = set(raw) - KNOWN
    if unknown or not REQUIRED <= set(raw):
        raise ValueError(f"Unknown/missing historical chart keys: {sorted(unknown)} / {sorted(REQUIRED - set(raw))}")
    if not all(isinstance(raw[key], str) for key in REQUIRED):
        raise ValueError("Historical chart date/time/zone/coordinates must be strings")
    data = {key: raw[key] for key in REQUIRED}
    if "ad" in raw:
        if type(raw["ad"]) is not int or raw["ad"] not in (-1, 1):
            raise ValueError(f"Unexpected ad: {raw['ad']!r}")
        data["ad"] = raw["ad"]
        if raw["ad"] != 1 and not data["date"].startswith("-"):
            data["date"] = "-" + data["date"]
    elif data["date"].startswith("-"):
        data["ad"] = -1
    hsys, mode = raw.get("hsys", 0), raw.get("doubingSu28", 0)
    if type(hsys) is not int or hsys not in (0, 1) or type(mode) is not int or mode != 0:
        raise ValueError(f"Unexpected historical hsys/mode: {hsys!r}/{mode!r}")
    data.update({"_wireRev": "pd_method_sync_v28", "_runtimeVer": "3.14.0-runtime1",
                 "hsys": hsys, "doubingSu28": mode,
                 "zodiacal": raw.get("zodiacal", 0)})
    if type(data["zodiacal"]) is not int or data["zodiacal"] not in (0, 1):
        raise ValueError("Unexpected historical zodiacal")
    data.update({key: java_boolean(raw.get(key), default) for key, default in BOOLEAN_DEFAULTS.items()})
    for key in PASSTHROUGH | {"_su28Rev"}:
        if key in raw:
            data[key] = copy.deepcopy(raw[key])
    if "guolaoLifeMode" in raw:
        data["guolaoLifeMode"] = raw["guolaoLifeMode"]
        data["_guolaoLifeRev"] = "life_cotrans_v5_gumao_custom"
    return data


def cases() -> list[dict]:
    fixtures = {}
    for name, expected in OLD_FIXTURES.items():
        path = ROOT / name
        if digest(path) != expected:
            raise ValueError(f"Historical fixture changed: {name}")
        fixtures[name] = json.loads(path.read_text(encoding="utf-8"))
    bce_name, shared_name = tuple(OLD_FIXTURES)
    bce, shared = fixtures[bce_name], fixtures[shared_name]
    direct = bce["cases"]
    selected = [item for item in shared["cases"] if item["request"]["kind"] == "astrology"]
    if len(direct) != 12 or len(selected) != 2 or len(shared["cases"]) != 14:
        raise ValueError("Unexpected historical case counts")
    if not isinstance(bce.get("cacheRevision"), str) or not bce["cacheRevision"]:
        raise ValueError("Original direct cache revision missing")
    result = []
    for index, case in enumerate(direct):
        sent = copy.deepcopy(case["params"])
        sent["_su28Rev"] = bce["cacheRevision"]
        result.append({"fixture": bce_name, "fixtureIndex": index, "id": case["id"],
                       "originalParams": case["params"], "recordedJavaInput": sent,
                       "cacheRevisionCaptured": True,
                       "pythonRequestReconstructed": java_chart_to_python(sent)})
    for index, case in enumerate(shared["cases"]):
        if case["request"]["kind"] != "astrology":
            continue
        sent = copy.deepcopy(case["sourceRequest"])
        if "_su28Rev" in sent:
            raise ValueError("Re-review shared cache revision assumption")
        result.append({"fixture": shared_name, "fixtureIndex": index, "id": case["id"],
                       "originalBffRequest": case["request"], "recordedJavaInput": sent,
                       "cacheRevisionCaptured": False,
                       "pythonRequestReconstructed": java_chart_to_python(sent)})
    if len({(c["fixture"], c["id"]) for c in result}) != 14:
        raise ValueError("Historical IDs are duplicated")
    return result


def git(reference: Path, *args: str) -> str:
    return subprocess.run(["git", "-C", str(reference), *args], check=True,
                          capture_output=True, text=True, encoding="utf-8").stdout.strip()


def source_hashes(reference: Path) -> dict[str, str]:
    paths = [p for tree in ("astropy", "flatlib-ctrad2")
             for p in (reference / tree).rglob("*.py") if p.is_file()]
    paths.extend(reference / name for name in JAVA_SOURCE)
    return {p.relative_to(reference).as_posix(): digest(p) for p in sorted(paths)}


def asset_hashes(ephe: Path) -> dict[str, str]:
    paths = [p for p in ephe.iterdir() if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat", ".eph")]
    if not paths:
        raise ValueError("Swiss Ephemeris assets missing")
    return {p.name: digest(p) for p in sorted(paths)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--ephe", type=Path, default=EPHE)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--manifest", action="store_true")
    args = parser.parse_args()
    observations = cases()
    if args.manifest:
        if args.output is not None:
            raise SystemExit("--manifest does not write a recording")
        print(json.dumps({"count": len(observations), "cases": observations}, ensure_ascii=False, indent=2))
        return
    if args.output is None:
        raise SystemExit("--output is required unless --manifest is used")
    root, reference = ROOT.resolve(), args.reference.resolve(strict=True)
    site, ephe, output = args.site.resolve(strict=True), args.ephe.resolve(strict=True), args.output.resolve()
    if not output.is_relative_to(root) or output.is_relative_to(root / ".data") or output.is_relative_to(reference) or output.exists() or not output.parent.is_dir():
        raise SystemExit("Output must be a new workspace file outside .data and reference")
    if git(reference, "rev-parse", "HEAD") != HEAD:
        raise SystemExit("Reference HEAD changed; review mapper and source before recording")
    pdwire = (reference / JAVA_SOURCE[2]).read_text(encoding="utf-8")
    runtimewire = (reference / JAVA_SOURCE[3]).read_text(encoding="utf-8")
    if 'REV = "pd_method_sync_v28"' not in pdwire or 'RUNTIME_VERSION = "3.14.0-runtime1"' not in runtimewire:
        raise SystemExit("Reference wire constants changed")
    source_before, assets_before = source_hashes(reference), asset_hashes(ephe)
    fixtures_before = {name: digest(root / name) for name in OLD_FIXTURES}
    recorder_before = digest(Path(__file__).resolve())
    status_before = git(reference, "status", "--porcelain", "--untracked-files=no", "--", ".")
    os.environ["HOROSA_SWISSEPH_PATH"] = str(ephe)
    os.environ["HOROSA_SWISSEPH_MODE"] = "SWIEPH"
    os.environ["HOROSA_EPHE_PATH_FASTPATH"] = "0"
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
        from websrv.webchartsrv import WebChartSrv
    if not Path(flatlib.__file__).resolve().is_relative_to(reference):
        raise SystemExit("flatlib did not import from reference")
    if not Path(swisseph.__file__).resolve().is_relative_to(site) or swisseph.version != "2.10.03":
        raise SystemExit("Unexpected Swiss Ephemeris module or version")
    runtime_hashes_before = {"swisseph": digest(Path(swisseph.__file__)), "jsonpickle": digest(Path(jsonpickle.__file__))}
    handler = WebChartSrv().index
    for case in observations:
        cherry.request.json = copy.deepcopy(case["pythonRequestReconstructed"])
        swe.setPath(str(ephe))
        diagnostic = io.StringIO()
        try:
            with contextlib.redirect_stdout(diagnostic), contextlib.redirect_stderr(diagnostic):
                raw_response = handler()
            case["pythonResponse"] = json.loads(raw_response)
            case["ok"] = not (isinstance(case["pythonResponse"], dict) and "err" in case["pythonResponse"])
        except Exception as exc:
            case.update(ok=False, errorType=type(exc).__name__, error=str(exc), traceback=traceback.format_exc())
            if "raw_response" in locals():
                case["unparsedPythonResponse"] = raw_response
        if diagnostic.getvalue():
            case["diagnostic"] = diagnostic.getvalue()
        print(f"{case['id']}: {'ok' if case['ok'] else 'error'}", flush=True)
        if "raw_response" in locals():
            del raw_response
    status_after = git(reference, "status", "--porcelain", "--untracked-files=no", "--", ".")
    runtime_hashes_after = {"swisseph": digest(Path(swisseph.__file__)), "jsonpickle": digest(Path(jsonpickle.__file__))}
    if (source_before != source_hashes(reference) or assets_before != asset_hashes(ephe)
            or fixtures_before != {name: digest(root / name) for name in OLD_FIXTURES}
            or recorder_before != digest(Path(__file__).resolve()) or runtime_hashes_before != runtime_hashes_after
            or status_before != status_after or git(reference, "rev-parse", "HEAD") != HEAD):
        raise SystemExit("Source, runtime, assets, fixtures, recorder or reference status changed during capture")
    result = {"createdUtc": datetime.now(timezone.utc).isoformat(),
              "scope": "Direct current Python WebChartSrv.index with reconstructed current Java input; not a Java /chart, BFF or full wire response",
              "limitations": ["Shared fixture did not retain its dynamic _su28Rev; it is omitted for those two direct calls",
                              "Java-owned nongli, LifeMaster, GPS and predictive projection are not recorded"],
              "referenceRoot": str(reference), "referenceHead": HEAD,
              "referenceTrackedStatus": status_before, "sourceHashes": source_before,
              "oldFixtureHashes": fixtures_before,
              "historicalGeneratorHashes": {name: digest(root / name) for name in GENERATORS},
              "recorderSha256": recorder_before, "python": sys.version,
              "pythonExecutable": str(Path(sys.executable).resolve()),
              "swissephVersion": swisseph.version, "jsonpickleVersion": jsonpickle.__version__,
              "runtimeModuleHashes": runtime_hashes_before,
              "ephemerisPath": str(ephe), "ephemerisFilesSha256": assets_before,
              "ephemerisRuntime": swe.getRuntimeConfig(), "cases": observations}
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as stream:
                json.dump(result, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                stream.write("\n")
    failures = sum(not case["ok"] for case in observations)
    print(f"Recorded {len(observations)} Python observations ({failures} errors) to {output}")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
