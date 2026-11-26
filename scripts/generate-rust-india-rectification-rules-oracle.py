#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Independent actual StarQue Windows Python rectification rule execution.
This imports rectification.py and executes its real functions; never Rust output.
"""
from __future__ import annotations
import hashlib
import importlib.util
import json
from pathlib import Path
import random

REPO = Path(__file__).resolve().parents[1]
WIN = Path(r"C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows")
CANDIDATES = [
    WIN / "local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astropy/astrostudy/india/rectification.py",
    WIN / "astropy/astrostudy/india/rectification.py",
]
SOURCE = next((p for p in CANDIDATES if p.exists()), None)
if SOURCE is None:
    raise RuntimeError("Actual StarQue Windows rectification.py not present")
spec = importlib.util.spec_from_file_location("starque_original_rectification", SOURCE)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
rng = random.Random(20261012)
cases = []

def add(method, params):
    try:
        if method == "ishta_kaal":
            expected = mod.ishta_kaal(params["minutes"])
        elif method == "pranapada_verdict":
            expected = mod.pranapada_verdict(params["pp"], params["lagna"], params["moon"])
        elif method == "rp_hit_score":
            expected = mod.rp_hit_score(params["candidateLords"], params["rpSet"], params["rpSource"])
        elif method == "event_score":
            expected = mod.event_score(params["kind"], params["lordHouses"], params["customHouses"])
        elif method == "resolution_diagnostics":
            expected = mod.resolution_diagnostics(params["lagnaLons"], params["stepSeconds"])
        elif method == "merge_runs":
            expected = mod.merge_runs(params["samples"], params["key"])
        elif method == "combine_scores":
            expected = mod.combine_scores(params["ppScore"], params["rpScore"], params["events"], params["weights"])
        else:
            raise RuntimeError(method)
        cases.append({"id": f"{method}-{len(cases):04d}","method":method,"params":params,"expected":expected})
    except Exception as e:
        cases.append({"id": f"{method}-{len(cases):04d}","method":method,"params":params,
                      "errorType": type(e).__name__})

for v in [-1440,-119.9,-60,-25,-24,-1,-0.02,0,0.02,1,9,23.999,24,59.5,60,1440,10000, "2.5", "-12", "1e2"]:
    add("ishta_kaal",{"minutes":v})
for _ in range(55):
    add("ishta_kaal",{"minutes":round(rng.uniform(-3000,3000),6)})
for lagna in [0,25.7,359.999,125.11,-390]:
    for house in range(1,13):
        pp = lagna + 30*(house-1)+2.5
        add("pranapada_verdict",{"pp":pp,"lagna":lagna,"moon":None})
        add("pranapada_verdict",{"pp":pp,"lagna":lagna,"moon":lagna+30*((house+2)%12)})
for _ in range(72):
    add("pranapada_verdict",{"pp":rng.uniform(-720,720),
        "lagna":None if rng.randrange(7)==0 else rng.uniform(-720,720),
        "moon":None if rng.randrange(7)==0 else rng.uniform(-720,720)})
lords=["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu",None]
for _ in range(225):
    candidates={k:rng.choice(lords) for k in ("signLord","starLord","subLord")}
    rp=[rng.choice(lords) for _ in range(rng.randrange(0,12))]
    add("rp_hit_score",{"candidateLords":candidates,"rpSet":rp,
        "rpSource":rng.choice(["anchor","candidate","custom","invalid"])})
for kind in ["marriage","wealth","children","career","illness","travel","custom","unknown","death"]:
    for i in range(18):
        houses={lv:[rng.randrange(1,13) for _ in range(rng.randrange(0,8))] for lv in ("maha","antar","pratyantar")}
        custom=[rng.randrange(-3,17) for _ in range(rng.randrange(0,10))]
        add("event_score",{"kind":kind,"lordHouses":houses,"customHouses":custom})
for _ in range(108):
    vals=[None if rng.random()<0.13 else rng.uniform(-720,720) for _ in range(rng.randrange(0,35))]
    add("resolution_diagnostics",{"lagnaLons":vals,"stepSeconds":rng.choice([1,3,10,30,60,120,600,1800])})
for _ in range(103):
    vals=[rng.choice(["Sun","Moon","Venus",None,3,4]) for _ in range(rng.randrange(0,38))]
    add("merge_runs",{"samples":[{"lagnaSubLord":v,"id":idx} for idx,v in enumerate(vals)],"key":"lagnaSubLord"})
for _ in range(146):
    es=[{"available":rng.random()>0.24,"score":rng.choice([0,1,2,3,4,5,6])} for _ in range(rng.randrange(0,8))]
    weights=None if rng.random()<0.7 else {k:rng.choice([0,0.25,1,1.5,2,3,-0.5]) for k in ("pranapada","rp","events")}
    add("combine_scores",{"ppScore":rng.choice([-1,0,1]),"rpScore":rng.randrange(0,7),
        "events":es,"weights":weights})
out={"source":"Windows StarQue Python rectification.py (actual executed pure methods)",
     "sourceSha256":hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
     "cases":cases}
dest=REPO/"web/src-tauri/test-data/india-rectification-rules-source-oracle.json"
dest.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+"\n",encoding="utf-8")
print("Original Python executed",len(cases),"cases, errors",sum("errorType" in c for c in cases),
      "sha256",out["sourceSha256"],"output",dest)
