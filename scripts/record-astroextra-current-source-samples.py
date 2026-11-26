"""Capture current-reference values for the AstroExtra oracle audit.

Runs unmodified reference Python source, never the Rust implementation. The
small default sample calls full analyze_chart and selected ephemeris functions.
--all calls full analyze_chart / build_ephemeris for every existing fixture
input and retains complete outputs. The output must be new and outside the
read-only source tree; the original oracle is never modified.
"""
from __future__ import annotations

import argparse
import contextlib
from datetime import datetime, timezone
import hashlib
import io
import json
import math
from pathlib import Path
import sys
import time

sys.dont_write_bytecode = True

SOURCES = (
    "astropy/astrostudy/astroextra.py",
    "astropy/astrostudy/astroextra_parts/analysis.py",
    "astropy/astrostudy/astroextra_parts/common.py",
    "astropy/astrostudy/astroextra_parts/ephemeris.py",
    "astropy/astrostudy/civil_calendar.py",
    "astropy/astrostudy/perchart.py",
    "astropy/astrostudy/perchart_parts/lots.py",
    "flatlib-ctrad2/flatlib/tools/arabicparts.py",
    "flatlib-ctrad2/flatlib/chart.py",
    "flatlib-ctrad2/flatlib/ephem/swe.py",
)


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def transport(value):
    """Match the old recorder's nine-decimal JSON transport, not Rust output."""
    if isinstance(value, float):
        return round(value, 9) if math.isfinite(value) else None
    if isinstance(value, dict):
        return {str(key): transport(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [transport(item) for item in value]
    if isinstance(value, (str, int, bool)) or value is None:
        return value
    raise TypeError(f"non-JSON reference result: {type(value).__name__}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--all", action="store_true", help="record every old input with complete current-source output")
    args = parser.parse_args()
    reference = args.reference_root.resolve(strict=True)
    output = args.output.resolve()
    if output.is_relative_to(reference) or output.exists():
        raise SystemExit("Output must be new and outside the read-only reference tree")
    if not output.parent.is_dir():
        raise SystemExit("Output parent directory must already exist")
    sources = {path: sha256(reference / path) for path in SOURCES}
    repo = Path(__file__).resolve().parent.parent
    old_fixture = repo / "web/src-tauri/test-data/astroextra-original-source-oracle.json"
    old_bytes = old_fixture.read_bytes()
    old_fixture_sha = hashlib.sha256(old_bytes).hexdigest()
    old = json.loads(old_bytes.decode("utf-8"))

    sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
    with contextlib.redirect_stdout(io.StringIO()):
        import swisseph
        import flatlib
        import flatlib.ephem.swe as flat_swe
        from astrostudy import astroextra
    for module in (flatlib, astroextra):
        if not Path(module.__file__).resolve().is_relative_to(reference):
            raise RuntimeError(f"Imported unexpected reference module: {module.__file__}")

    started = time.monotonic()
    analysis = []
    # Same archived inputs, including day/night, sidereal/topocentric and south.
    analysis_indices = range(len(old["analysis"]["cases"])) if args.all else (0, 9, 17, 18, 108, 180)
    for index in analysis_indices:
        case = old["analysis"]["cases"][index]
        with contextlib.redirect_stdout(io.StringIO()):
            result = astroextra.analyze_chart(dict(case["input"]))
        lots = result["extraLots"]
        if not isinstance(lots, list) or not any(row.get("id") == "Pars Eros" for row in lots):
            raise RuntimeError(f"missing Eros in analysis case {index}")
        analysis.append({"index": index, "variant": case["variant"], "input": case["input"],
                         **({"data": transport(result)} if args.all else {"extraLots": lots})})
        print(f"analysis {index} {case['variant']}", flush=True)

    ephemeris = []
    for case in old["ephemeris"]["cases"]:
        if not args.all and case["variant"] not in ("range2m", "eclipseSyzygy", "dailyTruncated400d", "southHighLatitude"):
            continue
        data = case["input"]
        if args.all:
            with contextlib.redirect_stdout(io.StringIO()):
                full = astroextra.build_ephemeris(dict(data))
            ephemeris.append({"variant": case["variant"], "input": data, "data": transport(full)})
            print(f"ephemeris {case['variant']}", flush=True)
            continue
        params = astroextra.base_params(data)
        zone = params.get("zone", "+00:00")
        start = astroextra.Datetime(data.get("startDate") or data.get("date"), data.get("startTime", "00:00:00"), zone).jd
        end = astroextra.Datetime(data.get("endDate") or data.get("startDate") or data.get("date"), data.get("endTime", "23:59:59"), zone).jd
        end = min(max(end, start + 1), start + 732)
        planets = data.get("planets") or astroextra.DEFAULT_EVENT_PLANETS
        with contextlib.redirect_stdout(io.StringIO()):
            if case["variant"] == "southHighLatitude":
                result = {"riseSet": astroextra.calc_rise_set(start, params, planets)}
            else:
                result = {"stations": astroextra.calc_stations(start, end, zone, planets)}
        ephemeris.append({"variant": case["variant"], "input": data, "startJd": start, "endJd": end, **result})
        print(f"ephemeris {case['variant']}", flush=True)

    active_path = Path(flat_swe.SEACTIVE_PATH).resolve() if flat_swe.SEACTIVE_PATH else None
    ephe_hashes = {}
    if active_path and active_path.is_dir():
        for name in ("sepl_18.se1", "semo_18.se1", "seas_18.se1", "sefstars.txt"):
            candidate = active_path / name
            if candidate.is_file():
                ephe_hashes[name] = sha256(candidate)
    module_path = Path(swisseph.__file__).resolve()
    if sha256(old_fixture) != old_fixture_sha:
        raise RuntimeError("old fixture changed during source recording")
    if {path: sha256(reference / path) for path in SOURCES} != sources:
        raise RuntimeError("reference source changed during recording")
    result = {
        "createdUtc": datetime.now(timezone.utc).isoformat(),
        "source": "unmodified current reference Python functions; no Rust outputs",
        "referenceRoot": str(reference),
        "sourceHashes": sources,
        "oldFixtureSha256": old_fixture_sha,
        "oldEngineSha256": old["engine"]["sha256"],
        "python": sys.version,
        "pythonExecutable": str(Path(sys.executable).resolve()),
        "swissephVersion": swisseph.version,
        "swissephModule": str(module_path),
        "swissephModuleSha256": sha256(module_path),
        "ephemerisPath": str(active_path) if active_path else None,
        "ephemerisHashes": ephe_hashes,
        "analysis": analysis,
        "ephemeris": ephemeris,
        "seconds": round(time.monotonic() - started, 3),
    }
    if args.all:
        result["engine"] = {
            "source": "astropy/astrostudy/astroextra.py and astroextra_parts/*",
            "sha256": sources["astropy/astrostudy/astroextra.py"],
            "module": "astrostudy.astroextra",
            "entry": "analyze_chart(params) / build_ephemeris(params)",
        }
        result["roundDigits"] = 9
        result["analysis"] = {"caseRule": old["analysis"]["caseRule"], "caseCount": len(analysis), "cases": analysis}
        result["ephemeris"] = {"caseRule": old["ephemeris"]["caseRule"], "caseCount": len(ephemeris), "cases": ephemeris}
    with output.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(result, stream, ensure_ascii=False, indent=None if args.all else 2, allow_nan=False)
        stream.write("\n")
    print(f"Recorded {len(analysis)} analysis and {len(ephemeris)} ephemeris source cases: {output}")


if __name__ == "__main__":
    main()
