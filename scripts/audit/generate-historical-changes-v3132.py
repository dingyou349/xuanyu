"""Record the changed 3.13.2 fields for existing historical regression inputs.

The older full-response fixtures remain the oracle for all other fields. This
script executes the tagged upstream Python implementation with their synthetic
inputs and stores only the changed sunrise/sunset and Pars Eros values.
"""
import hashlib
import json
import os
import re
from pathlib import Path
import subprocess
import sys
import warnings

repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_ROOT", str(
    Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows"
    / "local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")))
revision = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
subprocess.run(["git", "diff", "--exit-code", revision, "--", "astropy", "flatlib-ctrad2",
                "astrostudyui/src/utils/primaryDirectionSync.js"],
               cwd=reference, check=True, stdout=subprocess.DEVNULL)
sys.dont_write_bytecode = True
sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
warnings.filterwarnings("ignore", category=DeprecationWarning, module="jsonpickle")
import jsonpickle
from astrostudy.perchart import PerChart
from astrostudy.astroextra_parts.progressions import build_draconic, build_harmonic, build_relocation
from flatlib.geopos import GeoPos


def plain(value):
    return json.loads(jsonpickle.encode(value, unpicklable=False))


def changed(chart, lots):
    eros = next(item for item in plain(lots) if item.get("id") == "Pars Eros")
    return {"sunRiseTime": chart.getSunRiseTime()["timeStr"],
            "sunSetTime": chart.getSunSetTime()["timeStr"], "eros": eros}


bce_input = json.loads((repo / "rust/astrostudycn/test-data/release-v312-bce-astrology.json").read_text(encoding="utf-8"))
bce = {}
for case in bce_input["cases"]:
    params = dict(case["params"])
    params.setdefault("doubingSu28", 0)  # Java ChartController injects this default.
    pc = PerChart(params)
    bce[case["id"]] = changed(pc, pc.getPars(pc.chart))
    print(case["id"], flush=True)

civil_input = json.loads((repo / "rust/horosa-contract/tests/fixtures/release-v312-western-civil.json").read_text(encoding="utf-8"))
civil = {}
for case in civil_input["cases"]:
    data = dict(case["referenceParams"])
    kind = case["kind"]
    if kind == "chart3d":
        continue
    if kind in ("draconic", "harmonic", "relocation"):
        result = plain({"draconic": build_draconic, "harmonic": build_harmonic,
                        "relocation": build_relocation}[kind](data))
        nested = result["chart"]
        civil[case["id"]] = {"chart": {"sunRiseTime": nested["chart"]["sunRiseTime"],
                                          "sunSetTime": nested["chart"]["sunSetTime"],
                                          "eros": next(x for x in nested["lots"] if x["id"] == "Pars Eros")}}
        if kind == "draconic":
            civil[case["id"]]["draconicHouses"] = nested["params"]["draconicHouses"]
    elif kind == "lunarreturn":
        data["tradition"] = False
        pc = PerChart(data)
        params = {"date": data["date"], "time": data["time"], "zone": data.get("dirZone", data["zone"]),
                  "lat": data["dirLat"], "lon": data["dirLon"], "hsys": data["hsys"],
                  "zodiacal": data.get("zodiacal", 0)}
        result = pc.getPredict().getLunarReturn(params, data["datetime"], GeoPos(data["dirLat"], data["dirLon"]))
        dirchart = PerChart(result["dirParams"])
        civil[case["id"]] = {"eros": next(x for x in plain(result["lots"]) if x["id"] == "Pars Eros"),
                             "dirChart": changed(dirchart, dirchart.getPars(dirchart.chart))}
    else:
        raise RuntimeError(f"unexpected fixture kind: {kind}")
    print(case["id"], flush=True)

sync_source = "astrostudyui/src/utils/primaryDirectionSync.js"
sync_text = (reference / sync_source).read_text(encoding="utf-8")
sync_match = re.search(r"export const PD_SYNC_REV = '([^']+)'", sync_text)
if sync_match is None:
    raise RuntimeError("upstream PD_SYNC_REV was not found")
files = [sync_source, "astropy/astrostudy/perchart_parts/timing.py", "astropy/astrostudy/perchart.py",
         "astropy/astrostudy/astroextra_parts/progressions.py", "astropy/astrostudy/perpredict.py"]
payload = {"reference": f"v3.13.2 {revision}",
           "sha256": {name: hashlib.sha256((reference / name).read_bytes()).hexdigest() for name in files},
           "pdSyncRev": sync_match.group(1), "bce": bce, "civil": civil}
out = repo / "rust/horosa-contract/tests/fixtures/historical-changes-v3132.json"
out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {len(bce)} BCE and {len(civil)} civil cases to {out}")
