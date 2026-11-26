"""Capture the reference 3.14 perfection table for synthetic natal charts.

Usage: python -B scripts/audit/record-v314-perfections.py <reference-root> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-perfections.py <reference-root> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.chart_details import ChartView
    from astrostudy.chart_details_more import perfections
    from astrostudy.directed_figures import _natal_from_request
    from astrostudy.perchart import push_classical_request, pop_classical_request

base = {"date": "1980/01/15", "time": "12:00:00", "zone": "+08:00",
        "lat": "30n00", "lon": "120e00", "hsys": 0}
requests = [
    ("north-mean", base),
    ("north-true", {**base, "westNodeType": "true"}),
    ("north-classic", {**base, "variant": "classic"}),
    ("south-night", {**base, "date": "2000/02/29", "time": "23:45:30",
                     "zone": "+10:00", "lat": "33s52", "lon": "151e12"}),
    ("polar", {**base, "date": "1963/03/21", "time": "03:40:00",
               "zone": "+01:00", "lat": "68n00", "lon": "18e57"}),
    ("bce", {**base, "date": "-0044/03/15", "time": "12:00:00", "zone": "+01:00",
             "lat": "41n54", "lon": "12e30"}),
]
cases = []
for name, params in requests:
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params.copy())
        try:
            frame = _natal_from_request(params.copy())
            view = ChartView(frame, "chaldean")
            if params.get("variant") == "classic":
                view.node = frame["points"]["North Node"]["lon"]
            expected = perfections(frame, view)
        finally:
            pop_classical_request(token)
    cases.append({"name": name, "params": params, "expected": expected})
    print(f"{name}: {len(expected)} rows", file=sys.stderr, flush=True)
Path(sys.argv[2]).write_text(json.dumps({"source": "v3.14.0 b22bf2d0 astrostudy.chart_details_more",
                                        "cases": cases}, ensure_ascii=False, separators=(",", ":")) + "\n",
                             encoding="utf-8")
