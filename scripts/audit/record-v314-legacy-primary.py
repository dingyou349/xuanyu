"""Record synthetic Horosa legacy primary directions from the v3.14 source.

python -B scripts/audit/record-v314-legacy-primary.py <reference-project-dir> <output.json>
"""
import contextlib
import io
import json
import os
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-legacy-primary.py <reference-project-dir> <output.json>")
source = os.path.abspath(sys.argv[1])
sys.path[:0] = [os.path.join(source, "astropy"), os.path.join(source, "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

base = {"date": "1990/03/15", "time": "12:30:00", "zone": "+08:00",
        "lat": "39N54", "lon": "116E28", "hsys": 1, "pdProjection": "horosa_legacy",
        "pdtype": 0, "pdYears": 100, "pdaspects": [0, 60, 90, 120, 180]}
south = dict(base, date="2024/04/05", time="05:06:00", zone="-08:00",
             lat="33S52", lon="151E12", southchart=True)
mundane = dict(base, pdMethod="horosa_legacy", pdtype=1)
mundane.pop("pdProjection")
cases = [("north-tropical", base),
         ("north-sidereal", dict(base, zodiacal=1, siderealAyanamsa="lahiri")),
         ("south-rotated", south),
         ("south-sidereal-rotated", dict(south, zodiacal=1, siderealAyanamsa="raman")),
         ("north-mundane", mundane),
         ("south-unrotated", dict(base, date="2024/04/05", time="05:06:00", zone="-08:00",
                                   lat="57S52", lon="124W46")),
         ("bangkok", dict(base, date="2000/01/01", time="12:00:00", zone="+07:00",
                           lat="13N45", lon="100E30")),
         ("rome-bce", dict(base, date="0044/03/15", time="12:00:00", zone="+01:00",
                            lat="41N54", lon="12E30", ad=-1))]
output = {"reference": "v3.14.0 b22bf2d0, direct PerPredict.getPrimaryDirection", "cases": []}
for case_id, request in cases:
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(request.copy())
        try:
            rows = PerChart(request.copy()).getPredict().getPrimaryDirection()
        finally:
            pop_classical_request(token)
    output["cases"].append({"id": case_id, "request": request, "rows": rows})
with open(sys.argv[2], "w", encoding="utf-8", newline="\n") as out:
    json.dump(output, out, ensure_ascii=False, indent=2, allow_nan=False)
    out.write("\n")
