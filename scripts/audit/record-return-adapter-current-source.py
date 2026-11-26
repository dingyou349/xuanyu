"""Record current Python return responses for nine existing native tests.

Fourteen inputs come from return_native_adapter_tests; six decimal-coordinate
inputs and their direct reference requests come from the existing AI fixture.
The first group is projected to a Java request shape; the second reuses its
recorded Java request. Both are projected to a Python body. Only the Python
PredictSrv handler actually runs; this is not a Java or BFF recording and does
not read Rust output or the old expected responses as current expectations.

Read-only manifest (no reference algorithm/imports):
  python -B scripts/audit/record-return-adapter-current-source.py --manifest

After the main agent's other tests finish, create a NEW workspace fixture:
  python -B -X utf8 scripts/audit/record-return-adapter-current-source.py --output rust/horosa-contract/test-data/backend-return-adapter-current-source.json.gz
"""
from __future__ import annotations

import argparse
import contextlib
import copy
from datetime import datetime, timezone
import gzip
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import traceback
import types


ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
EPHE = ROOT / "web/src-tauri/resources/ephe"
HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"
TEST_SOURCE = ROOT / "rust/horosa-contract/src/astro_predictive.rs"
TEST_MODULE_SHA256 = "de2ad9026f0e0e5bea9c8c649318fd5bbf5b18bf85ff5089338d1523988a4d2b"
DECIMAL_TEST = ROOT / "rust/horosa-contract/tests/ai_return_decimal_reference.rs"
DECIMAL_TEST_SHA256 = "622c05de8b5522b46ef0482acd667dc4737c44f5e0394d4c2dd99c885a50da08"
DECIMAL_FIXTURE = ROOT / "rust/horosa-contract/tests/fixtures/ai-return-decimal-reference-v3132.json.gz"
DECIMAL_FIXTURE_SHA256 = "c8017884488ed80d634af492e4c61522d56ed92a9028fef94b4ad93f89d57ec0"
DECIMAL_GENERATOR = ROOT / "scripts/ai-oracle/record-return-decimal-v3132.mjs"
DECIMAL_GENERATOR_SHA256 = "033ea806d1f727ce8e543ff09138690e1671ed524c0a4b7906d2fb6603a5838b"
BASE_RECORDER = ROOT / "scripts/audit/record-contract-base-current-source.py"
CONTROLLER = "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/PredictiveController.java"
HELPER = "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java"
PDWIRE = "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/PdWire.java"
RUNTIMEWIRE = "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/RuntimeWire.java"
HISTORICAL = (
    ROOT / "rust/horosa-contract/test-data/backend-solar-return-current-source.json.gz",
    ROOT / ".scratch/backend-technique-completion/contract-base-source-full.json.gz",
    ROOT / ".artifacts/return-aspect-layout/historical-matrix.json",
    DECIMAL_FIXTURE,
)
NATIVE_KEYS = {"date", "time", "zone", "lat", "lon", "latitude", "longitude", "hsys",
               "zodiacal", "returnType", "targetDate", "targetTime", "returnZone",
               "returnLat", "returnLon", "solarReturnVariant", "returnLatitudeMode",
               "siderealAyanamsa", "userAyanT0", "userAyanDeg", "asporb"}
FORWARDED = ("solarReturnVariant", "returnLatitudeMode", "siderealAyanamsa",
             "userAyanT0", "userAyanDeg", "asporb")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def test_module_hash() -> str:
    data = TEST_SOURCE.read_bytes()
    start = data.index(b"mod return_native_adapter_tests {")
    end = data.index(b"/// `flatlib/datetime.py:228 Datetime.fromJD", start)
    return hashlib.sha256(data[start:end]).hexdigest()


def verify_decimal_inputs() -> dict:
    files = ((DECIMAL_TEST, DECIMAL_TEST_SHA256), (DECIMAL_FIXTURE, DECIMAL_FIXTURE_SHA256),
             (DECIMAL_GENERATOR, DECIMAL_GENERATOR_SHA256))
    for path, expected in files:
        if sha256(path) != expected:
            raise RuntimeError(f"Decimal return source changed; review inputs: {path}")
    with gzip.open(DECIMAL_FIXTURE, "rt", encoding="utf-8") as stream:
        return json.load(stream)


def cases() -> list[dict]:
    dms = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
           "lat": "30n00", "lon": "120e00", "hsys": 1, "zodiacal": 0}
    numeric = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
               "latitude": 30, "longitude": 120, "hsys": 1, "zodiacal": 0}
    target = {"targetDate": "2026/01/01", "targetTime": "12:00:00"}
    location = {"returnZone": "-05:00", "returnLat": "40n43", "returnLon": "74w00"}
    historical = {**dms, "targetDate": "-0044/03/15", "targetTime": "12:00:00",
                  "returnZone": "+08:00"}
    placed = {**dms, **target, "returnType": "solar", **location}
    greek = {**numeric, **target, "returnType": "solar"}
    greek_variant = {**greek, "solarReturnVariant": "hellenistic"}
    out = []

    def add(test, name, request):
        out.append({"test": test, "id": name, "nativeRequest": copy.deepcopy(request)})

    for kind in ("solar", "lunar"):
        add("historical_return_dates_follow_reference_for_both_bodies", f"historical-{kind}",
            {**historical, "returnType": kind})
    add("native_return_keeps_natal_and_return_locations_separate", "location-precise", placed)
    add("native_return_keeps_natal_and_return_locations_separate", "location-with-latitude",
        {**placed, "returnLatitudeMode": "withLatitude"})
    add("hellenistic_variant_uses_the_nearest_lunar_return", "hellenistic-precise", greek)
    add("hellenistic_variant_uses_the_nearest_lunar_return", "hellenistic-birth-location", greek_variant)
    add("hellenistic_variant_uses_the_nearest_lunar_return", "hellenistic-return-location",
        {**greek_variant, **location})
    for mode in ("lahiri", "raman"):
        for kind in ("solar", "lunar"):
            add("sidereal_return_uses_reference_search_and_selected_ayanamsa", f"sidereal-{mode}-{kind}",
                {**dms, **target, "zodiacal": 1, "siderealAyanamsa": mode, "returnType": kind})
    add("user_ayanamsa_is_preserved_in_both_return_parameter_sets", "sidereal-user-solar",
        {**dms, **target, "zodiacal": 1, "siderealAyanamsa": "user", "userAyanT0": 2451545,
         "userAyanDeg": 24.5, "returnType": "solar"})
    for mode in ("ecliptic", "withLatitude"):
        add("return_latitude_mode_reaches_the_derived_chart_only", f"latitude-{mode}",
            {**greek_variant, "returnLatitudeMode": mode})
    if len(out) != 14 or len({case["id"] for case in out}) != 14:
        raise RuntimeError("unexpected test input inventory")
    decimal = verify_decimal_inputs()
    if decimal.get("source") != "Reference live /predict/solarreturn and /predict/lunarreturn":
        raise RuntimeError("unexpected decimal fixture provenance")
    tests = {"birth-decimal": "decimal_birth_coordinates_match_reference_solar_and_lunar_returns",
             "return-decimal-cross-year": "decimal_return_coordinates_and_cross_year_match_reference",
             "both-decimal": "decimal_birth_and_return_coordinates_match_reference"}
    names = [f"{kind}-{suffix}" for kind in ("solar", "lunar") for suffix in tests]
    rows = decimal.get("cases", [])
    if [row.get("name") for row in rows] != names:
        raise RuntimeError("unexpected decimal fixture case inventory")
    for row in rows:
        kind, suffix = row["name"].split("-", 1)
        if row["nativeParams"].get("returnType") != kind:
            raise RuntimeError(f"decimal return type mismatch: {row['name']}")
        out.append({"test": tests[suffix], "id": "decimal-" + row["name"],
                    "nativeRequest": copy.deepcopy(row["nativeParams"]),
                    "historicalJavaRequest": copy.deepcopy(row["referenceParams"])})
    if len(out) != 20 or len({case["id"] for case in out}) != 20:
        raise RuntimeError("unexpected combined return test inventory")
    return out


def coordinate(value, latitude: bool) -> str:
    # These tests contain only these explicit coordinate representations.
    # Do not silently extend this projection to arbitrary native input types.
    allowed = ({30: "30n00", "30n00": "30n00", "40n43": "40n43",
                "39n54": "39n54", "39.9042": "39.9042", "40.7128": "40.7128"} if latitude else
               {120: "120e00", "120e00": "120e00", "74w00": "74w00",
                "116e24": "116e24", "116.4074": "116.4074", "-74.0060": "-74.0060"})
    if value not in allowed:
        raise ValueError(f"unexpected native test coordinate: {value!r}")
    return allowed[value]


def java_projection(native: dict) -> dict:
    if set(native) - NATIVE_KEYS:
        raise ValueError(f"unexpected native test keys: {set(native) - NATIVE_KEYS}")
    if native["returnType"] not in ("solar", "lunar") or native["zodiacal"] not in (0, 1, "Tropical"):
        raise ValueError("unexpected native return or zodiac value")
    birth_lat = coordinate(native.get("lat", native.get("latitude")), True)
    birth_lon = coordinate(native.get("lon", native.get("longitude")), False)
    return_lat = coordinate(native.get("returnLat", native.get("lat", native.get("latitude"))), True)
    return_lon = coordinate(native.get("returnLon", native.get("lon", native.get("longitude"))), False)
    # Project the adapter tests' explicit values to controller keys. The six
    # decimal cases are validated separately against their direct Java inputs;
    # they were not sent through ModuleArguments' numeric rounding path.
    java = {"date": native["date"], "time": native["time"], "zone": native["zone"],
            "lat": birth_lat, "lon": birth_lon, "ad": 1, "hsys": native["hsys"],
            "zodiacal": native["zodiacal"],
            "datetime": native["targetDate"] + " " + native["targetTime"],
            "dirZone": native.get("returnZone", native["zone"]),
            "dirLat": return_lat, "dirLon": return_lon}
    java.update({key: native[key] for key in FORWARDED if key in native})
    return java


def load_base_recorder():
    spec = importlib.util.spec_from_file_location("base_return_mapper", BASE_RECORDER)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def requests():
    mapper = load_base_recorder()
    result = []
    for case in cases():
        native = case["nativeRequest"]
        java = java_projection(native)
        if "historicalJavaRequest" in case:
            historical_java = case["historicalJavaRequest"]
            # The recorded direct controller request contains tmType, which the
            # controller does not forward, and an explicit false default.
            if (historical_java.get("tmType") != "y" or historical_java.get("nodeRetrograde") is not False
                    or {key: value for key, value in historical_java.items()
                        if key not in ("tmType", "nodeRetrograde")} != java):
                raise ValueError(f"decimal native/reference request mismatch: {case['id']}")
            java = copy.deepcopy(historical_java)
        # Existing reviewed mapper supplies controller defaults and wire rev;
        # these two options are also in the actual Java classical whitelist.
        extras = {key: java[key] for key in ("solarReturnVariant", "returnLatitudeMode") if key in java}
        base = {key: value for key, value in java.items() if key not in extras and key != "tmType"}
        method = native["returnType"] + "return"
        python = mapper.controller_to_python(method, base)
        python.update(extras)
        result.append({**case, "method": method, "javaRequestProjected": java,
                       "pythonRequestProjected": python})
    return result


def source_hashes(reference: Path) -> dict[str, str]:
    paths = []
    for directory in ("astropy", "flatlib-ctrad2/flatlib", "vendor"):
        paths.extend(p for p in (reference / directory).rglob("*.py") if "__pycache__" not in p.parts)
    paths.extend(reference / name for name in (CONTROLLER, HELPER, PDWIRE, RUNTIMEWIRE))
    return {p.relative_to(reference).as_posix(): sha256(p) for p in sorted(paths)}


def asset_hashes(ephe: Path) -> dict[str, str]:
    files = [p for p in ephe.iterdir() if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat", ".eph")]
    if not any(p.suffix.lower() == ".se1" for p in files):
        raise RuntimeError(f"no Swiss ephemeris files in {ephe}")
    return {p.name: sha256(p) for p in sorted(files)}


def old_hashes() -> dict[str, str]:
    return {path.relative_to(ROOT).as_posix(): sha256(path) for path in HISTORICAL}


def git_info(reference: Path) -> dict[str, str]:
    def git(*args):
        return subprocess.check_output(["git", "-C", str(reference), *args], text=True, encoding="utf-8").strip()
    return {"head": git("rev-parse", "HEAD"),
            "trackedChangesUnderReference": git("status", "--porcelain", "--untracked-files=no", "--", ".")}


def verify_controller(reference: Path) -> None:
    controller = (reference / CONTROLLER).read_text(encoding="utf-8")
    if '"tmType"' in controller:
        raise RuntimeError("controller now handles tmType; review decimal request projection")
    for name in ("dirLat", "dirLon", "dirZone", "zodiacal", "siderealAyanamsa"):
        if not re.search(r'params\.put\("' + name + r'",\s*TransData\.get\("' + name + r'"\)\)', controller):
            raise RuntimeError(f"controller no longer forwards {name}; review projection")
    for name in ("solarReturnVariant", "returnLatitudeMode", "userAyanT0", "userAyanDeg"):
        if '"' + name + '"' not in controller:
            raise RuntimeError(f"controller whitelist missing {name}")
    helper = (reference / HELPER).read_text(encoding="utf-8")
    for method, endpoint in (("getSolarReturn", "SolarReturn"), ("getLunarReturn", "LunarReturn")):
        if not re.search(r'public static Map<String, Object>\s+' + method +
                         r'\(Map<String, Object> params\)\s*\{\s*return request\(' + endpoint + r',\s*params\);', helper):
            raise RuntimeError(f"{method} no longer passes projected params to Python")
    pdwire = (reference / PDWIRE).read_text(encoding="utf-8")
    if '"tmType"' in pdwire:
        raise RuntimeError("wire settings now forward tmType; review decimal request projection")
    if ('REV = "pd_method_sync_v28"' not in pdwire or
            'RUNTIME_VERSION = "3.14.0-runtime1"' not in (reference / RUNTIMEWIRE).read_text(encoding="utf-8")):
        raise RuntimeError("reference wire constants changed")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", action="store_true")
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--ephe-path", type=Path, default=EPHE)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    tests_hash = test_module_hash()
    if tests_hash != TEST_MODULE_SHA256:
        raise SystemExit(f"Existing return test module changed; review inputs: {tests_hash}")
    tasks = requests()
    decimal_hashes = {path.relative_to(ROOT).as_posix(): sha256(path)
                      for path in (DECIMAL_TEST, DECIMAL_FIXTURE, DECIMAL_GENERATOR)}
    if args.manifest:
        if args.output is not None:
            parser.error("--manifest does not write output")
        print(json.dumps({"testModuleSha256": tests_hash, "decimalInputSha256": decimal_hashes,
                          "cases": tasks}, ensure_ascii=False, indent=2))
        return
    if args.output is None:
        parser.error("--output is required for recording")
    reference, site, ephe = (p.resolve(strict=True) for p in (args.reference, args.site, args.ephe_path))
    output = args.output.resolve()
    if (not output.is_relative_to(ROOT.resolve()) or output.is_relative_to(ROOT / ".data")
            or output.is_relative_to(reference) or output.exists() or not output.parent.is_dir()):
        raise SystemExit("Output must be new, inside the workspace, outside .data and reference")
    git = git_info(reference)
    if git["head"] != HEAD:
        raise SystemExit(f"Reference HEAD changed: {git['head']}")
    verify_controller(reference)
    sources = source_hashes(reference)
    assets = asset_hashes(ephe)
    historical = old_hashes()
    recorder_hash = sha256(Path(__file__).resolve())
    mapper_hash = sha256(BASE_RECORDER)
    module_args = ROOT / "backend/src/main/java/com/horosa/mobile/ModuleArguments.java"
    module_args_hash = sha256(module_args)

    # Same explicit runtime settings and assets as the existing current-source
    # predictive recording, in this short-lived process only.
    os.environ["HOROSA_SWISSEPH_PATH"] = str(ephe)
    os.environ["HOROSA_SWISSEPH_MODE"] = "SWIEPH"
    os.environ["HOROSA_EPHE_PATH_FASTPATH"] = "0"
    os.environ["HOROSA_STARTUP_LEDGER"] = "0"
    os.environ["HOROSA_PY_CHART_TIMING"] = "0"
    os.environ.pop("HOROSA_SWISSEPH_JPL_FILE", None)
    sys.dont_write_bytecode = True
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
        from websrv.webpredictsrv import PredictSrv
    if (not Path(flatlib.__file__).resolve().is_relative_to(reference)
            or not Path(sys.modules[PredictSrv.__module__].__file__).resolve().is_relative_to(reference)
            or not Path(swisseph.__file__).resolve().is_relative_to(site)
            or swisseph.version != "2.10.03"):
        raise RuntimeError("Unexpected reference or Swiss dependency import")
    dependencies = {"swisseph": Path(swisseph.__file__).resolve(),
                    "jsonpickle": Path(jsonpickle.__file__).resolve()}
    dependency_hashes = {name: sha256(path) for name, path in dependencies.items()}
    server = PredictSrv()
    observations = []
    # Reserve the path exclusively before executing the source. An interrupted
    # recording may leave an incomplete file; it must not be mistaken for a
    # valid fixture or overwritten on the next run.
    with output.open("xb") as raw:
        for task in tasks:
            request = copy.deepcopy(task["pythonRequestProjected"])
            cherry.request.json = request
            swe.setPath(str(ephe))
            stdout, stderr = io.StringIO(), io.StringIO()
            exception = None
            try:
                with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                    response = json.loads(getattr(server, task["method"])())
            except Exception:
                response = None
                exception = traceback.format_exc()
            ok = isinstance(response, dict) and "err" not in response and exception is None
            observations.append({**task, "ok": ok, "pythonResponse": response,
                                 "sourceStdout": stdout.getvalue(), "sourceStderr": stderr.getvalue(),
                                 "unhandledException": exception})
            print(f"{task['id']}: {'ok' if ok else 'ERROR'}", flush=True)
        if (git_info(reference) != git or source_hashes(reference) != sources or asset_hashes(ephe) != assets
                or old_hashes() != historical or test_module_hash() != tests_hash
                or {path.relative_to(ROOT).as_posix(): sha256(path)
                    for path in (DECIMAL_TEST, DECIMAL_FIXTURE, DECIMAL_GENERATOR)} != decimal_hashes
                or sha256(Path(__file__).resolve()) != recorder_hash or sha256(BASE_RECORDER) != mapper_hash
                or sha256(module_args) != module_args_hash
                or {name: sha256(path) for name, path in dependencies.items()} != dependency_hashes
                or Path(swe.SEACTIVE_PATH).resolve() != ephe):
            raise RuntimeError("Reference, source inputs, old fixtures, recorder, dependencies or assets changed")
        imported = {}
        for module in tuple(sys.modules.values()):
            filename = getattr(module, "__file__", None)
            if filename:
                path = Path(filename).resolve()
                if path.is_file() and path.is_relative_to(reference):
                    imported[path.relative_to(reference).as_posix()] = sha256(path)
        metadata = {"createdUtc": datetime.now(timezone.utc).isoformat(),
                    "source": "unmodified Python PredictSrv return handlers; CherryPy transport shim only",
                    "scope": "Python response; Java request projection, not Java/BFF runtime capture",
                    "referenceRoot": str(reference), "git": git, "sourceTreeSha256": sources,
                    "importedReferenceModuleSha256": imported, "historicalFixtureSha256": historical,
                    "returnTestModuleSha256": tests_hash, "decimalInputSha256": decimal_hashes,
                    "recorderSha256": recorder_hash,
                    "baseMapperSha256": mapper_hash, "moduleArgumentsSha256": module_args_hash,
                    "pythonVersion": sys.version, "pythonExecutable": str(Path(sys.executable).resolve()),
                    "swissephVersion": swisseph.version, "jsonpickleVersion": jsonpickle.__version__,
                    "dependencyPaths": {name: str(path) for name, path in dependencies.items()},
                    "dependencySha256": dependency_hashes, "ephemerisPath": str(ephe),
                    "ephemerisSha256": assets, "ephemerisRuntime": swe.getRuntimeConfig(),
                    "environment": {name: os.environ.get(name) for name in
                                    ("SE_EPHE_PATH", "HOROSA_SWISSEPH_PATH", "HOROSA_SWISSEPH_MODE",
                                     "HOROSA_SWISSEPH_JPL_FILE", "HOROSA_EPHE_PATH_FASTPATH",
                                     "HOROSA_STARTUP_LEDGER", "HOROSA_PY_CHART_TIMING")},
                    "caseCount": len(observations), "errorCount": sum(not case["ok"] for case in observations)}
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as stream:
                json.dump({"metadata": metadata, "cases": observations}, stream,
                          ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                stream.write("\n")
    print(f"Recorded {len(observations)} Python responses ({metadata['errorCount']} errors) to {output}")
    if metadata["errorCount"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
