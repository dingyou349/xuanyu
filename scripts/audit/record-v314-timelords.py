"""Record time-lord tables directly from the local StarQue 3.14.0 source.

Usage: python -B scripts/audit/record-v314-timelords.py <reference-root> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-timelords.py <reference-root> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import push_classical_request, pop_classical_request
    from astrostudy.timelord_tables import build_timelords

base = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
        "lat": "30n15", "lon": "120e10", "hsys": 0,
        "targetDate": "2026/11/14", "targetTime": "13:30:00", "maxAge": 60}
south = {**base, "date": "2000/02/29", "time": "23:45:30", "zone": "+10:00",
         "lat": "33s52", "lon": "151e12", "southchart": 1}
requests = []
for method in ("turn", "orb", "annual", "quarters", "monomoiria", "moonnine",
               "nineparts", "moving", "devages", "diurnal", "lifetime", "moondays"):
    requests.extend([(method + "-north", {**base, "method": method}),
                     (method + "-south", {**south, "method": method})])
requests += [
    ("turn-hour-chaldean", {**base, "method": "turn", "turnStart": "hour", "turnOrder": "chaldean", "yearType": "hellenistic"}),
    ("turn-house", {**base, "method": "turn", "turnOrder": "house", "yearType": "sidereal"}),
    ("turn-astronomical", {**base, "method": "turn", "turnOrder": "astronomical", "yearType": "bija"}),
    ("orb-cycle", {**base, "method": "orb", "orbMode": "cycle"}),
    ("annual-return-b", {**base, "method": "annual", "annualOrder": "return", "annualDays": "tableB", "maxAge": 20}),
    ("quarters-fortune", {**base, "method": "quarters", "releaser": "Pars Fortuna"}),
    ("quarters-spirit", {**base, "method": "quarters", "releaser": "Pars Spirit"}),
    ("quarters-syzygy", {**base, "method": "quarters", "releaser": "Syzygy"}),
    ("moon-nine-classic", {**base, "method": "moonnine", "variant": "classic", "yearType": "bijaClassic"}),
    ("nine-ascension", {**base, "method": "nineparts", "nineTime": "ascension", "nineReverse": 1}),
    ("nine-classic", {**base, "method": "nineparts", "variant": "classic", "nineReverse": 1}),
    ("nine-polar", {**base, "method": "nineparts", "lat": "68n00", "nineTime": "ascension"}),
    ("moving-syzygy", {**base, "method": "moving", "movingStart": "Syzygy", "rateKind": "quadrant28"}),
    ("dev-house-classic", {**base, "method": "devages", "devBasis": "house", "variant": "classic", "hsys": 1}),
    ("diurnal-seven-classic", {**base, "method": "diurnal", "diurnalMode": "seven", "variant": "classic", "hsys": 1}),
    ("diurnal-quadrant", {**base, "method": "diurnal", "diurnalMode": "quadrant"}),
    ("moon-days-classic", {**base, "method": "moondays", "variant": "classic"}),
]
cases = []
for name, request in requests:
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(request.copy())
        try:
            expected = build_timelords(request.copy())
        finally:
            pop_classical_request(token)
    cases.append({"name": name, "params": request, "expected": expected})
Path(sys.argv[2]).write_text(json.dumps({"source": "v3.14.0 b22bf2d0 astrostudy.timelord_tables.build_timelords", "cases": cases},
                                       ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
