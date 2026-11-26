"""Independent v3.14 zhufang captures; never reads native outputs.

python -B scripts/audit/record-v314-zhufang.py <reference-root> <output>
"""
import contextlib
from datetime import datetime,timedelta
import hashlib
import io
import json
from pathlib import Path
import sys

sys.dont_write_bytecode=True
sys.stdout.reconfigure(encoding="utf-8")
if len(sys.argv)!=3:
    raise SystemExit("usage: record-v314-zhufang.py <reference-root> <output>")
root=Path(sys.argv[1]).resolve()
sys.path[:0]=[str(root/"astropy"),str(root/"flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.zhufang_arts import build_zhufang,human_design,gate_line,letter_index,degree_almuten
    from astrostudy.perchart import push_classical_request,pop_classical_request

files=["astropy/astrostudy/zhufang_arts.py","astropy/astrostudy/astroextra_parts/common.py",
       "astropy/astrostudy/astroextra_parts/progressions.py","flatlib-ctrad2/flatlib/dignities/tables.py"]
data={"source":"v3.14.0 b22bf2d0 zhufang_arts", "sourceSha256":{
    name:hashlib.sha256((root/name).read_bytes()).hexdigest() for name in files},"cases":[]}
base={"date":"1990/01/01","time":"12:00:00","zone":"+08:00","lat":"30n00","lon":"120e00","hsys":1}
births=[("north",{}),("south",{"date":"2024/04/05","time":"05:06:00","zone":"+10:00","lat":"33s52","lon":"151e12"}),
        ("bce",{"date":"-44/03/15","time":"13:20:00","zone":"+01:00","lat":"41n54","lon":"12e30","ad":-1}),
        ("reform-before",{"date":"1582/10/04","zone":"+00:00"}),
        ("reform-after",{"date":"1582/10/15","zone":"+00:00"}),
        ("polar-summer",{"date":"2000/06/21","lat":"70n00","lon":"20e00","hsys":0}),
        ("polar-winter",{"date":"2000/12/21","lat":"70n00","lon":"20e00","hsys":0}),
        ("leap-midnight",{"date":"2000/02/29","time":"00:00:00","zone":"+00:00","lat":"0n00","lon":"0e00","hsys":24})]
inputs=[]
for name,patch in births:
    for node in [0,1]:
        for quadrant in [1,2,3]:
            inputs.append((f"{name}-node{node}-q{quadrant}",{**base,**patch,"hdTrueNode":node,"spiritQuadrant":quadrant}))
for name,patch in [("equal-mc",{"hsys":8}),("sunshine",{"hsys":17}),
                   ("south-reading",{"lat":"33s52","southchart":1}),
                   ("sidereal-ignored",{"zodiacal":1,"siderealAyanamsa":"raman"}),
                   ("topocentric-moon",{"topocentricMoon":1}),
                   ("classical-sect",{"tradition":1,"sectBuffer":"ptolemy5"})]:
    inputs.append((name,{**base,**patch}))
for index,(name,params) in enumerate(inputs):
    with contextlib.redirect_stdout(io.StringIO()):
        token=push_classical_request(params.copy())
        try: result=build_zhufang(params.copy())
        finally: pop_classical_request(token)
    if not result.get("humanDesign") or not result.get("spiritNames"):
        raise RuntimeError(f"Reference capture unavailable: {name}")
    data["cases"].append({"name":name,"params":params,"result":result})
    if index%10==0: print(f"zhufang {index+1}/{len(inputs)}",flush=True)

# Find real birth charts for every classification branch, using only the
# independent reference. Save complete charts, not synthesized activations.
types={case["result"]["humanDesign"]["type"] for case in data["cases"]}
authorities={case["result"]["humanDesign"]["authority"] for case in data["cases"]}
all_types={"generator","manifestingGenerator","manifestor","projector","reflector"}
all_authorities={"emotional","sacral","splenic","ego","self","mental","lunar"}
for index in range(4000):
    if types==all_types and authorities==all_authorities: break
    moment=datetime(1970,1,1)+timedelta(days=index*7,hours=index%24,minutes=(index*13)%60)
    params={**base,"date":moment.strftime("%Y/%m/%d"),"time":moment.strftime("%H:%M:%S"),"zone":"+00:00"}
    with contextlib.redirect_stdout(io.StringIO()): model=human_design(params)
    if model["type"] in types and model["authority"] in authorities: continue
    name=f"classification-{model['type']}-{model['authority']}"
    with contextlib.redirect_stdout(io.StringIO()):
        token=push_classical_request(params.copy())
        try: result=build_zhufang(params.copy())
        finally: pop_classical_request(token)
    if not result.get("humanDesign") or not result.get("spiritNames"): raise RuntimeError(name)
    data["cases"].append({"name":name,"params":params,"result":result})
    types.add(model["type"]);authorities.add(model["authority"])
    print(f"Recorded {name} from {moment.isoformat()}",flush=True)
if types!=all_types or authorities!=all_authorities:
    raise RuntimeError(f"Missing real classification samples: {all_types-types}, {all_authorities-authorities}")

# Every gate-line boundary, both sides and exact, including negative wraps.
data["gates"]=[]
for cell in range(384):
    for offset in [-1e-8,0,1e-8]:
        lon=302+cell*0.9375+offset
        gate,line=gate_line(lon)
        data["gates"].append({"lon":lon,"gate":gate,"line":line})
for lon in [-720,-360,-0.00000001,0,360,720,1080]:
    gate,line=gate_line(lon)
    data["gates"].append({"lon":lon,"gate":gate,"line":line})
data["almuten"]=[]
for degree in range(360):
    for offset in [-1e-8,0,1e-8]:
        lon=degree+offset
        planet,score=degree_almuten(lon)
        data["almuten"].append({"lon":lon,"planet":planet,"score":score})
data["letters"]=[{"lon":lon,"asc":asc,"index":letter_index(lon,asc)}
    for lon in [-1e-8,0,0.999999999,1,21.99999999,22,359.99999999,360,720]
    for asc in [0,0.999999999,1,21.99999999,22,359.99999999,360]]
Path(sys.argv[2]).write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
print(f"Recorded {len(data['cases'])} complete cases, {len(data['gates'])} gate boundaries, {len(data['almuten'])} degree scores and {len(data['letters'])} letters.")
