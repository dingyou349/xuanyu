"""Capture 3.14 primary-directed charts using the reference Python environment.

python -B scripts/audit/record-v314-south-pdchart.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-south-pdchart.py <reference-project-dir> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

base = {"date": "2000/02/29", "time": "23:45:30", "zone": "+10:00",
        "lat": "33s52", "lon": "151e12", "hsys": 0, "southchart": 1,
        "pdMethod": "core_alchabitius", "datetime": "2035-02-28 12:00:00",
        "dirZone": "+10:00", "direction": "direct"}
requests = [
    ("south-direct", base),
    ("south-converse", {**base, "direction": "converse"}),
    ("south-disabled", {**base, "southchart": 0}),
    ("north-enabled", {**base, "lat": "30n00", "lon": "120e00", "zone": "+08:00"}),
    ("south-sidereal", {**base, "zodiacal": 1, "siderealAyanamsa": "fagan_bradley"}),
    ("south-topocentric-moon", {**base, "topocentricMoon": 1}),
    ("south-solar-arc", {**base, "pdTimeKey": "TrueSolarArc", "direction": "converse"}),
    ("south-future-placidus", {**base, "date": "2024/05/17", "time": "11:30:00",
                              "pdFrame": "placidus", "pdMethod": "placidus"}),
]
repo = Path(__file__).resolve().parents[2]
prior = json.loads((repo / "rust/horosa-contract/test-data/pdchart-v312.json").read_text(encoding="utf-8"))
prior_base = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
              "latitude": 30.0, "longitude": 120.0, "hsys": 1, "zodiacal": 0,
              "datetime": "2026-10-29 12:00:00", "dirZone": "+08:00", "direction": "direct"}
for index, case in enumerate(prior):
    request = {**prior_base, **case["options"]}
    # PerChart expects the same short coordinate keys as the API adapter.
    request.setdefault("lat", request["latitude"])
    request.setdefault("lon", request["longitude"])
    requests.append((f"prior-{index}", request))
cases = []
for name, request in requests:
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(request.copy())
        try:
            result = PerChart(request.copy()).getPredict().getPrimaryDirectionChartByDate(
                request["datetime"], request["dirZone"], request["direction"] == "converse")
        finally:
            pop_classical_request(token)
    cases.append({"name": name, "params": request, "result": result})
Path(sys.argv[2]).write_text(json.dumps({"source": "v3.14.0 b22bf2d0 PerPredict.getPrimaryDirectionChartByDate",
                                         "cases": cases}, ensure_ascii=False, separators=(",", ":")) + "\n",
                             encoding="utf-8")
