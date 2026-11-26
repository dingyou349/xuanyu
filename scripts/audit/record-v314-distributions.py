"""Capture 3.14 distribution periods and verified natal input positions.

python -B scripts/audit/record-v314-distributions.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-distributions.py <reference-project-dir> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

south = {"date": "2000/02/29", "time": "23:45:30", "zone": "+10:00",
         "lat": "33s52", "lon": "151e12", "hsys": 0, "southchart": 1}
requests = []
for releaser in ("Asc", "MC", "Desc", "IC", "Sun", "Moon", "North Node", "Vertex", "Pars Fortuna", "Spirit", "Syzygy"):
    for method in ("classical", "exact", "qisma"):
        requests.append((f"south-{releaser}-{method}", {**south, "distReleaser": releaser, "distMethod": method}))
requests.extend([
    ("south-sidereal", {**south, "zodiacal": 1, "siderealAyanamsa": "fagan_bradley", "distReleaser": "Moon", "distMethod": "exact"}),
    ("south-day", {**south, "time": "11:30:00", "distReleaser": "Spirit"}),
    ("south-off", {**south, "southchart": 0, "distReleaser": "Asc"}),
    ("north-on", {**south, "lat": "30n00", "lon": "120e00", "zone": "+08:00", "distReleaser": "Asc"}),
    ("south-terms-1", {**south, "termsVariant": 1}),
    ("south-terms-2", {**south, "termsVariant": 2}),
    ("south-year-egyptian", {**south, "distYear": "egyptian", "distYears": 60}),
    ("south-year-julian", {**south, "distYear": "julian", "distYears": 150}),
])
cases = []
for name, request in requests:
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(request.copy())
        try:
            pc = PerChart(request.copy())
            chart = pc.getChart()
            objects = [{"id": obj.id, "lon": obj.lon} for obj in pc.getChartObj()["objects"]]
            asc = float(chart.get("Asc").lon)
            predict = pc.getPredict()
            rows = predict.getDistributions()
            settings, partners = predict.getDistributionsMeta()
        finally:
            pop_classical_request(token)
    cases.append({"name": name, "params": {**request, "asc": asc, "objects": objects},
                  "expected": {"dist": rows, "distSettings": settings, "distPartners": partners}})
Path(sys.argv[2]).write_text(json.dumps({"source": "v3.14.0 b22bf2d0 PerPredict.getDistributions",
                                         "cases": cases}, ensure_ascii=False, separators=(",", ":")) + "\n",
                             encoding="utf-8")
