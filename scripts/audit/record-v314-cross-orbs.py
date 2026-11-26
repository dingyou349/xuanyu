"""Capture synthetic comparison-chart results from the v3.14.0 reference.

python -B scripts/audit/record-v314-cross-orbs.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
import os
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-cross-orbs.py <reference-project-dir> <output.json>")
source = os.path.abspath(sys.argv[1])
sys.path[:0] = [os.path.join(source, "astropy"), os.path.join(source, "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    import jsonpickle
    from astrostudy.astroextra_parts.relative import build_relative_score

inner = {"date": "1975/02/10", "time": "21:15:00", "zone": "-08:00",
         "lat": "47n36", "lon": "122w20"}
outer = {"date": "1990/01/01", "time": "08:00:00", "zone": "+08:00",
         "lat": "31n14", "lon": "121e28"}
output = {"reference": "v3.14.0 b22bf2d0, direct build_relative_score", "cases": []}
keys = ("outToInAsp", "inToOutAsp", "inToOutAnti", "outToInAnti", "inToOutCAnti",
        "outToInCAnti", "inToOutMidpoint", "outToInMidpoint", "crossOrb")
for scale in (0.5, 1, 2):
    request = {"inner": inner, "outer": outer, "hsys": 0, "zodiacal": 0, "orbScale": scale}
    with contextlib.redirect_stdout(io.StringIO()):
        result = json.loads(jsonpickle.encode(build_relative_score(request), unpicklable=False))
    raw = result.pop("raw")
    result["raw"] = {key: raw[key] for key in keys if key in raw}
    output["cases"].append({"id": f"scale-{scale}", "request": request, "expected": result})
with open(sys.argv[2], "w", encoding="utf-8", newline="\n") as out:
    json.dump(output, out, ensure_ascii=False, indent=2, allow_nan=False)
    out.write("\n")
