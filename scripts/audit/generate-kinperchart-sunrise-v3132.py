"""Generate v3.13.2 sunrise/sunset values for the existing astrology corpus.

Run with Python 3.11 and the reference dependencies installed. This reads the
existing synthetic corpus and executes the upstream PerChart implementation.
"""
import gzip
import hashlib
import json
import math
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


def coordinate(value, latitude):
    if isinstance(value, str):
        return value
    total = math.floor(abs(value) * 60 + 0.5)
    direction = ("n" if value >= 0 else "s") if latitude else ("e" if value >= 0 else "w")
    return f"{total // 60}{direction}{total % 60}"


corpus = repo / "rust/server-rs/tests/goldens/astrology.json.gz"
with gzip.open(corpus, "rt", encoding="utf-8") as source:
    cases = json.load(source)["cases"]
results = {}
for case in cases:
    if case["status"] != 200:
        continue
    p = case["request"]["params"]
    params = {key: p[key] for key in ("date", "time", "zone", "hsys", "zodiacal")}
    params["lat"] = coordinate(p["latitude"], True)
    params["lon"] = coordinate(p["longitude"], False)
    chart = perchart.PerChart(astroextra.base_params(params))
    results[case["id"]] = {
        "sunRiseTime": chart.getSunRiseTime()["timeStr"],
        "sunSetTime": chart.getSunSetTime()["timeStr"],
    }
    print(case["id"], flush=True)
source_path = "astropy/astrostudy/perchart_parts/timing.py"
payload = {
    "reference": "v3.13.2 af88b0de95796e3b3024ca9f7709bd5312a96f7e",
    "source": source_path,
    "sourceSha256": hashlib.sha256((reference / source_path).read_bytes()).hexdigest(),
    "cases": results,
}
out = repo / "rust/kinperchart/test-data/sunrise-v3132.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {len(results)} cases to {out}")
