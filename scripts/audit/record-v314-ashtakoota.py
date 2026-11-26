"""Capture synthetic 3.14.0 Ashtakoota scores and full-chart examples.

python -B scripts/audit/record-v314-ashtakoota.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
import os
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-ashtakoota.py <reference-project-dir> <output.json>")
source = os.path.abspath(sys.argv[1])
sys.path[:0] = [os.path.join(source, "astropy"), os.path.join(source, "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.india.extra_tables import ashtakoota, build_ashtakoota

# All four padas of each of the 27 lunar mansions, against one another.
positions = [(i + 0.5) * 360.0 / 108.0 for i in range(108)]
rows = []
for groom in positions:
    for bride in positions:
        result = ashtakoota(groom, bride)
        rows.append([[r["score"], r["classic"]] for r in result["rows"]] +
                    [result["doshas"][0]["cancel"], result["doshas"][1]["cancel"]])
inner = {"date": "2000/01/01", "time": "12:00:00", "zone": "+08:00", "lat": "30n00", "lon": "120e00"}
outer = {"date": "1987/03/15", "time": "12:00:00", "zone": "+08:00", "lat": "26n04", "lon": "119e19"}
cases = []
for mode in ("lahiri", "raman", "krishnamurti"):
    for side in ("inner", "outer"):
        request = {"inner": inner, "outer": outer, "siderealAyanamsa": mode, "maleSide": side}
        with contextlib.redirect_stdout(io.StringIO()):
            result = build_ashtakoota(request)
        cases.append({"request": request, "expected": result})
output = {"reference": "v3.14.0 b22bf2d0, astrostudy.india.extra_tables", "positions": positions,
          "scores": rows, "cases": cases}
with open(sys.argv[2], "w", encoding="utf-8", newline="\n") as out:
    json.dump(output, out, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    out.write("\n")
