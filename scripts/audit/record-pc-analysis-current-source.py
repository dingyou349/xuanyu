"""Record current reference Python analysis for the nine old PC inputs.

This captures AstroExtraSrv.analysis directly, never Rust output. For each old
PC request it records both its complete direct Python response and the complete
Python response to the request reconstructed from the current Java controller
and AstroHelper forwarding code. Identical request bodies share one observation;
different bodies are each actually evaluated. No Java controller, BFF, HTTP
transport, or Java response is executed or claimed as captured.

Read-only input/projection check, with no reference imports or calculations:
  python -B scripts/audit/record-pc-analysis-current-source.py --manifest

After the main agent's serial test queue, create a NEW workspace fixture:
  python -B -X utf8 scripts/audit/record-pc-analysis-current-source.py --output web/src-tauri/test-data/pc-analysis-current-source.json.gz

For a fresh-process ephemeris path probe, pass --ephe-fastpath 0 or 1 and write each mode to a new .gz file; the default remains 0.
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
import re
import subprocess
import sys
import traceback
import types

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
EPHE = ROOT / "web/src-tauri/resources/ephe"
OLD_FIXTURE = ROOT / "rust/server-rs/tests/endpoints/pc-operations.json.gz"
OLD_SHA256 = "2bc380ef3334eebc32db9a3f0cd2b7f25f5a1090c376e79699164253ecfde110"
CONTROLLER = "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java"
HELPER = "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java"
# The reconstruction was reviewed against these exact Java sources. Changes to
# either require reviewing the projection, even if the whitelist is unchanged.
JAVA_SHA256 = {
    CONTROLLER: "eb04f231d654098be13a3a3b16af45e3c364f5970a8b4bfdeaa412252b939149",
    HELPER: "55d866176401bbb673b850aa4eb5e495b4c8c82a5c3c03fb94b50b06623dc2b6",
}
SOURCE_FILES = (
    CONTROLLER, HELPER,
    "astropy/websrv/webastroextrasrv.py",
    "astropy/astrostudy/astroextra.py",
    "astropy/astrostudy/astroextra_parts/analysis.py",
    "astropy/astrostudy/astroextra_parts/common.py",
    "astropy/astrostudy/civil_calendar.py",
    "astropy/astrostudy/perchart.py",
    "astropy/astrostudy/perchart_parts/lots.py",
    "flatlib-ctrad2/flatlib/tools/arabicparts.py",
    "flatlib-ctrad2/flatlib/chart.py",
    "flatlib-ctrad2/flatlib/ephem/swe.py",
)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def java_optional_keys(reference: Path) -> set[str]:
    for path, expected in JAVA_SHA256.items():
        if sha256(reference / path) != expected:
            raise RuntimeError(f"Java projection source changed; re-review {path}")
    java = (reference / CONTROLLER).read_text(encoding="utf-8")
    start = "private static final String[] OPTIONAL_KEYS = new String[] {"
    if java.count(start) != 1:
        raise RuntimeError("Could not identify unique Java OPTIONAL_KEYS")
    block = java.split(start, 1)[1].split("};", 1)[0]
    block = re.sub(r"/\*.*?\*/|//[^\n]*", "", block, flags=re.S)
    keys = re.findall(r'"([A-Za-z0-9_]+)"', block)
    if len(keys) != 141 or len(set(keys)) != len(keys):
        raise RuntimeError("Unexpected Java whitelist inventory")
    helper = (reference / HELPER).read_text(encoding="utf-8")
    if helper.count('params.put("_v", "cls1");') != 1:
        raise RuntimeError("Unexpected Java analysis cache salt")
    return set(keys)


def java_forwarded_request(params: dict, optional: set[str]) -> dict:
    # Exactly the old fixture inputs: each has five required string values and
    # an integer hsys. getBaseParams uses Java getValueAsInt for hsys; refuse to
    # generalize this reconstruction to other representations silently.
    required = ("date", "time", "zone", "lat", "lon")
    if any(not isinstance(params.get(key), str) for key in required):
        raise RuntimeError("Unexpected PC analysis base parameter")
    if type(params.get("hsys")) is not int or not -(2**31) <= params["hsys"] < 2**31:
        raise RuntimeError("Unexpected hsys representation in old PC input")
    result = {key: copy.deepcopy(params[key]) for key in required}
    result["hsys"] = params["hsys"]
    result.update({key: copy.deepcopy(value) for key, value in params.items() if key in optional})
    # AstroHelper.getAstroExtraAnalysis overwrites the caller's salt after the
    # controller whitelist and before forwarding to Python.
    result["_v"] = "cls1"
    return result


def old_cases(reference: Path) -> tuple[list[dict], dict[str, str]]:
    if sha256(OLD_FIXTURE) != OLD_SHA256:
        raise RuntimeError("Old PC fixture changed; review inputs before recording")
    optional = java_optional_keys(reference)
    with gzip.open(OLD_FIXTURE, "rt", encoding="utf-8") as stream:
        fixture = json.load(stream)
    result = []
    for index, case in enumerate(fixture["cases"]):
        request = case["request"]
        body = request["body"]
        if body.get("operation") != "astro.analysis":
            continue
        if request.get("method") != "POST" or request.get("path") != "/api/v1/pc/operations" or case.get("status") != 200:
            raise RuntimeError(f"Unexpected old PC request or status: {case.get('id')}")
        params = body["params"]
        if not isinstance(params, dict) or body.get("version") != 1:
            raise RuntimeError(f"Unexpected old PC input: {case.get('id')}")
        forwarded = java_forwarded_request(params, optional)
        result.append({
            "id": case["id"], "fixtureIndex": index,
            "oldRequestBody": copy.deepcopy(body),
            "oldSourceRelease": case.get("sourceRelease"),
            "oldSourceCommit": case.get("sourceCommit"),
            "oldRecordedAt": case.get("generatedAt"),
            "directPythonRequest": copy.deepcopy(params),
            "javaForwardedPythonRequestReconstructed": forwarded,
            "droppedClientKeys": sorted(set(params) - set(forwarded)),
        })
    ids = [case["id"] for case in result]
    if len(result) != 9 or len(set(ids)) != 9 or [c["fixtureIndex"] for c in result] != list(range(28, 37)):
        raise RuntimeError("Unexpected old PC analysis case inventory")
    hashes = {path: sha256(reference / path) for path in SOURCE_FILES}
    return result, hashes


def git_info(reference: Path) -> dict:
    def query(*args: str) -> str:
        return subprocess.run(["git", "-C", str(reference), *args], capture_output=True,
                              text=True, encoding="utf-8", check=True).stdout.strip()
    try:
        return {"head": query("rev-parse", "HEAD"), "toplevel": query("rev-parse", "--show-toplevel"),
                "trackedChangesUnderReference": query("status", "--porcelain", "--untracked-files=no", "--", ".")}
    except (OSError, subprocess.CalledProcessError) as exc:
        return {"error": str(exc)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference-root", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--ephe-path", type=Path, default=EPHE)
    parser.add_argument("--ephe-fastpath", choices=("0", "1"), default="0", help="Swiss ephemeris resource fastpath mode")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--manifest", action="store_true")
    args = parser.parse_args()
    ephe_fastpath = args.ephe_fastpath
    if args.manifest == (args.output is not None):
        parser.error("Choose exactly one of --manifest or --output")
    reference = args.reference_root.resolve(strict=True)
    cases, source_hashes = old_cases(reference)
    if args.manifest:
        for case in cases:
            print(f"{case['fixtureIndex']}: {case['id']} dropped={case['droppedClientKeys']} "
                  f"separate_forwarded_call={case['directPythonRequest'] != case['javaForwardedPythonRequestReconstructed']}")
        print(f"{len(cases)} cases, old fixture SHA256 {OLD_SHA256}; no source calculations")
        return

    root, site, ephe, output = ROOT.resolve(), args.site.resolve(strict=True), args.ephe_path.resolve(strict=True), args.output.resolve()
    if not output.is_relative_to(root) or output.is_relative_to(root / ".data") or output.is_relative_to(reference) or output.exists() or not output.parent.is_dir():
        raise SystemExit("Output must be a new file in this workspace, outside .data and the reference")
    if output.suffix != ".gz":
        raise SystemExit("Output must use the .gz extension")

    os.environ["HOROSA_SWISSEPH_PATH"] = str(ephe)
    os.environ["HOROSA_SWISSEPH_MODE"] = "SWIEPH"
    os.environ["HOROSA_EPHE_PATH_FASTPATH"] = ephe_fastpath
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
        from websrv.webastroextrasrv import AstroExtraSrv
    if not Path(flatlib.__file__).resolve().is_relative_to(reference):
        raise SystemExit("flatlib was not imported from the requested reference")
    if not Path(sys.modules["websrv.webastroextrasrv"].__file__).resolve().is_relative_to(reference):
        raise SystemExit("AstroExtraSrv was not imported from the requested reference")
    if not Path(swisseph.__file__).resolve().is_relative_to(site) or swisseph.version != "2.10.03":
        raise SystemExit("Unexpected swisseph module or version")
    handler = AstroExtraSrv().analysis

    def observe(params: dict) -> dict:
        cherry.request.json = copy.deepcopy(params)
        swe.setPath(str(ephe))
        captured = io.StringIO()
        try:
            with contextlib.redirect_stdout(captured), contextlib.redirect_stderr(captured):
                response = json.loads(handler())
            # Preserve the complete transport tree; never silently round or
            # normalize non-JSON numbers into different expected values.
            json.dumps(response, allow_nan=False)
            ok = not (isinstance(response, dict) and "err" in response)
            observation = {"ok": ok, "pythonResponse": response}
            if not ok:
                observation["diagnostic"] = captured.getvalue()[-6000:]
            return observation
        except Exception as exc:
            return {"ok": False, "errorType": type(exc).__name__, "error": str(exc),
                    "traceback": traceback.format_exc(), "diagnostic": captured.getvalue()[-6000:]}

    for case in cases:
        direct = observe(case["directPythonRequest"])
        if case["directPythonRequest"] == case["javaForwardedPythonRequestReconstructed"]:
            forwarded = copy.deepcopy(direct)
            reused = True
        else:
            forwarded = observe(case["javaForwardedPythonRequestReconstructed"])
            reused = False
        case["directPythonObservation"] = direct
        case["javaForwardedPythonObservation"] = forwarded
        case["forwardedReusesIdenticalDirectObservation"] = reused
        print(f"{case['id']}: direct={'ok' if direct['ok'] else 'error'} "
              f"forwarded={'ok' if forwarded['ok'] else 'error'} reused={reused}", flush=True)

    if sha256(OLD_FIXTURE) != OLD_SHA256:
        raise RuntimeError("Old PC fixture changed during capture")
    if {path: sha256(reference / path) for path in SOURCE_FILES} != source_hashes:
        raise RuntimeError("Reviewed reference source changed during capture")
    imported = {}
    for module in list(sys.modules.values()):
        path = getattr(module, "__file__", None)
        if path:
            path = Path(path).resolve()
            if path.is_file() and path.is_relative_to(reference) and path.suffix in (".py", ".pyd"):
                imported[str(path.relative_to(reference)).replace("\\", "/")] = sha256(path)
    ephe_hashes = {p.name: sha256(p) for p in sorted(ephe.iterdir()) if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat")}
    runtime_config = swe.getRuntimeConfig()
    result = {
        "createdUtc": datetime.now(timezone.utc).isoformat(),
        "source": "Current unmodified reference Python AstroExtraSrv.analysis; CherryPy request shim",
        "scope": "Complete Python responses; Java request reconstructed from pinned controller/helper, not a Java/BFF response capture",
        "referenceRoot": str(reference), "git": git_info(reference),
        "recorderSha256": sha256(Path(__file__).resolve()), "sourceHashes": source_hashes,
        "importedReferenceModuleHashes": imported,
        "oldFixture": str(OLD_FIXTURE.relative_to(ROOT)).replace("\\", "/"), "oldFixtureSha256": OLD_SHA256,
        "python": sys.version, "pythonExecutable": str(Path(sys.executable).resolve()),
        "swissephVersion": swisseph.version, "swissephModuleSha256": sha256(Path(swisseph.__file__)),
        "jsonpickleVersion": jsonpickle.__version__, "jsonpickleModuleSha256": sha256(Path(jsonpickle.__file__)),
        "ephemerisPath": str(ephe), "ephemerisFilesSha256": ephe_hashes,
        "ephemerisFastPath": ephe_fastpath,
        "loadedReferenceFilesSha256": imported,
        "runtimeConfig": runtime_config, "ephemerisRuntime": runtime_config, "cases": cases,
    }
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as stream:
                json.dump(result, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                stream.write("\n")
    failures = sum(not case[k]["ok"] for case in cases for k in ("directPythonObservation", "javaForwardedPythonObservation"))
    print(f"Recorded {len(cases)} source cases ({failures} unsuccessful observations) to {output}")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
