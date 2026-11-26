"""Record synthetic derived-chart samples from the v3.14.0 reference source.

Run with its Python dependencies installed:
  python -B scripts/audit/record-v314-derived.py <reference-project-dir> <output.json>

This invokes the reference's chart builders directly; no saved user charts or
running service are needed.
"""
import contextlib
import io
import json
import os
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-derived.py <reference-project-dir> <output.json>")
source = os.path.abspath(sys.argv[1])
sys.path[:0] = [os.path.join(source, "astropy"), os.path.join(source, "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.astroextra import build_draconic, build_harmonic
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request
    from astrostudy.thirteenthchart import DodecatemoriaChart, ThirteenthChart

beijing = {"date": "2000/01/01", "time": "12:00:00", "zone": "+08:00",
           "lat": "39N54", "lon": "116E24", "hsys": 3, "harmonic": 9, "orb": 2.0}
seattle = {"date": "1975/02/10", "time": "21:15:00", "zone": "-08:00",
           "lat": "47N36", "lon": "122W20", "hsys": 3, "harmonic": 9, "orb": 2.0,
           "zodiacal": 1, "westNodeType": "true"}
sydney = {"date": "2024/04/05", "time": "12:06:00", "zone": "+00:00",
          "lat": "33S52", "lon": "151E12", "hsys": 3, "harmonic": 5, "orb": 2.0,
          "southchart": True, "topocentricMoon": 1}
seattle_tropical = dict(seattle, zodiacal=0)
cases = [("beijing-draconic", "draconic", beijing),
         ("beijing-harmonic", "harmonic", beijing),
         ("beijing-harmonic-sign-lots", "harmonic", dict(beijing, lotProjection="sign", lotReversal=0)),
         ("beijing-harmonic-guo74", "harmonic", dict(beijing, doubingSu28=1)),
         ("beijing-draconic-topomoon", "draconic", dict(beijing, topocentricMoon=1, lotFortuneVariant="moonAboveNight")),
         ("beijing-chart12-topomoon", "chart12", dict(beijing, topocentricMoon=1, lotProjection="sign")),
         ("beijing-chart13-topomoon", "chart13", dict(beijing, topocentricMoon=1, lotProjection="sign")),
         ("seattle-sidereal-draconic", "draconic", seattle),
         ("seattle-moon-rising", "draconic", dict(seattle_tropical, time="06:48:00", topocentricMoon=1)),
         ("seattle-moon-setting", "harmonic", dict(seattle_tropical, time="17:24:00", topocentricMoon=1)),
         ("sydney-south-harmonic", "harmonic", sydney)]
output = {"reference": "v3.14.0 b22bf2d0, direct astrostudy.astroextra", "cases": []}
for case_id, method, request in cases:
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(request.copy())
        try:
            natal = PerChart(request.copy())
            natal_lots = [{key: getattr(lot, key, None) for key in ("id", "lon")}
                          for lot in natal.getPars(natal.chart)]
        finally:
            pop_classical_request(token)
        if method in ("chart12", "chart13"):
            token = push_classical_request(request.copy())
            try:
                pc = PerChart(request.copy())
                if method == "chart12":
                    DodecatemoriaChart(pc).apply()
                else:
                    ThirteenthChart(pc).fractal()
                chart = {"chart": pc.getChartObj(), "lots": pc.getPars(pc.chart),
                         "declParallel": pc.getParallel()}
            finally:
                pop_classical_request(token)
        else:
            result = (build_draconic if method == "draconic" else build_harmonic)(request.copy())
            chart = result["chart"]
    if chart is None:
        raise RuntimeError(f"reference chart failed: {case_id}")
    objects = [{key: getattr(obj, key, None) for key in
                ("id", "lon", "lat", "ra", "decl", "su28", "aboveHorizon", "hayyiz")}
               for obj in chart["chart"]["objects"]]
    stars = [{key: getattr(star, key, None) for key in
              ("id", "name", "lon", "lat", "ra", "decl", "azimuth", "altitudeTrue")}
             for star in chart["chart"]["fixedStarSu28"]]
    lots = [{key: getattr(lot, key, None) for key in ("id", "lon")}
            for lot in chart["lots"]]
    output["cases"].append({"id": case_id, "method": method, "request": request,
                            "objects": objects, "mansionStars": stars,
                            "natalLots": natal_lots, "lots": lots,
                            "isDiurnal": chart["chart"]["isDiurnal"],
                            "declParallel": chart["declParallel"]})
with open(sys.argv[2], "w", encoding="utf-8", newline="\n") as out:
    json.dump(output, out, ensure_ascii=False, indent=2, allow_nan=False)
    out.write("\n")
