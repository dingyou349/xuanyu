"""Record raw Python WebCalcSrv requests, responses and parameter errors.

This invokes the current reference handlers directly, with only CherryPy's
transport replaced. No Java-controller normalization or Rust output is used.
Write to a new workspace file; never replace the historical Java fixture.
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
import traceback
import types


ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
REFERENCE_HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"
SOURCE_FILES = ("astropy/websrv/webcalc.py", "astropy/websrv/helper.py",
                "flatlib-ctrad2/flatlib/const.py", "flatlib-ctrad2/flatlib/utils.py")


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def source_hashes(reference):
    return {name: sha256(reference / name) for name in SOURCE_FILES}


def git_head(reference):
    return subprocess.check_output(["git", "-C", str(reference), "rev-parse", "HEAD"],
                                   text=True).strip()


def requests():
    base = {"jdn": 2451545.0, "lat": 39.9, "lon": 116.4, "height": 0,
            "temp": 20, "press": 1000, "coordType": 0, "coordLat": 12, "coordLon": 120}
    cotrans = {"lon": 120, "lat": 12}
    without = lambda obj, key: {k: v for k, v in obj.items() if k != key}
    return [
        ("cotrans", "negative-integer-type", {**cotrans, "type": -1}),
        ("cotrans", "negative-float-type", {**cotrans, "type": -1.0}),
        ("cotrans", "positive-integer-type", {**cotrans, "type": 1}),
        ("cotrans", "negative-string-type", {**cotrans, "type": "-1"}),
        ("cotrans", "fractional-type", {**cotrans, "type": -1.9}),
        ("cotrans", "null-type", {**cotrans, "type": None}),
        ("cotrans", "empty-array-type", {**cotrans, "type": []}),
        ("cotrans", "missing-type", cotrans),
        ("cotrans", "string-longitude", {**cotrans, "lon": "120", "type": -1}),
        ("cotrans", "boolean-coordinates", {"lon": True, "lat": False, "type": -1}),
        ("azimuth", "ecliptic-integer", base),
        ("azimuth", "equatorial-integer", {**base, "coordType": 1}),
        ("azimuth", "boolean-type", {**base, "coordType": True}),
        ("azimuth", "float-type", {**base, "coordType": 0.0}),
        ("azimuth", "string-type", {**base, "coordType": "1"}),
        ("azimuth", "missing-type", without(base, "coordType")),
        ("azimuth", "integer-type-overflow", {**base, "coordType": 4294967296}),
        ("azimuth", "string-julian-day", {**base, "jdn": "2451545.0"}),
        ("azimuth", "boolean-longitude", {**base, "lon": True}),
        ("azimuth", "missing-pressure", without(base, "press")),
    ]


def main():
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
    before = source_hashes(reference)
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
        from websrv.webcalc import WebCalcSrv
    if not Path(sys.modules[WebCalcSrv.__module__].__file__).resolve().is_relative_to(reference):
        raise RuntimeError("WebCalcSrv did not load from the reference checkout")
    swiss_path = Path(swisseph.__file__).resolve()
    pickle_path = Path(jsonpickle.__file__).resolve()
    swiss_hash = sha256(swiss_path)
    pickle_hash = sha256(pickle_path)
    server = WebCalcSrv()
    recorded = []
    unexpected = 0
    for kind, name, request in requests():
        cherry.request.json = copy.deepcopy(request)
        stdout, stderr = io.StringIO(), io.StringIO()
        try:
            with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                encoded = getattr(server, kind)()
            response = json.loads(encoded)
            thrown = None
        except Exception:
            response = None
            thrown = traceback.format_exc()
            unexpected += 1
        recorded.append({"kind": kind, "name": name, "request": request,
                         "expected": response, "stdout": stdout.getvalue(),
                         "stderr": stderr.getvalue(), "unhandledException": thrown})
        print(f"{name}: {'unhandled' if thrown else 'error body' if isinstance(response, dict) and 'err' in response else 'success'}")
    if (git_head(reference) != head or source_hashes(reference) != before
            or sha256(Path(__file__).resolve()) != recorder_hash
            or sha256(swiss_path) != swiss_hash or sha256(pickle_path) != pickle_hash):
        raise RuntimeError("Source revision, recorder or dependency changed while recording")
    metadata = {"source": "current unmodified Python WebCalcSrv; CherryPy transport shim only; raw requests",
                "createdUtc": datetime.now(timezone.utc).isoformat(), "referenceHead": head,
                "sourceSha256": before, "recorderSha256": recorder_hash,
                "pythonVersion": sys.version, "pythonExecutable": str(Path(sys.executable).resolve()),
                "swissephVersion": swisseph.version, "swissephModule": str(swiss_path),
                "swissephModuleSha256": swiss_hash, "jsonpickleVersion": jsonpickle.__version__,
                "jsonpickleModuleSha256": pickle_hash, "workingDirectory": str(Path.cwd().resolve()),
                "environment": {key: os.environ.get(key) for key in
                                ("SE_EPHE_PATH", "HOROSA_SWISSEPH_PATH", "HOROSA_SWISSEPH_MODE")},
                "caseCount": len(recorded), "unhandledExceptions": unexpected}
    with output.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump({"metadata": metadata, "cases": recorded}, stream, ensure_ascii=False,
                  indent=2, allow_nan=False)
        stream.write("\n")
    print(f"Recorded {len(recorded)} raw requests with {unexpected} unhandled exceptions to {output}")
    if unexpected:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
