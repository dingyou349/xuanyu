"""Record current PerChart results for the 36 existing Guolao fixture inputs.

This diagnostic calls the same Python PerChart construction and getChartObj
sequence as generate-guolao-chart-input-v3132.py. It reads the existing inputs
verbatim, records the full source chart and the historical comparison fields,
and never writes the old fixture or the reference tree. It is a Python source
observation, not an installed Java controller or Rust result. Run only in the
main agent's serial reference-computation queue.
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

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
EPHE = ROOT / "web/src-tauri/resources/ephe"
OLD = ROOT / "rust/horosa-contract/test-data/guolao-chart-input-v3132.json"


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def git_info(reference: Path) -> dict:
    def query(*args):
        return subprocess.run(["git", "-C", str(reference), *args], capture_output=True,
                              text=True, encoding="utf-8", check=True).stdout.strip()
    try:
        return {"head": query("rev-parse", "HEAD"),
                "toplevel": query("rev-parse", "--show-toplevel"),
                "trackedChangesUnderReference": query("status", "--porcelain", "--untracked-files=no", "--", ".")}
    except (OSError, subprocess.CalledProcessError) as exc:
        return {"error": str(exc)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference-root", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--ephe-path", type=Path, default=EPHE)
    parser.add_argument("--fastpath", choices=("0", "1"), default="0")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    root = ROOT.resolve(strict=True)
    reference = args.reference_root.resolve(strict=True)
    site = args.site.resolve(strict=True)
    ephe = args.ephe_path.resolve(strict=True)
    output = args.output.resolve()
    if (not output.is_relative_to(root) or output.is_relative_to(root / ".data")
            or output.is_relative_to(reference) or output.exists() or not output.parent.is_dir()
            or output.suffixes[-2:] != [".json", ".gz"]):
        raise SystemExit("Output must be a new .json.gz file inside the workspace, outside .data and the reference")

    with OLD.open("r", encoding="utf-8") as stream:
        old = json.load(stream)
    cases = old["cases"]
    ids = [case["id"] for case in cases]
    if len(cases) != 36 or len(set(ids)) != 36 or any(not isinstance(case["params"], dict) for case in cases):
        raise SystemExit("Historical fixture does not contain 36 uniquely identified parameter objects")

    # Match current-source audits: deterministic configured Swiss files, with
    # no startup ledger or inherited JPL selection. This configuration is
    # recorded below and is not a claim about the old fixture's runtime.
    os.environ["HOROSA_SWISSEPH_PATH"] = str(ephe)
    os.environ["HOROSA_SWISSEPH_MODE"] = "SWIEPH"
    os.environ["HOROSA_EPHE_PATH_FASTPATH"] = args.fastpath
    os.environ["HOROSA_STARTUP_LEDGER"] = "0"
    os.environ["HOROSA_PY_CHART_TIMING"] = "0"
    os.environ.pop("HOROSA_SWISSEPH_JPL_FILE", None)
    sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2"),
                    str(reference / "vendor"), str(site)]
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        import flatlib
        import jsonpickle
        import swisseph
        from flatlib.ephem import swe
        from astrostudy import astroextra, perchart
    if not Path(flatlib.__file__).resolve().is_relative_to(reference):
        raise SystemExit("flatlib was not imported from the requested reference")
    if not Path(perchart.__file__).resolve().is_relative_to(reference):
        raise SystemExit("PerChart was not imported from the requested reference")
    if not Path(swisseph.__file__).resolve().is_relative_to(site):
        raise SystemExit("swisseph was not imported from the requested site directory")
    if swisseph.version != "2.10.03":
        raise SystemExit(f"Unexpected Swiss version {swisseph.version}")

    observations = []
    for case in cases:
        request = copy.deepcopy(case["params"])
        captured = io.StringIO()
        try:
            with contextlib.redirect_stdout(captured), contextlib.redirect_stderr(captured):
                swe.setPath(str(ephe))
                normalized = astroextra.base_params(copy.deepcopy(request))
                pc = perchart.PerChart(copy.deepcopy(normalized))
                chart = pc.getChartObj()
                sun = next(obj for obj in chart["objects"] if obj.id == "Sun")
                legacy_fields = {
                    "displayCoord": chart["displayCoord"],
                    "sun": {key: getattr(sun, key) for key in ("lon", "ra")},
                    "sunRiseTime": pc.getSunRiseTime()["timeStr"],
                    "stars": [{"name": star.name, "ra": star.ra, "lon": star.lon}
                              for star in chart["fixedStarSu28"]],
                    "objects": [{"id": obj.id, "su28": getattr(obj, "su28", None)}
                                for obj in chart["objects"]],
                    "doubingSigns": chart["signsRaDoubingSu28"],
                }
                # Match the reference's transport serializer while retaining
                # a full chart for diagnosing differences outside old fields.
                serialized_chart = json.loads(jsonpickle.encode(chart, unpicklable=False))
                serialized_fields = json.loads(jsonpickle.encode(legacy_fields, unpicklable=False))
            observation = {"id": case["id"], "params": request, "sourceParams": normalized,
                           "ok": True, "legacyFields": serialized_fields, "sourceChart": serialized_chart}
        except Exception as exc:
            observation = {"id": case["id"], "params": request, "ok": False,
                           "errorType": type(exc).__name__, "error": str(exc),
                           "traceback": traceback.format_exc(), "diagnostic": captured.getvalue()[-6000:]}
        observations.append(observation)
        print(f"{case['id']}: {'ok' if observation['ok'] else 'error'}", flush=True)

    imported = {}
    for module in list(sys.modules.values()):
        path = getattr(module, "__file__", None)
        if path:
            path = Path(path).resolve()
            if path.is_file() and path.is_relative_to(reference) and path.suffix in (".py", ".pyd"):
                imported[str(path.relative_to(reference)).replace("\\", "/")] = digest(path)
    ephe_hashes = {p.name: digest(p) for p in sorted(ephe.iterdir())
                   if p.is_file() and p.suffix.lower() in (".se1", ".txt", ".cat")}
    result = {"createdUtc": datetime.now(timezone.utc).isoformat(),
              "source": "Current reference Python PerChart via astroextra.base_params and getChartObj",
              "scope": "Python PerChart only; no Java controller, BFF or Rust output",
              "ephemerisFastpath": args.fastpath,
              "referenceRoot": str(reference), "git": git_info(reference),
              "oldFixture": str(OLD.relative_to(root)).replace("\\", "/"),
              "oldFixtureSha256": digest(OLD), "oldFixtureReference": old.get("reference"),
              "oldRecorderSha256": digest(root / "scripts/ai-oracle/generate-guolao-chart-input-v3132.py"),
              "recorderSha256": digest(Path(__file__).resolve()),
              "importedReferenceModuleHashes": imported,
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
