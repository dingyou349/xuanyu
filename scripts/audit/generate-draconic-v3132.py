"""Capture selected chart fields from the actual 3.13.2 Draconic endpoint.

Requires the reference's Python dependencies (pyswisseph, jsonpickle and
flatlib) and an optional HOROSA_REFERENCE_ROOT checkout path.
"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import warnings

repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_ROOT", str(
    Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows"
    / "local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")))
revision = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
# This calculation imports many upstream modules. Verify both dependency trees
# against the tagged commit, including tracked local edits, before importing.
subprocess.run(["git", "diff", "--exit-code", revision, "--", "astropy", "flatlib-ctrad2"],
               cwd=reference, check=True, stdout=subprocess.DEVNULL)
sys.dont_write_bytecode = True
sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
import jsonpickle
from astrostudy.astroextra_parts.progressions import build_draconic

warnings.filterwarnings("ignore", category=DeprecationWarning, module="jsonpickle")
samples = [
    ("1975/02/03", "23:10:00", 0, {}),
    ("2001/11/21", "14:05:00", 1, {}),
    ("1988/08/08", "04:44:00", 2, {}),
    ("1966/03/30", "19:20:00", 3, {}),
    ("1990/01/01", "12:00:00", 1, {"zodiacal": 1, "westNodeType": "true"}),
]
cases = []
for date, time, hsys, extra in samples:
    for mode in ("whole", "shift"):
        params = {"date": date, "time": time, "zone": "+08:00", "lat": "31n14",
                  "lon": "121e28", "hsys": hsys, "draconicHouses": mode, **extra}
        result = json.loads(jsonpickle.encode(build_draconic(params), unpicklable=False))
        if result.get("chart") is None:
            raise RuntimeError(f"reference returned no chart for {params}")
        chart = result["chart"]["chart"]
        def fields(row, keys):
            return {key: row.get(key) for key in keys if key in row}
        cases.append({"params": params, "expected": {
            "nodeLon": result["nodeLon"],
            "draconicHouses": result["chart"]["params"]["draconicHouses"],
            "objects": [fields(row, ("id", "lon", "house")) for row in chart["objects"]],
            "houses": [fields(row, ("id", "lon", "size", "hsys", "hsysDerived", "planets", "ruler", "exalt"))
                       for row in chart["houses"]],
        }})
        print(f"captured {date} hsys={hsys} {mode}", flush=True)
files = ["astropy/astrostudy/astroextra_parts/progressions.py", "astropy/astrostudy/thirteenthchart.py"]
payload = {"reference": "v3.13.2 af88b0de95796e3b3024ca9f7709bd5312a96f7e",
           "sha256": {f: hashlib.sha256((reference / f).read_bytes()).hexdigest() for f in files},
           "cases": cases}
output = repo / "rust/horosa-western/test-data/draconic-houses-v3132.json"
output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {len(cases)} cases to {output}")
