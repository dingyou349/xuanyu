"""Record the original Python Ashtakoota implementation, without a server.

Usage: python -B scripts/backend-ashtakoota-record-oracle.py REFERENCE_ROOT OUTPUT.gz
The Python environment must provide the reference's Swiss Ephemeris bindings.
The resulting fixture contains synthetic inputs only and records source hashes.
"""
from __future__ import annotations

import contextlib
import gzip
import hashlib
import io
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True

if len(sys.argv) != 3:
    raise SystemExit("usage: backend-ashtakoota-record-oracle.py REFERENCE_ROOT OUTPUT.gz")
source = Path(sys.argv[1]).resolve(strict=True)
output = Path(sys.argv[2])
if output.exists():
    raise SystemExit(f"refusing to overwrite existing oracle: {output}")
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]

with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.india.extra_tables import ashtakoota, build_ashtakoota
    from astrostudy.india.india_chart_kernel import INDIA_AYANAMSA_MODES

source_files = [
    "astropy/astrostudy/india/extra_tables.py",
    "astropy/astrostudy/india/primitives.py",
    "astropy/astrostudy/india/india_chart_kernel.py",
    "astropy/websrv/webastroextrasrv.py",
]
hashes = {name: hashlib.sha256((source / name).read_bytes()).hexdigest() for name in source_files}

# All four padas, in both roles, exercise each traditional and classic row and
# both Nadi/Bhakoot cancellation lists. Record the complete source response.
positions = [(i + 0.5) * 360.0 / 108.0 for i in range(108)]
matrix = [ashtakoota(groom, bride) for groom in positions for bride in positions]

# Values on and immediately either side of every 27-mansion boundary, plus
# zero-wrap and 30-degree sign boundaries. The source uses an index epsilon.
boundary_values = []
for i in range(28):
    center = i * 360.0 / 27.0
    boundary_values.extend(center + delta for delta in (-1e-6, -1e-10, 0.0, 1e-10, 1e-6))
for i in range(13):
    center = i * 30.0
    boundary_values.extend(center + delta for delta in (-1e-7, 0.0, 1e-7))
boundary_values.extend([-721.0, -360.0, -1.0, 0.0, 360.0, 721.0])
companions = [3.25, 91.75, 203.5, 358.0]
boundaries = [{"longitude": lon, "companion": partner,
               "expected": ashtakoota(lon, partner),
               "reverse": ashtakoota(partner, lon)}
              for lon in boundary_values for partner in companions]

inner = {"date": "2000/01/01", "time": "12:00:00", "zone": "+08:00", "lat": "30n00", "lon": "120e00"}
outer = {"date": "1987/03/15", "time": "12:00:00", "zone": "+08:00", "lat": "26n04", "lon": "119e19"}
requests = []
for i, mode in enumerate(INDIA_AYANAMSA_MODES):
    requests.append({"inner": inner, "outer": outer, "siderealAyanamsa": mode,
                     "maleSide": "outer" if i % 2 else "inner"})
for mode in (None, "unknown", "user", "kp", "true-citra", " fagan "):
    for side in (None, "outer"):
        request = {"inner": inner, "outer": outer}
        if mode is not None:
            request["siderealAyanamsa"] = mode
        if side is not None:
            request["maleSide"] = side
        requests.append(request)
requests.extend([
    {"inner": inner, "outer": outer, "maleSide": "OUTER"},
    {"inner": dict(inner, indiaAyanamsa="raman"),
     "outer": dict(outer, ayanamsa="krishnamurti"), "siderealAyanamsa": "lahiri"},
    {"inner": {"date": "1975/02/10", "time": "21:15:00", "zone": "-08:00", "lat": "47n36", "lon": "122w20", "hsys": 5},
     "outer": {"date": "1980/07/01", "time": "10:00:00", "zone": "-08:00", "lat": "47n36", "lon": "122w20", "hsys": 5},
     "siderealAyanamsa": "raman", "maleSide": "outer"},
])
cases = []
for request in requests:
    with contextlib.redirect_stdout(io.StringIO()):
        result = build_ashtakoota(request)
    cases.append({"request": request, "expected": result})

fixture = {"schemaVersion": 1,
           "provenance": {"source": "unmodified reference Python astrostudy.india.extra_tables",
                          "sha256": hashes, "matrixPositions": len(positions),
                          "boundaryComparisons": len(boundaries), "chartCases": len(cases)},
           "positions": positions, "matrix": matrix, "boundaries": boundaries, "cases": cases}
raw = (json.dumps(fixture, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")
# mtime=0 makes the independently recorded artifact deterministic.
with output.open("xb") as target:
    with gzip.GzipFile(filename="", mode="wb", fileobj=target, mtime=0) as compressed:
        compressed.write(raw)
print(f"Recorded {len(matrix)} matrix pairs, {len(boundaries)} boundary pairs and {len(cases)} chart requests to {output}")
