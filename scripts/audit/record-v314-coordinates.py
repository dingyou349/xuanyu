"""Capture synthetic v3.14.0 chart samples from a checked-out reference.

Run with the reference's Python dependencies installed:
  python -B scripts/audit/record-v314-coordinates.py <reference-project-dir> <output.json>

The reference project directory contains astropy/ and flatlib-ctrad2/.  No
saved user charts or running reference service are required.
"""
import contextlib
import copy
import io
import json
import os
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-coordinates.py <reference-project-dir> <output.json>")
source = os.path.abspath(sys.argv[1])
sys.path[:0] = [os.path.join(source, "astropy"), os.path.join(source, "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart
    from websrv.webchartsrv import push_classical_request, pop_classical_request

seattle = {"date": "1975/02/10", "time": "21:15:00", "zone": "-08:00", "lat": "47n36", "lon": "122w20"}
sydney = {"date": "2024/04/05", "time": "12:06:00", "zone": "+00:00", "lat": "33s52", "lon": "151e12"}
polar = {"date": "1990/06/21", "time": "03:30:00", "zone": "+02:00", "lat": "69n39", "lon": "18e57"}
cases = [
    ("seattle-tropical-mean", seattle, {"zodiacal": 0}),
    ("seattle-tropical-true", seattle, {"zodiacal": 0, "westNodeType": "true"}),
    ("seattle-sidereal-true", seattle, {"zodiacal": 1, "westNodeType": "true"}),
    ("seattle-raman", seattle, {"zodiacal": 1, "siderealAyanamsa": "raman"}),
    ("sydney", sydney, {"zodiacal": 0}),
    ("sydney-south-topomoon", sydney, {"zodiacal": 0, "southchart": True, "topocentricMoon": 1}),
    ("sydney-south-sidereal", sydney, {"zodiacal": 1, "southchart": True}),
    ("polar", polar, {"zodiacal": 0}),
]
ids = ("Asc", "Desc", "MC", "IC", "Sun", "Moon", "Mars", "North Node", "South Node", "Purple Clouds", "Pars Fortuna")
keys = ("lon", "lat", "ra", "decl", "azimuth", "altitudeTrue")
result = {"reference": "v3.14.0 b22bf2d0, direct astrostudy.PerChart", "cases": []}
for case_id, base, options in cases:
    params = dict(base, hsys=3, tradition=False, predictive=False, **options)
    token = push_classical_request(copy.deepcopy(params))
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            pc = PerChart(copy.deepcopy(params))
            points = {oid: {key: getattr(pc.chart.get(oid), key, None) for key in keys} for oid in ids}
            points["Asc"]["eastPointLon"] = getattr(pc.chart.get("Asc"), "eastPointLon", None)
            houses = {h.id: {key: getattr(h, key) for key in ("lon", "ra", "decl")} for h in pc.chart.houses}
            parallel = pc.getParallel()
            is_diurnal = pc.isDiurnal
            fixed_stars = [{"id": s.id, **{key: getattr(s, key) for key in keys}} for s in pc.getFixedStars()]
            mansion_stars = [{"id": s.id, **{key: getattr(s, key) for key in keys}} for s in pc.getFixedStarSu28()]
            beidou = [{"id": s.id, **{key: getattr(s, key) for key in keys}} for s in pc.getBeiDou()]
            beiji = [{"id": s.id, **{key: getattr(s, key) for key in keys}} for s in pc.getBeiJi()]
    finally:
        pop_classical_request(token)
    result["cases"].append({"id": case_id, "params": params, "points": points,
                            "houses": houses, "parallel": parallel, "isDiurnal": is_diurnal,
                            "fixedStars": fixed_stars, "mansionStars": mansion_stars,
                            "beidou": beidou, "beiji": beiji})
with open(sys.argv[2], "w", encoding="utf-8", newline="\n") as out:
    json.dump(result, out, ensure_ascii=False, indent=2, allow_nan=False)
    out.write("\n")
