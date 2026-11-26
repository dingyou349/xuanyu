"""Capture legacy projection option and 3D samples from v3.14 source.

python -B scripts/audit/record-v314-legacy-options.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-legacy-options.py <reference-project-dir> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

repo = Path(__file__).resolve().parents[2]
previous = json.loads((repo / "rust/horosa-western/test-data/primary-legacy-options-v313.json").read_text(encoding="utf-8"))
cases = []
for case in previous["cases"]:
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
