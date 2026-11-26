"""Record current reference responses for all legacy Western-derived inputs.

Runs the real Python handlers with a CherryPy transport shim. The source
fixture inputs and responses come exclusively from the reference, never Rust.
Outputs are gzip-compressed and must not exist already. Old fixture bytes are
verified and never changed. Use --manifest for a read-only inventory without
importing or executing the reference algorithms.

Examples (execute recordings serially with other heavy tests):
  python -B scripts/audit/record-western-derived-current-source.py --manifest
  python -B scripts/audit/record-western-derived-current-source.py --output .scratch/backend-technique-completion/western-derived-current.json.gz
  python -B scripts/audit/record-western-derived-current-source.py --group su28 --output .scratch/backend-technique-completion/western-su28-current.json.gz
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
DATA = ROOT / "rust/horosa-western/test-data"

# These are the actual fixtures read by the affected existing tests, with all
# their inputs retained. Index is part of identity: IDs can be reused.
FIXTURES = {
    "aux": ("aux-derived-reference-v313.json", 4, "aa1e07469eaddd4f00814acaa2c59126bc62ec40b083e07d1c655390b2975d5e"),
    "reinit": ("aux-divisional-reinit-v313.json", 48, "d28882d79ec66c7352474a7fa6f19c9f908c9bfbc65c5cdce3318cee73a85f52"),
    "su28": ("direction-su28-v313.json", 84, "8f7da013537889d87491d45f38ac609dc3fa4284591bc85119b595c679e84fe1"),
    "guo74": ("direction-guo74-v313.json", 17, "a6c8606582f959c49a141aef0f979ce8e5b24024856eb0d883f8b4b16a7c3052"),
    "nakshatra": ("release-v312-derived-nakshatra.json", 3, "32b524d939bf1c65f2531bc9c9687f2d834bdce772f570cb6171815dc9e49ed6"),
    "status": ("direction-derived-status-v313.json", 41, "2126dc6c37de110e6cd67996cba1bffd4352a4a7f5149c6e14360e471d4c5b86"),
    "aspects": ("direction-derived-aspects-v313.json", 26, "bc99ccda29223e4452e9a85db365c98927f9b1d88f21006324afb8922299e10a"),
    "degrees": ("direction-derived-degrees-v313.json", 28, "6d5920ba6d59aacbc9df3f315ac5cde57bc3d51872694ecc0a9e595592578135"),
    "dignity": ("direction-derived-dignity-v313.json", 69, "2b715148867f9e5a6d408c6a85a0b9dce1ccc5f4c528329279e8b60d7a6f1d4d"),
    "polar": ("direction-derived-polar-stars-v313.json", 51, "d16a65ef883920dc0e04a6c06b2a97d2809757c010473ea72d2082aac963371f"),
    "relations": ("direction-derived-relations-v313.json", 145, "fc49807f309b3cf30a8433840f9eea261afc15ef920056b9843cd6c452f495a1"),
    "su28-fields": ("direction-derived-su28-fields-v313.json", 55, "ead85d070a22783657b3e72feca1912d30723864d95c2bdd2f8290aa2edd7043"),
    "score": ("relative-compare-options-v313.json", 6, "1289f001e2edc61da7d0844fdca61d6e36c763b955c066dba69f503db72ee73e"),
}
GROUPS = tuple(FIXTURES) + ("inline",)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def manifest(groups):
    """Return source calls and all original per-suite inputs, with no imports."""
    tasks = {}
    fixture_hashes = {}
    for group in groups:
        if group == "inline":
            request = {"date": "2000/01/01", "time": "12:00:00", "zone": "+08:00",
                       "lat": "39N54", "lon": "116E24", "hsys": 3,
                       "harmonic": 9, "orb": 2.0}
            for index, method in enumerate(("harmonic", "draconic")):
                add_task(tasks, method, request, group, index, method + "-radix", request)
            continue
        name, expected_count, expected_hash = FIXTURES[group]
        path = DATA / name
        actual_hash = sha256(path)
        if actual_hash != expected_hash:
            raise ValueError(f"historical fixture changed: {path}: {actual_hash}")
        fixture_hashes[name] = actual_hash
        fixture = json.loads(path.read_text(encoding="utf-8"))
        cases = fixture["results"] if group == "score" else fixture["cases"]
        if len(cases) != expected_count:
            raise ValueError(f"{name}: expected {expected_count} cases, got {len(cases)}")
        # The only score test in this audit uses index 1. Other relative tests
        # remain on their own historical fixture and are not silently migrated.
        selected = [(1, cases[1])] if group == "score" else enumerate(cases)
        for index, case in selected:
            method = "relative" if group == "score" else case.get("method", case.get("kind"))
            request = case.get("request", case.get("params"))
            source_request = case.get("sourceRequest", request)
            if method not in ("chart12", "chart13", "harmonic", "draconic", "relocation", "relative"):
                raise ValueError(f"{name}/{index}: unknown method {method}")
            if not isinstance(request, dict) or not isinstance(source_request, dict):
                raise ValueError(f"{name}/{index}: request is not an object")
            add_task(tasks, method, source_request, group, index,
                     case.get("id", case.get("name", str(index))), request)
    return list(tasks.values()), fixture_hashes


def add_task(tasks, method, source_request, group, index, name, native_request):
    key = method + ":" + json.dumps(source_request, sort_keys=True, ensure_ascii=False,
                                    separators=(",", ":"), allow_nan=False)
    if key not in tasks:
        tasks[key] = {"method": method, "sourceRequest": source_request, "origins": []}
    tasks[key]["origins"].append({"group": group, "index": index, "id": name,
                                  "nativeRequest": native_request})


def source_hashes(reference):
    paths = []
    for directory in ("astropy", "flatlib-ctrad2/flatlib", "vendor"):
        base = reference / directory
        if base.is_dir():
            paths.extend(p for p in base.rglob("*.py") if "__pycache__" not in p.parts)
    return {p.relative_to(reference).as_posix(): sha256(p) for p in sorted(paths)}


def asset_hashes(path):
    if not path or not path.is_dir():
        raise RuntimeError(f"reference Swiss Ephemeris directory unavailable: {path}")
    # Capture the actual runtime directory, including old and future date
    # segments, catalogues and orbital files, before and after execution.
    assets = [p for p in path.iterdir() if p.is_file() and
              (p.suffix.lower() in (".se1", ".txt", ".cat", ".eph"))]
    return {p.name: sha256(p) for p in sorted(assets)}


def git_head(reference):
    return subprocess.check_output(["git", "-C", str(reference), "rev-parse", "HEAD"], text=True).strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", action="store_true", help="inventory original inputs without running reference code")
    parser.add_argument("--group", action="append", choices=GROUPS, help="select a group; repeat as needed (default: all)")
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    selected = list(dict.fromkeys(args.group or GROUPS))
    tasks, fixture_hashes = manifest(selected)
    origins = sum(len(task["origins"]) for task in tasks)
    if args.manifest:
        counts = {g: sum(origin["group"] == g for task in tasks for origin in task["origins"]) for g in selected}
        print(json.dumps({"groups": counts, "fixtureSha256": fixture_hashes,
                          "origins": origins, "uniqueSourceCalls": len(tasks)}, indent=2))
        return
    if args.output is None:
        parser.error("--output is required for recording")
    reference = args.reference.resolve(strict=True)
    output = args.output.resolve()
    if not output.is_relative_to(ROOT.resolve()) or output.is_relative_to(reference) or output.exists():
        raise SystemExit("Output must be new, inside this workspace and outside the reference tree")
    if not output.parent.is_dir():
        raise SystemExit("Output parent directory must already exist")
    head = git_head(reference)
    if head != REFERENCE_HEAD:
        raise SystemExit(f"Reference HEAD changed: {head}; inspect and revise recorder provenance first")

    recorder_hash = sha256(Path(__file__).resolve())
    before_sources = source_hashes(reference)
    sys.dont_write_bytecode = True
    site = args.site.resolve(strict=True)
    sys.path[:0] = [str(site), str(reference / "astropy"), str(reference / "flatlib-ctrad2"), str(reference / "vendor")]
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
        import flatlib.ephem.swe as flat_swe
        from websrv.webchartsrv import WebChartSrv
        from websrv.webastroextrasrv import AstroExtraSrv
    for module in (flat_swe, sys.modules[WebChartSrv.__module__], sys.modules[AstroExtraSrv.__module__]):
        if not Path(module.__file__).resolve().is_relative_to(reference):
            raise RuntimeError(f"unexpected reference import: {module.__file__}")
    candidate = Path(flat_swe._candidateEphePath()).resolve(strict=True)
    before_assets = asset_hashes(candidate)
    chart_server, extra_server = WebChartSrv(), AstroExtraSrv()
    handlers = {"chart12": chart_server.chart12, "chart13": chart_server.chart13,
                "harmonic": extra_server.harmonic, "draconic": extra_server.draconic,
                "relocation": extra_server.relocation, "relative": extra_server.relative}
    started = time.monotonic()
    errors = 0
    created = datetime.now(timezone.utc).isoformat()
    # The complete original source outputs are written incrementally, not held
    # in memory. A source-error body and its traceback are preserved verbatim.
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as stream:
                stream.write('{"schemaVersion":1,"cases":[')
                for index, task in enumerate(tasks):
                    cherry.request.json = copy.deepcopy(task["sourceRequest"])
                    stdout, stderr = io.StringIO(), io.StringIO()
                    try:
                        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                            response = json.loads(handlers[task["method"]]())
                        error = isinstance(response, dict) and ("err" in response or
                                (task["method"] in ("harmonic", "draconic", "relocation") and response.get("chart") is None))
                    except Exception:
                        response = None
                        traceback.print_exc(file=stderr)
                        error = True
                    if error:
                        errors += 1
                    result = {**task, "sourceResponse": response, "sourceError": error,
                              "sourceStdout": stdout.getvalue(), "sourceStderr": stderr.getvalue()}
                    if index:
                        stream.write(",")
                    json.dump(result, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                    print(f"{index + 1}/{len(tasks)} {task['method']} {task['origins'][0]['group']}/{task['origins'][0]['id']} {'ERROR' if error else 'ok'}", flush=True)
                active = Path(flat_swe.SEACTIVE_PATH).resolve() if flat_swe.SEACTIVE_PATH else None
                if active != candidate:
                    raise RuntimeError(f"active Swiss Ephemeris path changed: {candidate} -> {active}")
                if source_hashes(reference) != before_sources or asset_hashes(candidate) != before_assets:
                    raise RuntimeError("reference source or runtime ephemerides changed during recording")
                _, after_fixtures = manifest(selected)
                if (after_fixtures != fixture_hashes or git_head(reference) != head or
                    sha256(Path(__file__).resolve()) != recorder_hash):
                    raise RuntimeError("source revision, recorder or historical fixtures changed during recording")
                imported = {}
                for module in tuple(sys.modules.values()):
                    name = getattr(module, "__file__", None)
                    if not name:
                        continue
                    path = Path(name).resolve()
                    if path.is_relative_to(reference) and path.is_file():
                        relative = path.relative_to(reference).as_posix()
                        imported[relative] = sha256(path)
                metadata = {"createdUtc": created, "source": "unmodified current Python WebChartSrv/AstroExtraSrv; CherryPy transport shim only",
                            "referenceHead": head, "recorderSha256": recorder_hash, "sourceTreeSha256": before_sources,
                            "importedReferenceModuleSha256": imported,
                            "historicalFixtureSha256": fixture_hashes, "selectedGroups": selected,
                            "pythonVersion": sys.version, "pythonExecutable": str(Path(sys.executable).resolve()),
                            "swissephVersion": swisseph.version, "swissephModuleSha256": sha256(Path(swisseph.__file__)),
                            "jsonpickleVersion": jsonpickle.__version__, "jsonpickleModuleSha256": sha256(Path(jsonpickle.__file__)),
                            "ephemerisPath": str(active), "ephemerisMode": flat_swe.SEACTIVE_MODE,
                            "ephemerisSha256": before_assets,
                            "environment": {k: os.environ.get(k) for k in ("HOROSA_SWISSEPH_MODE", "HOROSA_SWISSEPH_PATH", "HOROSA_EPHE_PATH_FASTPATH")},
                            "originCount": origins, "uniqueSourceCalls": len(tasks), "sourceErrorCount": errors,
                            "seconds": round(time.monotonic() - started, 3)}
                stream.write('],"metadata":')
                json.dump(metadata, stream, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                stream.write('}\n')
    print(f"Recorded {len(tasks)} unique calls and {origins} original inputs, {errors} source errors: {output}")
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
