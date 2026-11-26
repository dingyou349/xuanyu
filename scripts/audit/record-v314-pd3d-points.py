"""Capture the existing special-point 3D regression from the v3.14 source.

python -B scripts/audit/record-v314-pd3d-points.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-pd3d-points.py <reference-project-dir> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

repo = Path(__file__).resolve().parents[2]
prior = json.loads((repo / "rust/horosa-western/test-data/primary-zodiacal-position-prior-v313.json").read_text(encoding="utf-8"))
params = next(case["params"] for case in prior["cases"] if case["name"] == "placidus-event-extra")
with contextlib.redirect_stdout(io.StringIO()):
    token = push_classical_request(params.copy())
    try:
        sky = PerChart(params.copy()).getPredict().getPrimaryDirection3D()
    finally:
        pop_classical_request(token)
ids = ["N_North Node_0", "N_Vertex_0", "N_Asc_0", "N_Pars Fortuna_0", "N_Syzygy_0",
       "PD_Sun_0", "PC_Sun_0", "A_Mercury_0", "C_Venus_0"]
result = {"source": "v3.14.0 b22bf2d0 PerPredict.getPrimaryDirection3D",
          "params": params, "points": {key: sky["points"][key] for key in ids},
          "southNodePresent": "N_South Node_0" in sky["points"]}
Path(sys.argv[2]).write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
