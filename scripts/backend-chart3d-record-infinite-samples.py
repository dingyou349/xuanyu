"""Record infinite orbitSamples through the unmodified Python Chart3DSrv.

Only CherryPy transport/decorators are shimmed. The old Python and Java
fixtures are read and fingerprinted, never overwritten. Write a new fixture:

  python -B scripts/backend-chart3d-record-infinite-samples.py --output rust/horosa-western/test-data/backend-chart3d-infinite-samples-source.json
"""
from __future__ import annotations

import argparse
import contextlib
import copy
from datetime import datetime, timezone
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import types


ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
REFERENCE_HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"
OLD_FIXTURES = {
    "backend-chart3d-source-oracle.json": "6e9e1a0803a14316a3c3e4c4311d4e48603cc38462d2c53db2e770df0b2afc13",
    "backend-chart3d-java-candidate.json": "80d498a7cb17dc019b32e1587c185479297ca5b11e50effa43cdfbc62a6227e7",
}
DATA = ROOT / "rust/horosa-western/test-data"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def source_hashes(reference: Path) -> dict[str, str]:
    paths = []
    for directory in ("astropy", "flatlib-ctrad2/flatlib"):
        paths.extend(p for p in (reference / directory).rglob("*.py") if "__pycache__" not in p.parts)
    return {p.relative_to(reference).as_posix(): sha256(p) for p in sorted(paths)}


def asset_hashes(directory: Path) -> dict[str, str]:
    if not directory.is_dir():
        raise RuntimeError(f"Swiss Ephemeris directory unavailable: {directory}")
    files = [p for p in directory.iterdir() if p.is_file() and
             p.suffix.lower() in (".se1", ".txt", ".cat", ".eph")]
    if not files:
        raise RuntimeError(f"Swiss Ephemeris directory has no recognized assets: {directory}")
    return {p.name: sha256(p) for p in sorted(files)}


def old_hashes() -> dict[str, str]:
    actual = {name: sha256(DATA / name) for name in OLD_FIXTURES}
    if actual != OLD_FIXTURES:
        raise RuntimeError(f"Historical chart3D fixture changed: {actual}")
    return actual


def git_head(reference: Path) -> str:
    return subprocess.check_output(["git", "-C", str(reference), "rev-parse", "HEAD"], text=True).strip()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    reference = args.reference.resolve(strict=True)
    site = args.site.resolve(strict=True)
    output = args.output.resolve()
    if (not output.is_relative_to(ROOT.resolve()) or output.is_relative_to(reference)
            or output.exists() or not output.parent.is_dir()):
        raise SystemExit("Output must be new, inside the workspace and outside the reference tree")
    head = git_head(reference)
    if head != REFERENCE_HEAD:
        raise SystemExit(f"Reference HEAD changed: {head}")
    before_sources = source_hashes(reference)
    before_old = old_hashes()
    recorder_hash = sha256(Path(__file__).resolve())

    sys.dont_write_bytecode = True
    sys.path[:0] = [str(site), str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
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
        from astrostudy import chart3d
        from websrv.webchart3dsrv import Chart3DSrv
    for module in (flat_swe, chart3d, sys.modules[Chart3DSrv.__module__]):
        if not Path(module.__file__).resolve().is_relative_to(reference):
            raise RuntimeError(f"Unexpected reference import: {module.__file__}")
    active = Path(flat_swe.SEACTIVE_PATH).resolve(strict=True)
    before_assets = asset_hashes(active)
    dependencies = {"swisseph": Path(swisseph.__file__).resolve(),
                    "jsonpickle": Path(jsonpickle.__file__).resolve()}
    dependency_hashes = {name: sha256(path) for name, path in dependencies.items()}
    base = {"date": "2000-01-01", "time": "12:00:00", "zone": "+00:00",
            "lat": "0n00", "lon": "0e00"}
    cases = []
    for name, sample in (("positive-infinity", "Infinity"), ("negative-infinity", "-Infinity")):
        params = {**base, "orbitSamples": sample}
        cherry.request.json = copy.deepcopy(params)
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            response = json.loads(Chart3DSrv().state())
        if not isinstance(response, dict) or "err" in response:
            raise RuntimeError(f"{name}: reference handler did not return a chart: {response}; {stderr.getvalue()}")
        bodies = response.get("bodies")
        orbits = response.get("orbits")
        if (not isinstance(bodies, list) or not bodies or not isinstance(orbits, dict)
                or set(orbits) != {body["id"] for body in bodies}
                or any(value is not None for value in orbits.values())):
            raise RuntimeError(f"{name}: unexpected reference bodies/orbits shape")
        cases.append({"id": name, "params": params, "expected": response,
                      "stdout": stdout.getvalue(), "stderr": stderr.getvalue()})
        print(f"{name}: {len(bodies)} bodies; {len(orbits)} null orbits", flush=True)

    if (git_head(reference) != head or source_hashes(reference) != before_sources
            or old_hashes() != before_old or sha256(Path(__file__).resolve()) != recorder_hash
            or Path(flat_swe.SEACTIVE_PATH).resolve() != active or asset_hashes(active) != before_assets
            or {name: sha256(path) for name, path in dependencies.items()} != dependency_hashes):
        raise RuntimeError("Reference, fixture, recorder, dependency or ephemeris changed during recording")
    imported = {}
    for module in tuple(sys.modules.values()):
        filename = getattr(module, "__file__", None)
        if filename:
            path = Path(filename).resolve()
            if path.is_file() and path.is_relative_to(reference):
                imported[path.relative_to(reference).as_posix()] = sha256(path)
    metadata = {"source": "unmodified Python Chart3DSrv.state; CherryPy transport shim only",
                "createdUtc": datetime.now(timezone.utc).isoformat(), "referenceHead": head,
                "recorderSha256": recorder_hash, "sourceTreeSha256": before_sources,
                "importedReferenceModuleSha256": imported, "historicalFixtureSha256": before_old,
                "pythonVersion": sys.version, "pythonExecutable": str(Path(sys.executable).resolve()),
                "swissephVersion": swisseph.version, "jsonpickleVersion": jsonpickle.__version__,
                "dependencyPaths": {name: str(path) for name, path in dependencies.items()},
                "dependencySha256": dependency_hashes, "ephemerisPath": str(active),
                "ephemerisMode": flat_swe.SEACTIVE_MODE, "ephemerisSha256": before_assets,
                "environment": {key: os.environ.get(key) for key in
                                ("SE_EPHE_PATH", "HOROSA_SWISSEPH_PATH", "HOROSA_SWISSEPH_MODE",
                                 "HOROSA_SWISSEPH_JPL_FILE", "HOROSA_EPHE_PATH_FASTPATH")},
                "caseCount": len(cases)}
    # Exclusive creation prevents overwriting either historical or current data,
    # including if the output appeared after the initial existence check.
    with output.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump({"metadata": metadata, "cases": cases}, stream, ensure_ascii=False,
                  separators=(",", ":"), allow_nan=False)
        stream.write("\n")
    print(f"Recorded {len(cases)} source charts to {output}")


if __name__ == "__main__":
    main()
