"""Record current Python responses for the 24 historical real-geomancy inputs.

This diagnostic runs the unmodified GeomancySrv.reading and real Swiss
Ephemeris, replacing only the CherryPy transport objects. It reconstructs
the exact synthetic request shapes from collect-geomancy-real-v3132.mjs and
records complete source envelopes, not a projection or a Rust result.

Use only in the main agent's serial source-computation schedule, e.g.:
  <bundled-python> -B -X utf8 scripts/audit/record-geomancy-real-current-source.py --output .scratch/backend-technique-completion/geomancy-real-current-source.json.gz
The existing fixture is fingerprinted and never changed. The output must be a
new file in this workspace outside .data; exclusive creation rejects reuse.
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
import math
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
FIXTURE = ROOT / "rust/horosa-contract/test-data/geomancy-real-v3132.json"
FIXTURE_SHA256 = "5f0f1ec7af4976d77a52e653f2b0f073c8542a963e374940f9bb82e8f2418ab5"
HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def source_hashes(reference: Path) -> dict[str, str]:
    paths = list((reference / "astropy/astrostudy/geomancy").rglob("*.py"))
    paths += list((reference / "astropy/astrostudy/geomancy/data").glob("*.json"))
    paths += [reference / item for item in (
        "astropy/websrv/webgeomancysrv.py", "astropy/websrv/helper.py",
        "astropy/websrv/horosa_engine_common.py", "astropy/astrostudy/civil_calendar.py",
    )]
    return {p.relative_to(reference).as_posix(): digest(p) for p in sorted(paths)}


def asset_hashes(ephe: Path) -> dict[str, str]:
    paths = [p for p in ephe.iterdir() if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat", ".eph")]
    if not paths:
        raise RuntimeError("Swiss Ephemeris assets are missing")
    return {p.name: digest(p) for p in sorted(paths)}


def direction(value: float, latitude: bool) -> str:
    # Historical collector uses the same rounded degree-minute strings the
    # application sends. Its 24 values are exact multiples of one arcminute.
    minutes = math.floor(abs(float(value)) * 60.0 + 0.5)
    mark = ("s" if value < 0 else "n") if latitude else ("w" if value < 0 else "e")
    return f"{minutes // 60}{mark}{minutes % 60:02d}"


def requests() -> list[dict]:
    actual = digest(FIXTURE)
    if actual != FIXTURE_SHA256:
        raise RuntimeError(f"Historical fixture changed: {actual}")
    old = json.loads(FIXTURE.read_text(encoding="utf-8"))
    cases = old["cases"]
    if len(cases) != 24 or len({case["id"] for case in cases}) != 24:
        raise RuntimeError("Historical case identities/count changed")
    calls = []
    for index, case in enumerate(cases):
        params, options = case["params"], case["options"]
        if options.get("castMethod") != "manual" or not isinstance(options.get("seed"), int):
            raise RuntimeError(f"{case['id']}: nondeterministic historical input")
        date = params["date"]
        source_request = {
            "date": date[1:] if date.startswith("-") else date,
            "time": params["time"], "zone": params["zone"],
            "lat": direction(params["latitude"], True), "lon": direction(params["longitude"], False),
            "ad": -1 if date.startswith("-") else 1, "gender": True,
            "hsys": 0, "zodiacal": 0, "question": "audit", **options,
        }
        calls.append({"index": index, "id": case["id"], "legacyParams": params,
                      "legacyOptions": options, "sourceRequest": source_request})
    return calls


def git(reference: Path, *args: str) -> str:
    return subprocess.run(["git", "-C", str(reference), *args], check=True,
                          capture_output=True, text=True, encoding="utf-8").stdout.strip()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--ephe", type=Path, help="Swiss assets (default: reference flatlib swefiles)")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    root, reference = ROOT.resolve(), args.reference.resolve(strict=True)
    site = args.site.resolve(strict=True)
    ephe = (args.ephe or reference / "flatlib-ctrad2/flatlib/resources/swefiles").resolve(strict=True)
    output = args.output.resolve()
    if (not output.is_relative_to(root) or output.is_relative_to(root / ".data")
            or output.is_relative_to(reference) or not output.parent.is_dir() or output.exists()):
        raise SystemExit("Output must be new, in this workspace outside .data and the reference")
    if not output.name.endswith(".json.gz"):
        raise SystemExit("Output must end in .json.gz")
    head = git(reference, "rev-parse", "HEAD")
    if head != HEAD:
        raise SystemExit(f"Reference HEAD changed: {head}")
    tracked_changes = git(reference, "status", "--porcelain", "--untracked-files=no", "--", ".")
    source_before, asset_before = source_hashes(reference), asset_hashes(ephe)
    recorder_sha = digest(Path(__file__).resolve())
    old_collector_sha = digest(ROOT / "scripts/audit/collect-geomancy-real-v3132.mjs")
    calls = requests()

    os.environ["HOROSA_SWISSEPH_PATH"] = str(ephe)
    os.environ["HOROSA_SWISSEPH_MODE"] = "SWIEPH"
    os.environ["HOROSA_EPHE_PATH_FASTPATH"] = "0"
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
        from websrv.webgeomancysrv import GeomancySrv
    handler_module = Path(sys.modules[GeomancySrv.__module__].__file__).resolve()
    swiss_module = Path(swisseph.__file__).resolve()
    if not handler_module.is_relative_to(reference) or not swiss_module.is_relative_to(site) or swisseph.version != "2.10.03":
        raise RuntimeError("Unexpected source handler or Swiss module")

    handler = GeomancySrv().reading
    responses = []
    for case in calls:
        swisseph.close()
        swisseph.set_ephe_path(str(ephe))
        cherry.request.json = copy.deepcopy(case["sourceRequest"])
        stdout, stderr = io.StringIO(), io.StringIO()
        try:
            with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                response = json.loads(handler())
            error = not isinstance(response, dict) or response.get("ResultCode") != 0 or not isinstance(response.get("Result", {}).get("reading"), dict)
        except Exception:
            response, error = None, True
            traceback.print_exc(file=stderr)
        responses.append({**case, "sourceResponse": response, "sourceError": error,
                          "sourceStdout": stdout.getvalue(), "sourceStderr": stderr.getvalue()})
        print(f"{case['index'] + 1}/24 {case['id']}: {'ERROR' if error else 'ok'}", flush=True)

    if (source_hashes(reference) != source_before or asset_hashes(ephe) != asset_before
            or digest(FIXTURE) != FIXTURE_SHA256 or digest(Path(__file__).resolve()) != recorder_sha
            or digest(ROOT / "scripts/audit/collect-geomancy-real-v3132.mjs") != old_collector_sha
            or git(reference, "rev-parse", "HEAD") != head):
        raise RuntimeError("Reference source, assets, fixture or recorder changed during capture")
    imported = {}
    for module in tuple(sys.modules.values()):
        name = getattr(module, "__file__", None)
        if name:
            path = Path(name).resolve()
            if path.is_relative_to(reference) and path.is_file():
                imported[path.relative_to(reference).as_posix()] = digest(path)
    errors = sum(case["sourceError"] for case in responses)
    metadata = {
        "createdUtc": datetime.now(timezone.utc).isoformat(),
        "source": "unmodified current Python GeomancySrv.reading; CherryPy transport shim only",
        "referenceHead": head, "trackedChangesUnderReference": tracked_changes,
        "recorderSha256": recorder_sha, "historicalCollectorSha256": old_collector_sha,
        "historicalFixtureSha256": FIXTURE_SHA256, "sourceSha256": source_before,
        "importedReferenceModuleSha256": imported, "pythonVersion": sys.version,
        "pythonExecutable": str(Path(sys.executable).resolve()),
        "swissephVersion": swisseph.version, "swissephModuleSha256": digest(swiss_module),
        "jsonpickleVersion": jsonpickle.__version__, "jsonpickleModuleSha256": digest(Path(jsonpickle.__file__)),
        "ephemerisPath": str(ephe), "ephemerisSha256": asset_before,
        "caseCount": len(responses), "sourceErrorCount": errors,
    }
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as compressed:
            with io.TextIOWrapper(compressed, encoding="utf-8", newline="\n") as stream:
                json.dump({"metadata": metadata, "cases": responses}, stream, ensure_ascii=False,
                          separators=(",", ":"), allow_nan=False)
                stream.write("\n")
    print(f"Recorded {len(responses)} original inputs; {errors} source errors: {output}")
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
