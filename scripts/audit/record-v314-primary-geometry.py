"""Record versioned primary-direction geometry from the v3.14 reference.

python -B scripts/audit/record-v314-primary-geometry.py <reference-root> <output> [suite ...]
The older v3.13 captures remain unchanged. All mundane baseline cases are
recorded because the ASC/MC latitude change affects their shared kernel.
"""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
if len(sys.argv) < 3:
    raise SystemExit("usage: record-v314-primary-geometry.py <reference-root> <output> [suite ...]")
source = Path(sys.argv[1]).resolve()
sys.path[:0] = [str(source / "astropy"), str(source / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

repo = Path(__file__).resolve().parents[2]
source_files = ["astropy/astrostudy/perpredict.py",
                "flatlib-ctrad2/flatlib/predictives/primarydirections.py",
                "flatlib-ctrad2/flatlib/ephem/swe.py"]
output = {"source": "v3.14.0 b22bf2d0 PerPredict and PrimaryDirections",
          "sourceSha256": {name: hashlib.sha256((source / name).read_bytes()).hexdigest()
                           for name in source_files},
          "suites": {}}
destination = Path(sys.argv[2])
if sys.argv[3:] and destination.exists():
    previous_output = json.loads(destination.read_text(encoding="utf-8"))
    if previous_output["sourceSha256"] != output["sourceSha256"]:
        raise SystemExit("Reference sources changed; record every suite together.")
    output = previous_output
all_cases = {
    "primary-mundane-baseline",
    "primary-mundane-baseline-prior",
    "primary-mundane-baseline-legacy-method",
    "primary-new-circles-mundane-prior",
    "primary-along-neo",
    "primary-aspect-latitude",
    "primary-direct-zodiacal",
    "primary-edmund",
    "primary-field-plane",
    "primary-field-plane-extra",
}
inputs = {}
for suite in [*sorted(all_cases), "primary-new-circles-mundane",
              "primary-new-circles-zodiacal"]:
    previous = json.loads((repo / "rust/horosa-western/test-data" /
                           (suite + "-v313.json")).read_text(encoding="utf-8"))
    inputs[suite] = [case for case in previous["cases"] if suite in all_cases or
                     "legacy" in case["name"] or
                     case["params"].get("pdProjection") == "horosa_legacy"]
inputs["mundane-implicit-legacy"] = json.loads((repo / "rust/horosa-western/test-data" /
    "mundane-implicit-legacy-v312.json").read_text(encoding="utf-8"))
inputs["legacy-sky"] = [{"name": "b01", "params": {
    "date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
    "lat": 39.9, "lon": 116.4, "gender": "male", "pdYears": 50,
    "pdaspects": [0, 90], "pdMethod": "horosa_legacy", "pdProjection": "horosa_legacy"}}]
if set(sys.argv[3:]) - inputs.keys():
    raise SystemExit("Unknown suite: " + ", ".join(sorted(set(sys.argv[3:]) - inputs.keys())))
for suite, selected in inputs.items():
    if sys.argv[3:] and suite not in sys.argv[3:]:
        continue
    cases = []
    for index, case in enumerate(selected):
        request = case["params"]
        with contextlib.redirect_stdout(io.StringIO()):
            token = push_classical_request(request.copy())
            try:
                predict = PerChart(request.copy()).getPredict()
                rows = predict.getPrimaryDirection()
                sky = predict.getPrimaryDirection3D()
            finally:
                pop_classical_request(token)
        cases.append({"name": case["name"], "params": request, "rows": rows,
                      "points": sky["points"], "circles": sky["circles"],
                      "frame": sky["frame"], "labelTurn": sky.get("labelTurn", 0)})
        if index % 20 == 0 or index + 1 == len(selected):
            print(f"{suite}: {index + 1}/{len(selected)}", flush=True)
    output["suites"][suite] = cases
    destination.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":"))
                           + "\n", encoding="utf-8")
