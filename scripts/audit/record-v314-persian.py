"""Record synthetic Persian-direction cases from the local 3.14.0 source.

Usage: python -B scripts/audit/record-v314-persian.py <reference-root> <output.json>
"""
import contextlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-persian.py <reference-root> <output.json>")
root = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(root / "astropy"), str(root / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart

base = {"date": "1990/05/18", "time": "10:00:00", "zone": "+08:00",
        "lat": "31n38", "lon": "118e27", "hsys": 1}
cases = []
for rate, direction, year in [
    ("periodic", "direct", "solar"), ("periodic", "converse", "solar"),
    ("periodic", "direct", "sidereal"), ("periodic", "direct", "hellenistic"),
    ("periodic", "direct", "bija"), ("periodic", "direct", "bijaClassic"),
    ("persian", "direct", "hellenistic"),
]:
    with contextlib.redirect_stdout(io.StringIO()):
        chart = PerChart(dict(base))
        result = chart.getPredict().getPersianDirectedByDate(
            "2020/05/18 10:00:00", rate, 1, False, direction, None, year)
    objects = [{"id": obj.id, "lon": obj.lon, "house": obj.house}
               for obj in result["chart"]["objects"]]
    lots = [{"id": obj.id, "lon": obj.lon} for obj in result["lots"]]
    cases.append({"params": {**base, "datetime": "2020/05/18 10:00:00",
                              "rateKey": rate, "direction": direction, "persianYear": year},
                  "expected": {"ageYears": result["ageYears"], "objects": objects,
                               "aspects": result["chart"]["aspects"], "lots": lots}})
Path(sys.argv[2]).write_text(json.dumps({"source": "v3.14.0 b22bf2d0 PerChart.getPersianDirectedByDate", "cases": cases},
                                       ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
