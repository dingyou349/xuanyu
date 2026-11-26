"""Record complete current India Python service responses for physical-frame branches.

Run only in the main agent's serial source schedule, with the bundled Python.
The responses are from the Python service handler; no Java/BFF adaptation or
native output is mixed into this independent reference. All inputs are synthetic.
"""
from __future__ import annotations

import contextlib
import copy
import datetime as clock_module
from datetime import datetime as RealDatetime, timezone
import gzip
import hashlib
import io
import json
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
OUTPUT = ROOT / "rust/horosa-india/test-data/india-physical-current-source.json.gz"
HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    reference, site, ephe = (path.resolve(strict=True) for path in (REFERENCE, SITE, EPHE))
    if OUTPUT.exists():
        raise SystemExit(f"Refusing to overwrite existing fixture: {OUTPUT}")
    head = subprocess.run(["git", "-C", str(reference), "rev-parse", "HEAD"],
                          capture_output=True, text=True, check=True).stdout.strip()
    if head != HEAD:
        raise SystemExit(f"Unexpected reference HEAD: {head}")
    tracked = subprocess.run(["git", "-C", str(reference), "status", "--porcelain", "--untracked-files=no", "--", "."],
                             capture_output=True, text=True, encoding="utf-8", check=True).stdout.strip()
    base = {"date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "ad": 1}
    cases = [
        ("whole-lahiri-d1", {}),
        ("equal-lahiri-d1", {"indiaHsys": 5}),
        ("placidus-lahiri-d1", {"indiaHsys": 3}),
        ("whole-lahiri-d9", {"chartnum": 9}),
        ("equal-lahiri-d9", {"indiaHsys": 5, "chartnum": 9}),
        ("whole-raman-d1", {"indiaAyanamsa": "raman"}),
        ("whole-krishnamurti-d1", {"indiaAyanamsa": "krishnamurti"}),
        ("whole-true-node", {"nodeType": "true"}),
        ("near-sunrise-before", {"time": "07:34:00"}),
        ("near-sunrise-after", {"time": "07:39:00"}),
        ("near-sunset-before", {"time": "16:57:00"}),
        ("near-sunset-after", {"time": "17:02:00"}),
    ]

    os.environ.update(HOROSA_SWISSEPH_PATH=str(ephe), HOROSA_SWISSEPH_MODE="SWIEPH",
                      HOROSA_EPHE_PATH_FASTPATH="0", HOROSA_STARTUP_LEDGER="0",
                      HOROSA_PY_CHART_TIMING="0")
    os.environ.pop("HOROSA_SWISSEPH_JPL_FILE", None)
    sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2"),
                    str(reference / "vendor"), str(site)]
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
        from websrv.webindiasrv import IndiaAstroSrv
    if not Path(flatlib.__file__).resolve().is_relative_to(reference):
        raise SystemExit("flatlib was not imported from the requested reference")
    if not Path(swisseph.__file__).resolve().is_relative_to(site) or swisseph.version != "2.10.03":
        raise SystemExit("Unexpected Swiss module or version")

    class FrozenDatetime(RealDatetime):
        @classmethod
        def now(cls, tz=None):
            if tz is not None:
                raise RuntimeError("Unexpected timezone-aware India clock")
            return RealDatetime(2026, 10, 23)

    responses = []
    handler = IndiaAstroSrv().chart
    for name, overrides in cases:
        request = {**base, **overrides}
        cherry.request.json = copy.deepcopy(request)
        swe.setPath(str(ephe))
        original_datetime = clock_module.datetime
        original_jyotish_datetime = jyotish_engine.datetime
        original_dasha_now = source_dashas.now_at_zone
        clock_module.datetime = FrozenDatetime
        jyotish_engine.datetime = FrozenDatetime
        source_dashas.now_at_zone = lambda _offset: RealDatetime(2026, 10, 23)
        output = io.StringIO()
        try:
            with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
                result = json.loads(handler())
        finally:
            clock_module.datetime = original_datetime
            jyotish_engine.datetime = original_jyotish_datetime
            source_dashas.now_at_zone = original_dasha_now
        if not isinstance(result, dict) or "err" in result or not {"chart", "params", "jyotish"} <= result.keys():
            raise SystemExit(f"Source failed for {name}: {result}; {output.getvalue()[-6000:]}")
        responses.append({"id": name, "request": request, "response": result})
        print(f"{name}: ok", flush=True)

    modules = {}
    for module in list(sys.modules.values()):
        path = getattr(module, "__file__", None)
        if path:
            path = Path(path).resolve()
            if path.is_file() and path.is_relative_to(reference) and path.suffix in (".py", ".pyd"):
                modules[str(path.relative_to(reference)).replace("\\", "/")] = digest(path)
    result = {"schemaVersion": 1,
              "source": "Current IndiaAstroSrv.chart Python handler; CherryPy transport shim; complete response",
              "referenceRoot": str(reference), "git": {"head": head, "trackedChangesUnderReference": tracked},
              "recorderSha256": digest(Path(__file__).resolve()),
              "importedReferenceModuleHashes": modules,
              "pythonExecutable": str(Path(sys.executable).resolve()),
              "swissephVersion": swisseph.version, "swissephModuleSha256": digest(Path(swisseph.__file__)),
              "jsonpickleVersion": jsonpickle.__version__, "jsonpickleModuleSha256": digest(Path(jsonpickle.__file__)),
              "ephemerisFilesSha256": {p.name: digest(p) for p in sorted(ephe.iterdir())
                                       if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat")},
              "clockBasis": "2026-10-23T00:00:00 service datetime and dashas.now_at_zone",
              "createdUtc": RealDatetime.now(timezone.utc).isoformat(), "cases": responses}
    raw = (json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")
    with OUTPUT.open("xb") as target:
        with gzip.GzipFile(filename="", mode="wb", fileobj=target, mtime=0) as compressed:
            compressed.write(raw)
    print(f"Recorded {len(responses)} complete Python source responses to {OUTPUT}")


if __name__ == "__main__":
    main()
