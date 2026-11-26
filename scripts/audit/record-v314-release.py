"""Recapture primary-release rows and metadata from the 3.14 reference.

python -B scripts/audit/record-v314-release.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-release.py <reference-project-dir> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

repo = Path(__file__).resolve().parents[2]
old = json.loads((repo / "rust/horosa-western/test-data/release-options-v312.json").read_text(encoding="utf-8"))
requests = [(case["name"], case["params"]) for case in old]
topo = json.loads((repo / "rust/horosa-western/test-data/release-topocentric-v313.json").read_text(encoding="utf-8"))
requests.extend(("topo-" + case["name"], case["params"]) for case in topo["cases"])
south = {"date": "2000/02/29", "time": "23:45:30", "zone": "+10:00",
         "lat": "33s52", "lon": "151e12", "hsys": 0, "southchart": 1,
         "pdFramework": "release", "pdMethod": "core_alchabitius", "pdProjection": "ptolemy",
         "pdFrame": "alcabitius", "pdTimeKey": "Ptolemy", "pdYears": 180}
requests.extend([
    ("south-release-zodiac", {**south, "pdtype": 0}),
    ("south-release-mundane", {**south, "pdtype": 1, "pdProjection": "regiomontanus", "pdFrame": "regiomontanus"}),
    ("south-release-sidereal", {**south, "pdtype": 0, "zodiacal": 1, "siderealAyanamsa": "fagan_bradley"}),
    ("south-release-converse", {**south, "pdtype": 0, "direction": "converse"}),
])
cases = []
for name, request in requests:
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(request.copy())
        try:
            predict = PerChart(request.copy()).getPredict()
            rows = predict.getPrimaryDirection()
            info = predict.getPdReleaseInfo()
        finally:
            pop_classical_request(token)
    cases.append({"name": name, "params": request, "rows": rows, "info": info})
Path(sys.argv[2]).write_text(json.dumps({"source": "v3.14.0 b22bf2d0 PerPredict release",
                                         "cases": cases}, ensure_ascii=False, separators=(",", ":")) + "\n",
                             encoding="utf-8")
