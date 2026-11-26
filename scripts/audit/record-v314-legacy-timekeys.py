"""Recompute the historical legacy time-key inputs with the v3.14 source.

python -B scripts/audit/record-v314-legacy-timekeys.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
import os
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-legacy-timekeys.py <reference-project-dir> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

repo = Path(__file__).resolve().parents[2]
old = json.loads((repo / "rust/horosa-western/test-data/legacy-timekeys-v312.json").read_text(encoding="utf-8"))
cases = []
for case in old:
    request = case["params"]
    modes = (0, 1) if request.get("pdTimeKey") in ("TrueSolarArc", "VanDam") else (0,)
    for mode in modes:
        current = dict(request, pdSolarArcRegressive=mode)
        with contextlib.redirect_stdout(io.StringIO()):
            token = push_classical_request(current.copy())
            try:
                rows = PerChart(current.copy()).getPredict().getPrimaryDirection()
            finally:
                pop_classical_request(token)
        cases.append({"id": f'{case["name"]}-regressive-{mode}', "request": current, "rows": rows})
output = {"reference": "v3.14.0 b22bf2d0, direct PerPredict.getPrimaryDirection", "cases": cases}
Path(sys.argv[2]).write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
