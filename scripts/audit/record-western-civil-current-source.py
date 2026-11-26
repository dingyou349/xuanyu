"""Record current Python results for the ten existing Western civil cases.

Only inputs are read from the historical fixture. Java controller request
projections are reconstructed from the pinned controller sources; Java, HTTP
and the local Rust implementation are not executed. The complete Python
responses and any errors are retained as independent evidence. The recorder
never changes old fixtures and requires a new output path.

Read-only input and projection check (does not import reference algorithms):
  python -B scripts/audit/record-western-civil-current-source.py --manifest

After other heavy work finishes, execute serially, e.g.:
  python -B -X utf8 scripts/audit/record-western-civil-current-source.py --output .scratch/backend-technique-completion/western-civil-current-source.json.gz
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
import time
import traceback
import types

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
REFERENCE_HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"
INPUTS = {
    "rust/horosa-contract/tests/fixtures/release-v312-western-civil.json": "208551295f5e0e5c566a6aa63609430298b483cee29a66f5efaa9389f48ddd82",
    "rust/horosa-contract/tests/fixtures/historical-changes-v3132.json": "214bbf6347bc286b9987d4be7284bf8d35318ff5945cc455bc973b4de9c8c743",
    "rust/horosa-contract/tests/release_v312_western_civil.rs": "bacc4ab3311efeb4759dd795d0d7225f0a0e5030da513c3ff3db2b28819592e0",
    "rust/horosa-contract/tests/support/historical_v3132.rs": "fe409dcebd1588688f15920e6261d63ff934706fdc54c3806029ed8ea69a14f8",
    "scripts/audit/record-v312-western-civil.mjs": "c294926a7d387a359dcfc1c5b75181121f757e6de42af1e052c8d993e5500902",
}
CONTROLLERS = {
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java": "eb04f231d654098be13a3a3b16af45e3c364f5970a8b4bfdeaa412252b939149",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/PredictiveController.java": "68aea1df029959e4315e0714f1d541b0c2777f5141f24b0160c15ca7b0a6f9fa",
    "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/Chart3DController.java": "90206960562e19b1b875a93121cbd1d7eb1583ae4678399a444d2d281754ed86",
    "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java": "55d866176401bbb673b850aa4eb5e495b4c8c82a5c3c03fb94b50b06623dc2b6",
    "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/PdWire.java": "7180e30e691abe2b4b09432fdc32a41c99c31bc9cc648b8f57212660c854bfe8",
    "astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/RuntimeWire.java": "693c323d3835e279543b43aff9d84dc7f2f928aa2c889666ee5732599765901c",
}
METHODS = ("chart3d", "draconic", "harmonic", "lunarreturn", "relocation")
DATES = ("1500-02-29", "-0044-03-15")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def check_hashes(root: Path, expected: dict[str, str]) -> dict[str, str]:
    actual = {name: sha256(root / name) for name in expected}
    if actual != expected:
        raise RuntimeError(f"Source or test input changed; review projection: {actual}")
    return actual


def source_request(kind: str, java: dict) -> dict:
    """Controller projection for this corpus only, guarded by source hashes."""
    base_keys = ("date", "time", "zone", "lat", "lon")
    base = {key: java[key] for key in base_keys}
    if kind == "chart3d":
        # Chart3DController forwards these six values and three options. hsys,
        # zodiacal and gender from the historical request are not forwarded.
        return {**base, **{key: java[key] for key in ("ad", "center", "includeMoon", "orbitSamples")}}
    if kind in ("draconic", "harmonic", "relocation"):
        # AstroExtraController.getBaseParams does not forward gender.
        names = ("ad", "zodiacal", "harmonic", "relocLat", "relocLon")
        return {**base, "hsys": java["hsys"], **{key: java[key] for key in names if key in java}}
    if kind == "lunarreturn":
        # PredictiveController adds fixed defaults and two cache revision
        # fields, preserving already-signed BCE dates; gender is not forwarded.
        return {**base, "ad": java["ad"], "_wireRev": "pd_method_sync_v28",
                "_runtimeVer": "3.14.0-runtime1", "hsys": java["hsys"],
                "tradition": False, "predictive": False, "southchart": False,
                "asporb": 1.0, "nodeRetrograde": False, "datetime": java["datetime"],
                "dirZone": java["dirZone"], "dirLat": java["dirLat"], "dirLon": java["dirLon"],
                "zodiacal": java["zodiacal"]}
    raise ValueError(f"Unexpected kind {kind}")


def manifest() -> list[dict]:
    check_hashes(ROOT, INPUTS)
    fixture = json.loads((ROOT / next(iter(INPUTS))).read_text(encoding="utf-8"))
    if (fixture.get("sourceRelease") != "v3.12.0" or
            fixture.get("sourceCommit") != "e31e684315804409818fcc9a89f7e7d714b03b19"):
        raise ValueError("Unexpected historical fixture provenance")
    rows = fixture.get("cases", [])
    ids = [f"{kind}-b01_{date}" for kind in METHODS for date in DATES]
    if [row.get("id") for row in rows] != ids:
        raise ValueError("Unexpected historical case order or IDs")
    tasks = []
    for row in rows:
        kind = row["kind"]
        request, java = row["request"], row["referenceParams"]
        params = request["params"]
        date = params["date"]
        base = {"date": date, "time": "12:00:00", "zone": "+08:00", "lat": "39n54", "lon": "116e24",
                "gender": True, "hsys": 0, "zodiacal": 0, "ad": -1 if date.startswith("-") else 1}
        native_base = {"date": date, "time": "12:00:00", "zone": "+08:00", "latitude": 39.9,
                       "longitude": 116.4, "gender": "male", "hsys": 0, "zodiacal": 0}
        extra = {}
        endpoint = f"/astroextra/{kind}"
        if kind == "chart3d":
            endpoint = "/chart3d/state"
            extra = {"center": "geo", "includeMoon": True, "orbitSamples": 96}
        elif kind == "harmonic":
            extra = {"harmonic": 9}
        elif kind == "lunarreturn":
            endpoint = "/predict/lunarreturn"
            native_base["options"] = {"targetDate": "2026-10-02", "targetTime": "12:00:00"}
            extra = {"datetime": "2026-10-02 12:00:00", "dirZone": "+08:00", "dirLat": "39n54", "dirLon": "116e24"}
        elif kind == "relocation":
            native_base["options"] = {"relocationLatitude": 31.2, "relocationLongitude": 121.5}
            extra = {"relocLat": "31n12", "relocLon": "121e30"}
        if (kind not in METHODS or row["id"] != f"{kind}-b01_{date}" or
                request != {"kind": kind, "name": f"golden-{kind}-b01", "params": native_base} or
                java != {**base, **extra} or row["endpoint"] != endpoint):
            raise ValueError(f"Historical input identity changed: {row['id']}")
        tasks.append({"id": row["id"], "kind": kind, "endpoint": endpoint,
                      "nativeRequest": copy.deepcopy(request), "historicalJavaRequest": copy.deepcopy(java),
                      "pythonRequestProjected": source_request(kind, java)})
    return tasks


def source_hashes(reference: Path) -> dict[str, str]:
    paths = []
    for directory in ("astropy", "flatlib-ctrad2/flatlib", "vendor"):
        paths.extend(p for p in (reference / directory).rglob("*.py") if "__pycache__" not in p.parts)
    return {p.relative_to(reference).as_posix(): sha256(p) for p in sorted(paths)}


def asset_hashes(path: Path) -> dict[str, str]:
    files = [p for p in path.iterdir() if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat", ".eph")]
    if not any(p.suffix.lower() == ".se1" for p in files):
        raise RuntimeError(f"No Swiss ephemerides in {path}")
    return {p.name: sha256(p) for p in sorted(files)}


def git_info(reference: Path) -> dict[str, str]:
    def query(*args):
        return subprocess.check_output(["git", "-C", str(reference), *args], text=True, encoding="utf-8").strip()
    return {"head": query("rev-parse", "HEAD"),
            "trackedChangesUnderReference": query("status", "--porcelain", "--untracked-files=no", "--", ".")}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", action="store_true")
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    tasks = manifest()
    controllers = check_hashes(args.reference, CONTROLLERS)
    if args.manifest:
        if args.output is not None:
            parser.error("--manifest does not write output")
        print(json.dumps({"historicalInputSha256": INPUTS, "controllerSha256": controllers,
                          "cases": tasks}, ensure_ascii=False, indent=2))
        return
    if args.output is None:
        parser.error("--output is required for recording")
    reference, site = (p.resolve(strict=True) for p in (args.reference, args.site))
    output = args.output.resolve()
    data_root = (ROOT / ".data").resolve()
    if (not output.is_relative_to(ROOT.resolve()) or output.is_relative_to(data_root)
            or output.is_relative_to(reference) or output.exists() or not output.parent.is_dir()):
        raise SystemExit("Output must be new, inside the workspace, outside .data and the reference")
    git = git_info(reference)
    if git["head"] != REFERENCE_HEAD:
        raise SystemExit(f"Reference HEAD changed: {git['head']}")
    ephe = (reference / "flatlib-ctrad2/flatlib/resources/swefiles").resolve(strict=True)
    sources, assets = source_hashes(reference), asset_hashes(ephe)
    recorder = sha256(Path(__file__).resolve())
    os.environ.update({"HOROSA_SWISSEPH_PATH": str(ephe), "HOROSA_SWISSEPH_MODE": "SWIEPH",
                       "HOROSA_EPHE_PATH_FASTPATH": "0", "HOROSA_STARTUP_LEDGER": "0", "HOROSA_PY_CHART_TIMING": "0"})
    os.environ.pop("HOROSA_SWISSEPH_JPL_FILE", None)
    os.environ.pop("SE_EPHE_PATH", None)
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
        from flatlib.ephem import swe
        from websrv.webchart3dsrv import Chart3DSrv
        from websrv.webastroextrasrv import AstroExtraSrv
        from websrv.webpredictsrv import PredictSrv
    for module in (swe, sys.modules[Chart3DSrv.__module__], sys.modules[AstroExtraSrv.__module__], sys.modules[PredictSrv.__module__]):
        if not Path(module.__file__).resolve().is_relative_to(reference):
            raise RuntimeError(f"Unexpected source import: {module.__file__}")
    if (not Path(swisseph.__file__).resolve().is_relative_to(site) or swisseph.version != "2.10.03" or
            not Path(jsonpickle.__file__).resolve().is_relative_to(site) or jsonpickle.__version__ != "4.1.1"):
        raise RuntimeError("Unexpected Swiss or jsonpickle dependency")
    dependencies = {"swisseph": Path(swisseph.__file__).resolve(), "jsonpickle": Path(jsonpickle.__file__).resolve()}
    dependency_hashes = {name: sha256(path) for name, path in dependencies.items()}
    extra, predict, chart3d = AstroExtraSrv(), PredictSrv(), Chart3DSrv()
    handlers = {"chart3d": chart3d.state, "draconic": extra.draconic, "harmonic": extra.harmonic,
                "relocation": extra.relocation, "lunarreturn": predict.lunarreturn}
    observations = []
    started = time.monotonic()
    # Reserve exclusively before invoking a handler; an interrupted file must
    # remain visibly incomplete and cannot be overwritten by a later run.
    with output.open("xb") as raw:
        for task in tasks:
            cherry.request.json = copy.deepcopy(task["pythonRequestProjected"])
            swe.setPath(str(ephe))
            stdout, stderr = io.StringIO(), io.StringIO()
            exception = None
            try:
                with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                    response = json.loads(handlers[task["kind"]]())
            except Exception:
                response, exception = None, traceback.format_exc()
            ok = (isinstance(response, dict) and "err" not in response and exception is None and
                  (task["kind"] not in ("draconic", "harmonic", "relocation") or response.get("chart") is not None))
            observations.append({**task, "ok": ok, "pythonResponse": response, "sourceStdout": stdout.getvalue(),
                                 "sourceStderr": stderr.getvalue(), "unhandledException": exception})
            print(f"{task['id']}: {'ok' if ok else 'ERROR'}", flush=True)
        if (git_info(reference) != git or source_hashes(reference) != sources or asset_hashes(ephe) != assets
                or check_hashes(ROOT, INPUTS) != INPUTS or check_hashes(reference, CONTROLLERS) != controllers
                or sha256(Path(__file__).resolve()) != recorder
                or {name: sha256(path) for name, path in dependencies.items()} != dependency_hashes
                or Path(swe.SEACTIVE_PATH).resolve() != ephe or swe.SEACTIVE_MODE != "SWIEPH"):
            raise RuntimeError("Reference, test inputs, dependencies or assets changed during recording")
        imported = {}
        for module in tuple(sys.modules.values()):
            filename = getattr(module, "__file__", None)
            if filename:
                path = Path(filename).resolve()
                if path.is_file() and path.is_relative_to(reference):
                    imported[path.relative_to(reference).as_posix()] = sha256(path)
        metadata = {"createdUtc": datetime.now(timezone.utc).isoformat(),
                    "source": "unmodified Python Chart3DSrv/AstroExtraSrv/PredictSrv handlers; CherryPy transport shim only",
                    "scope": "Python response and pinned Java controller projection; no Java/HTTP/BFF runtime capture",
                    "referenceRoot": str(reference), "git": git, "sourceTreeSha256": sources,
                    "importedReferenceModuleSha256": imported, "controllerSha256": controllers,
                    "historicalInputSha256": INPUTS, "recorderSha256": recorder,
                    "pythonVersion": sys.version, "pythonExecutable": str(Path(sys.executable).resolve()),
                    "swissephVersion": swisseph.version, "jsonpickleVersion": jsonpickle.__version__,
                    "dependencyPaths": {name: str(path) for name, path in dependencies.items()},
                    "dependencySha256": dependency_hashes, "ephemerisPath": str(ephe),
                    "ephemerisSha256": assets, "ephemerisRuntime": swe.getRuntimeConfig(),
                    "environment": {name: os.environ.get(name) for name in
                                    ("SE_EPHE_PATH", "HOROSA_SWISSEPH_PATH", "HOROSA_SWISSEPH_MODE",
                                     "HOROSA_SWISSEPH_JPL_FILE", "HOROSA_EPHE_PATH_FASTPATH",
                                     "HOROSA_STARTUP_LEDGER", "HOROSA_PY_CHART_TIMING")},
                    "caseCount": len(observations), "errorCount": sum(not case["ok"] for case in observations),
                    "seconds": round(time.monotonic() - started, 3)}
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
