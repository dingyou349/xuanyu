"""Capture natal object annotations for the existing case matrix from 3.14.

python -B scripts/audit/record-v314-enriched-objects.py <reference-project-dir> <output.json>
"""
import contextlib
import gzip
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) != 3:
    raise SystemExit("usage: record-v314-enriched-objects.py <reference-project-dir> <output.json>")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

repo = Path(__file__).resolve().parents[2]
with gzip.open(repo / "rust/server-rs/tests/goldens/astrology.json.gz", "rt", encoding="utf-8") as stream:
    original = json.load(stream)
requests = []
for case in original["cases"]:
    if case["status"] != 200:
        continue
    p = case["request"]["params"]
    requests.append((case["id"], {"date": p["date"], "time": p["time"], "zone": p["zone"],
                                  "lat": p["latitude"], "lon": p["longitude"],
                                  "hsys": p["hsys"], "zodiacal": p["zodiacal"]}))
south = {"date": "2000/02/29", "time": "23:45:30", "zone": "+10:00",
         "lat": "33s52", "lon": "151e12", "hsys": 0, "southchart": 1}
requests.extend([
    ("south-reading", south),
    ("south-reading-sidereal", {**south, "zodiacal": 1, "siderealAyanamsa": "fagan_bradley"}),
    ("south-reading-topocentric", {**south, "topocentricMoon": 1}),
    ("south-reading-day", {**south, "time": "11:30:00"}),
])
cases = []
for name, request in requests:
    def core_coordinate(value, positive, negative):
        if isinstance(value, str):
            return value
        minutes = int(abs(value) * 60.0 + 0.5)
        return f"{minutes // 60}{negative if value < 0 else positive}{minutes % 60:02d}"
    # PerChart::new follows the Java BFF's numeric-to-whole-minute conversion.
    source_request = {**request, "lat": core_coordinate(request["lat"], "n", "s"),
                      "lon": core_coordinate(request["lon"], "e", "w")}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(source_request.copy())
        try:
            chart = PerChart(source_request.copy())
            predict = chart.getPredict()
            objects = [predict._pdChartClonePayload(obj) for obj in chart.getChartObj()["objects"]]
        finally:
            pop_classical_request(token)
    cases.append({"name": name, "params": request, "objects": objects})
Path(sys.argv[2]).write_text(json.dumps({"source": "v3.14.0 b22bf2d0 PerChart.getChartObj",
                                         "cases": cases}, ensure_ascii=False, separators=(",", ":")) + "\n",
                             encoding="utf-8")
