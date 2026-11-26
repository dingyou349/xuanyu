"""Capture real PerChart sunrise, sunset and hour-ruler output from v3.13.2.

Run with Python 3.11 and the reference dependencies installed. The source path
may be overridden with HOROSA_REFERENCE_ROOT; only synthetic chart data is used.
"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_ROOT", str(
    Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows"
    / "local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")))
revision = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
# Do not silently label a modified upstream implementation as the tagged source.
subprocess.run(["git", "diff", "--exit-code", revision, "--", "astropy", "flatlib-ctrad2"],
               cwd=reference, check=True, stdout=subprocess.DEVNULL)
sys.dont_write_bytecode = True
sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
from astrostudy import astroextra, perchart

places = [
    ("shanghai-summer", "2024/06/21", "31n14", "121e28", "+08:00"),
    ("harbin-winter", "2024/12/21", "45n45", "126e38", "+08:00"),
    ("petersburg-summer", "2024/06/21", "60n00", "030e00", "+03:00"),
    ("sydney-summer", "2024/12/21", "33s52", "151e12", "+11:00"),
    ("polar-fallback", "2024/06/21", "78n00", "015e00", "+01:00"),
]
samples = []
for label, date, lat, lon, zone in places:
    for mode in ("center", "apparent"):
        samples.append((f"{label}-{mode}", {
            "date": date, "time": "12:00:00", "zone": zone, "lat": lat,
            "lon": lon, "hsys": 0, "ad": 1, "sunriseMode": mode,
        }))
# Near sunrise, the legacy marked (七政) path uses the requested event as its
# hour anchor. Equal24 and unequal exercise paths that must stay independent.
for mode in ("center", "apparent"):
    for method in ("sunrise", "equal24", "unequal"):
        samples.append((f"hour-{mode}-{method}", {
            "date": "2024/06/21", "time": "04:50:00", "zone": "+08:00",
            "lat": "31n14", "lon": "121e28", "hsys": 0, "ad": 1,
            "guolaoLifeMode": "sunrise", "trueSolarTime": "off",
            "sunriseMode": mode, "planetaryHourMethod": method,
        }))

cases = []
for case_id, params in samples:
    chart = perchart.PerChart(astroextra.base_params(params))
    cases.append({"id": case_id, "params": params, "expected": {
        "sunRiseTime": chart.getSunRiseTime()["timeStr"],
        "sunSetTime": chart.getSunSetTime()["timeStr"],
        "timerStar": chart.getTimerStar(),
    }})
    print(case_id, flush=True)

source = "astropy/astrostudy/perchart_parts/timing.py"
payload = {"reference": "v3.13.2 af88b0de95796e3b3024ca9f7709bd5312a96f7e",
           "sha256": {source: hashlib.sha256((reference / source).read_bytes()).hexdigest()},
           "cases": cases}
output = repo / "rust/horosa-western/test-data/sunrise-v3132.json"
output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {len(cases)} cases to {output}")
