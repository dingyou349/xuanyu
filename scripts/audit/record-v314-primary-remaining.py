"""Capture the remaining 3.14 primary inputs from the independent reference.

python -B scripts/audit/record-v314-primary-remaining.py <reference-root> <output> [suite ...]
Old fixtures remain unchanged. Sources and exact requests are retained. Native
outputs are never read by this recorder. Rows retain reference source order.
"""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.stdout.reconfigure(encoding="utf-8")
if len(sys.argv) < 3:
    raise SystemExit("usage: record-v314-primary-remaining.py <reference-root> <output> [suite ...]")
reference = Path(sys.argv[1]).resolve()
repo = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

source_files = ["astropy/astrostudy/perpredict.py",
                "flatlib-ctrad2/flatlib/predictives/primarydirections.py",
                "flatlib-ctrad2/flatlib/ephem/swe.py"]
output = {"source": "v3.14.0 b22bf2d0 PerPredict and PrimaryDirections",
          "sourceSha256": {name: hashlib.sha256((reference / name).read_bytes()).hexdigest()
                           for name in source_files},
          "additionalSourceSha256": {
              "astropy/astrostudy/pd_engine.py": hashlib.sha256(
                  (reference / "astropy/astrostudy/pd_engine.py").read_bytes()).hexdigest()},
          "suites": {}}
destination = Path(sys.argv[2])
if sys.argv[3:] and destination.exists():
    previous = json.loads(destination.read_text(encoding="utf-8"))
    if previous["sourceSha256"] != output["sourceSha256"]:
        raise SystemExit("Reference sources changed; do not mix revisions.")
    if previous.get("additionalSourceSha256", output["additionalSourceSha256"]) != output["additionalSourceSha256"]:
        raise SystemExit("Reference time-key source changed; do not mix revisions.")
    previous["additionalSourceSha256"]=output["additionalSourceSha256"]
    output = previous

stems = ["primary-mundane-alcabitius", "primary-mundane-ecliptic", "primary-mundane-hour",
         "primary-mundane-placidus", "primary-mundane-position-circle", "primary-mundane-topocentric",
         "primary-neo", "primary-new-circles-mundane", "primary-new-circles-zodiacal",
         "primary-semiarc-zodiacal", "primary-regio-zodiacal", "primary-under-pole-zodiacal",
         "primary-zodiacal-position-prior", "primary-mundane-alcabitius-regression",
         "primary-placidus-prior-cases", "primary-timekeys-table", "primary-year-days-table"]
inputs = {}
for stem in stems:
    path = repo / "rust/horosa-western/test-data" / (stem + "-v313.json")
    inputs[stem] = json.loads(path.read_text(encoding="utf-8"))["cases"]
for stem in ["mundane-projection-dispatch", "mundane-sidereal", "mundane-aspect-selection"]:
    path = repo / "rust/horosa-western/test-data" / (stem + "-v312.json")
    inputs[stem] = json.loads(path.read_text(encoding="utf-8"))

base = {"date":"1990-01-01","time":"12:00:00","zone":"+08:00",
        "latitude":39.9,"longitude":116.4,"gender":"male"}
extra = {**base,"pdYears":50,"pdaspects":[0,90],
         "pdSignificators":["Desc","IC","Spirit","Syzygy","Cusps","Stars","Lots"],
         "pdPromissorTypes":["cusps","stars","lots"]}
inputs["sky-extra-v314"] = [{"name": "b01", "params": base, "captureSky": True},
                              {"name": "b01-extra-roster", "params":extra,"captureSky":True}]
inputs["projection-static-v314"] = []
for projection in ["zodiacal","ra_direct"]:
    for aspects in [[0],[0,60,90]]:
        inputs["projection-static-v314"].append({"name":f"{projection}-{'-'.join(map(str,aspects))}",
            "params":{"date":"1990/03/15","time":"12:30:00","zone":"+08:00","lat":"39N54","lon":"116E28",
                      "hsys":1,"pdtype":0,"pdProjection":projection,"pdYears":30,"pdaspects":aspects,
                      "pdDirect":True,"pdConverse":True}})
options = [("stars_sig",["Stars"],[]),("stars_prom",[],["stars"]),("lots_sig",["Lots"],[]),
           ("lots_prom",[],["lots"]),("cusps_sig",["Cusps"],[]),("cusps_prom",[],["cusps"]),
           ("spirit",["Spirit","Desc","IC"],[]),("mixed",["Lots","Cusps"],["stars"])]
for mode in ["south","sidereal"]:
    selected=[]
    for name,significators,promissors in options:
        request={"date":"1990/03/15","time":"12:30:00","zone":"+08:00","lat":"39N54","lon":"116E28",
                 "hsys":1,"pdYears":15,"pdaspects":[0],"pdDirect":True,"pdConverse":True,
                 "pdProjection":"ptolemy","pdtype":0,"pdSignificators":significators,"pdPromissorTypes":promissors}
        if mode=="south":
            request.update(date="2024/04/05",time="05:06:00",zone="-08:00",lat="57S52",lon="124W46")
        else:
            request.update(zodiacal=1,siderealAyanamsa="fagan_bradley")
        selected.append({"name":f"{mode}_{name}","params":request})
    inputs["optional-"+mode+"-v314"]=selected

unknown=set(sys.argv[3:])-inputs.keys()
if unknown:
    raise SystemExit("Unknown suite: "+", ".join(sorted(unknown)))
for suite,selected in inputs.items():
    if sys.argv[3:] and suite not in sys.argv[3:]:
        continue
    captures=[]
    for index,case in enumerate(selected):
        request=case["params"]
        needs_sky=case.get("captureSky") or case["name"].startswith("sky-") or (case.get("rows") and isinstance(case["rows"][0],dict)) or any(key in case for key in ["points","termPoints","circles","frame"])
        reference_request={**request,"lat":request.get("lat",request.get("latitude")),"lon":request.get("lon",request.get("longitude"))}
        with contextlib.redirect_stdout(io.StringIO()):
            token=push_classical_request(reference_request.copy())
            try:
                predict=PerChart(reference_request.copy()).getPredict()
                # Some old files are captures of the 3D endpoint, which deliberately
                # ignores the separate bounds/release framework dispatch.
                sky=predict.getPrimaryDirection3D() if needs_sky else None
                is_sky=case.get("captureSky") or (case.get("rows") and isinstance(case["rows"][0],dict)) or case["name"].startswith("sky-")
                if is_sky:
                    rows=[[row["arc"],row["prom"],row["sig"],row["cat"],row["date"]] for row in sky["rows"]]
                else:
                    rows=predict.getPrimaryDirection()
            finally:
                pop_classical_request(token)
        capture={"name":case["name"],"params":request,"rows":rows}
        if reference_request!=request:
            capture["referenceParams"]=reference_request
        for key in ["group"]:
            if key in case:
                capture[key]=case[key]
        if needs_sky:
            for key in ["points","circles","frame"]:
                if key in case or case.get("captureSky"):
                    capture[key]=sky[key]
            if "termPoints" in case:
                capture["termPoints"]={id:sky["points"][id] for id in case["termPoints"]}
            capture["labelTurn"]=sky.get("labelTurn",0)
        captures.append(capture)
        if index%20==0 or index+1==len(selected):
            print(f"{suite}: {index+1}/{len(selected)}",flush=True)
    output["suites"][suite]=captures
    destination.write_text(json.dumps(output,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
