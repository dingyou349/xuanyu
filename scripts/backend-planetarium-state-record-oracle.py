#!/usr/bin/env python3
"""Record the original planetarium state against the full reference catalogs.

Run with Python 3.11 and pyswisseph 2.10.03 installed, for example:
    py -3.11 scripts/backend-planetarium-state-record-oracle.py --reference-root PATH

Only CherryPy's request/decorators and CORS plumbing are replaced; the original
state method, PerChart, Flatlib, Swiss calculations and data files are used.
"""
from __future__ import annotations

import argparse
import contextlib
import copy
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import types


ROOT = Path(__file__).resolve().parents[1]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--python-deps", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "rust/horosa-western/test-data/backend-planetarium-state-original-oracle.json")
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    sys.dont_write_bytecode = True
    paths = [reference / "astropy", reference / "flatlib-ctrad2", reference / "astropy/websrv"]
    if args.python_deps:
        paths.insert(0, args.python_deps.resolve())
    sys.path[:0] = [str(path) for path in paths]
    os.environ["HOROSA_SWISSEPH_PATH"] = str(reference / "flatlib-ctrad2/flatlib/resources/swefiles")

    class ToolDecorator:
        def __call__(self, *args, **kwargs):
            return lambda fn: fn

    http = types.ModuleType("cherrypy")
    http.expose = lambda fn: fn
    http.config = lambda **kwargs: lambda fn: fn
    http.tools = types.SimpleNamespace(json_in=ToolDecorator(), cors=ToolDecorator())
    http.request = types.SimpleNamespace(json={}, method="POST")
    sys.modules["cherrypy"] = http
    import swisseph
    import webplanetariumsrv as original

    original.enable_crossdomain = lambda: None
    base = {"date": "2026/10/17", "time": "12:00:00", "zone": "+08:00", "lat": 39.9, "lon": 116.4}
    cases = [
        ("default_full_catalog", dict(base)),
        ("lightweight_no_catalog_or_layers", dict(base, starLimit=0, includeOverlays=False, includeTraditions=False)),
        ("selected_catalog_and_events", dict(base, starLimit=4, includeRiseSet=True, includeTrails=True, trailDays=3, trailStep=2)),
        ("polar_summer", dict(base, date="2026/06/26", lat="78N13", lon="15E38", zone="+01:00", starLimit=0, includeOverlays=False, includeTraditions=False, includeRiseSet=True)),
        ("polar_winter", dict(base, date="2026/12/26", lat="78N13", lon="15E38", zone="+01:00", starLimit=0, includeOverlays=False, includeTraditions=False, includeRiseSet=True)),
        ("historical_bc", dict(base, date="-0044/03/15", time="05:10:15", ad=-1, starLimit=3)),
        ("forced_tropical_and_real_mansions", dict(base, zodiacal=1, doubingSu28=3, siderealAyanamsa="Lahiri", guolaoZhengSidereal=1, starLimit=3)),
        ("true_nodes", dict(base, westNodeType="true", starLimit=3, includeOverlays=False)),
        ("south_chart", dict(base, date="2000/01/01", time="00:03:14", zone="+10:00", lat=-33.8688, lon=151.2093, southchart=True, starLimit=3)),
        ("only_selected_objects", dict(base, objlists=["Mars", "Venus"], starLimit=0, includeOverlays=False, includeTraditions=False)),
        ("string_object_list", dict(base, objlists="Mars", starLimit=0, includeOverlays=False, includeTraditions=False)),
        ("alternate_house_system", dict(base, hsys=0, date="2024/04/08", time="17:13:40", zone="-05:30", lat=40.7128, lon=-74.006, gpsLat=40.7128, gpsLon=-74.006, name="观测点", starLimit=3)),
    ]
    recorded = []
    for name, request in cases:
        swisseph.close()
        swisseph.set_ephe_path(os.environ["HOROSA_SWISSEPH_PATH"])
        http.request.json = copy.deepcopy(request)
        result = original.PlanetariumSrv().state()
        response = json.loads(result) if isinstance(result, str) else result
        if not isinstance(response, dict) or "err" in response:
            raise RuntimeError(f"reference state failed for {name}: {response}")
        recorded.append({"name": name, "params": request, "expected": response})
        print(f"recorded {name}", flush=True)

    for name, request in [
        ("invalid_object_list", dict(base, objlists=17, starLimit=0, includeOverlays=False, includeTraditions=False)),
        ("invalid_era", dict(base, ad="invalid", starLimit=0, includeOverlays=False, includeTraditions=False)),
        ("invalid_catalog_limit", dict(base, starLimit=None)),
    ]:
        swisseph.close()
        swisseph.set_ephe_path(os.environ["HOROSA_SWISSEPH_PATH"])
        http.request.json = copy.deepcopy(request)
        with contextlib.redirect_stderr(io.StringIO()):
            result = original.PlanetariumSrv().state()
        response = json.loads(result) if isinstance(result, str) else result
        if response != {"err": "planetarium param error"}:
            raise RuntimeError(f"reference did not reject {name}: {response}")
        recorded.append({"name": name, "params": request, "expectedError": response["err"]})
        print(f"recorded {name}", flush=True)

    sources = [
        "astropy/websrv/webplanetariumsrv.py",
        "astropy/astrostudy/perchart.py",
        "astropy/astrostudy/perchart_parts/su28.py",
        "astropy/astrostudy/civil_calendar.py",
        "astropy/resources/bsc5-horosa.json",
        "flatlib-ctrad2/flatlib/resources/swefiles/fixstars.cat",
        "flatlib-ctrad2/flatlib/resources/swefiles/sefstars.txt",
        "flatlib-ctrad2/flatlib/resources/swefiles/sepl_18.se1",
        "flatlib-ctrad2/flatlib/resources/swefiles/semo_18.se1",
        "flatlib-ctrad2/flatlib/resources/swefiles/seplm06.se1",
        "flatlib-ctrad2/flatlib/resources/swefiles/semom06.se1",
        "flatlib-ctrad2/flatlib/datetime.py",
    ]
    artifact = {
        "meta": {
            "reference": "original webplanetariumsrv.PlanetariumSrv.state with framework stubs only",
            "pyswissephVersion": swisseph.version,
            "sha256": {name: sha256(reference / name) for name in sources},
            "volatileFields": ["meta.timingMs.total"],
        },
        "cases": recorded,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(artifact, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {len(recorded)} full reference responses to {args.output}")


if __name__ == "__main__":
    main()
