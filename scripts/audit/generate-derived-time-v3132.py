"""Generate 3.13.2 derived-chart time fields for the existing synthetic corpus."""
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
subprocess.run(["git", "diff", "--exit-code", revision, "--", "astropy", "flatlib-ctrad2"],
               cwd=reference, check=True, stdout=subprocess.DEVNULL)
sys.dont_write_bytecode = True
sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
import jsonpickle
from astrostudy.astroextra_parts.progressions import build_harmonic, build_draconic, build_relocation

methods = {"harmonic": build_harmonic, "draconic": build_draconic, "relocation": build_relocation}
corpus = json.loads((repo / "rust/horosa-western/test-data/direction-derived-time-v313.json").read_text(encoding="utf-8"))
cases = {}
for case in corpus["cases"]:
    result = json.loads(jsonpickle.encode(methods[case["method"]](case["request"]), unpicklable=False))
    chart = result["chart"]["chart"]
    cases[case["id"]] = {key: chart[key] for key in ("sunRiseTime", "sunSetTime", "timerStar")}
    print(case["id"], flush=True)
sources = ["astropy/astrostudy/perchart_parts/timing.py", "astropy/astrostudy/astroextra_parts/progressions.py"]
payload = {"reference": f"v3.13.2 {revision}",
           "sha256": {name: hashlib.sha256((reference / name).read_bytes()).hexdigest() for name in sources},
           "cases": cases}
out = repo / "rust/horosa-western/test-data/direction-derived-time-v3132.json"
out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {len(cases)} derived cases to {out}")
