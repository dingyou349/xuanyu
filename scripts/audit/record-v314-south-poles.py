"""Capture 3.14 primary-direction pole metadata for southern-chart cases.

Run with the reference Python environment:
  python -B scripts/audit/record-v314-south-poles.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-south-poles.py <reference-project-dir> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

base = {
    "date": "2000/02/29", "time": "23:45:30", "zone": "+10:00",
    "lat": "33s52", "lon": "151e12", "hsys": 0,
    "pdMethod": "core_alchabitius", "pdFrame": "alcabitius", "southchart": 1,
}
requests = []
for projection in ("ptolemy", "placidus", "regiomontanus", "campanus", "topocentric",
                   "morinus", "horizontal", "koch", "placidus_under_pole", "zodiacal", "ra_direct"):
    for direction_type in (0, 1):
        requests.append((f"south-{projection}-{direction_type}", {
            **base, "pdProjection": projection, "pdtype": direction_type,
        }))
requests.extend([
    ("south-extras", {**base, "pdProjection": "regiomontanus", "pdtype": 1,
                      "pdSignificators": ["Syzygy", "Spirit", "Cusps", "Stars", "Lots"]}),
    ("south-true-position", {**base, "pdProjection": "topocentric", "pdtype": 1,
                             "pdTruePosition": 1, "pdIgnoreSigLat": 1}),
    ("south-sidereal", {**base, "pdProjection": "placidus", "pdtype": 1,
                        "zodiacal": 1, "siderealAyanamsa": "fagan_bradley"}),
    ("south-disabled", {**base, "southchart": 0, "pdProjection": "placidus", "pdtype": 1}),
    ("north-enabled", {**base, "lat": "30n00", "lon": "120e00", "zone": "+08:00",
                       "pdProjection": "placidus", "pdtype": 1}),
])
# Recapture the established projection and option matrix from 3.14 too.  It
# includes southern-chart and lot cases whose 3.13 results intentionally differ.
repo = Path(__file__).resolve().parents[2]
previous = json.loads((repo / "rust/horosa-western/test-data/pd-poles-v313-oracle.json").read_text(encoding="utf-8"))
requests.extend(("previous-" + case["name"], case["params"]) for case in previous["cases"])
cases = []
for name, request in requests:
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(request.copy())
        try:
            result = PerChart(request.copy()).getPredict().getPdPoles()
        finally:
            pop_classical_request(token)
    cases.append({"name": name, "params": request, "result": result})
Path(sys.argv[2]).write_text(json.dumps({"source": "v3.14.0 b22bf2d0 PerPredict.getPdPoles",
                                         "cases": cases}, ensure_ascii=False, separators=(",", ":")) + "\n",
                             encoding="utf-8")
