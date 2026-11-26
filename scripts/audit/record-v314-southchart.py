"""Capture existing south-chart cases from the v3.14 source.

python -B scripts/audit/record-v314-southchart.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-southchart.py <reference-project-dir> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

repo = Path(__file__).resolve().parents[2]
previous = json.loads((repo / "rust/horosa-western/test-data/primary-southchart-v313.json").read_text(encoding="utf-8"))
base = next(case["params"] for case in previous["cases"] if case["name"] == "zodiac-default")
additional = [
    {"name": "bounds-south", "params": {**base, "pdFramework": "bounds", "pdYears": 100}},
    {"name": "bounds-north-reading-off", "params": {**base, "southchart": 0, "pdFramework": "bounds", "pdYears": 100}},
    {"name": "terms-south-forward", "params": {**base, "pdtype": 2}},
    {"name": "terms-south-reverse", "params": {**base, "pdtype": 3}},
    {"name": "terms-plain-forward", "params": {**base, "southchart": 0, "pdtype": 2}},
    {"name": "terms-plain-reverse", "params": {**base, "southchart": 0, "pdtype": 3}},
]
for projection in ("placidus", "regiomontanus", "campanus", "topocentric", "morinus",
                   "horizontal", "koch", "placidus_under_pole", "zodiacal", "ra_direct"):
    additional.append({"name": "south-zodiac-" + projection,
                       "params": {**base, "pdProjection": projection}})
cases = []
for case in previous["cases"] + additional:
    request = case["params"]
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(request.copy())
        try:
            predict = PerChart(request.copy()).getPredict()
            rows = predict.getPrimaryDirection()
            sky = predict.getPrimaryDirection3D()
        finally:
            pop_classical_request(token)
    cases.append({"name": case["name"], "params": request, "rows": rows,
                  "points": sky["points"], "circles": sky["circles"], "frame": sky["frame"],
                  "labelTurn": sky.get("labelTurn", 0)})
output = {"source": "v3.14.0 b22bf2d0 PerPredict", "cases": cases}
Path(sys.argv[2]).write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
