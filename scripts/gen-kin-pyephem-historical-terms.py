"""True PyEphem term ephemeris for kintaiyi.distancejq's domain fallback.

The source's out-of-UI-domain distance uses its own ecliptic_lon/sta/iteration
functions, not Swiss term times. Execute those unmodified source functions,
then apply its +8-hour civil-minute formatting. Production Rust reads this
small ephemeris table, never a Python process or recorded chart result.
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import ast
import hashlib
import json
import struct
import sys


def load_source(source):
    global namespace
    import math
    import ephem
    from ephem import Sun, Ecliptic, Equatorial
    namespace={"math":math,"Sun":Sun,"Ecliptic":Ecliptic,"Equatorial":Equatorial}
    tree=ast.parse(Path(source).read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node,ast.FunctionDef) and node.name in ("ecliptic_lon","sta","iteration"):
            exec(compile(ast.Module(body=[node],type_ignores=[]),source,"exec"),namespace)


def year_terms(year):
    import ephem
    start=ephem.Date(f"{year:04d}/01/01 00:00:00")
    cursor=ephem.Date(float(start)-2)
    output=[]
    for _ in range(27):
        index=(namespace["sta"](cursor)+1)%24
        cursor=namespace["iteration"](cursor,namespace["sta"])
        local=ephem.Date(float(cursor)+1/3).tuple()
        y,m,d,h,mi=map(int,local[:5])
        if y==year:
            jdn=int(ephem.julian_date(ephem.Date((y,m,d,0,0,0)))+0.5)
            output.append((jdn,h*60+mi,(index+5)%24))
        elif y>year and not (year==-1 and y<0):
            break
    return output


if __name__=="__main__":
    root=Path(__file__).resolve().parents[1]
    source=root/".data/upstream-v3.12.0/vendor/kintaiyi/src/kintaiyi/jieqi.py"
    years=list(range(-13201,0))+list(range(9999,17193))
    rows=[]
    with ProcessPoolExecutor(max_workers=8,initializer=load_source,initargs=(str(source),)) as pool:
        for i,values in enumerate(pool.map(year_terms,years,chunksize=20)):
            rows.extend(values)
            if i%500==0:print(f"source PyEphem year {i}/{len(years)}",flush=True)
    rows=sorted(set(rows))
    blob=b"PYQT"+struct.pack("<HI",1,len(rows))+b"".join(struct.pack("<iHB",*row) for row in rows)
    target=root/"rust/horosa-bazi/data/kin-pyephem-historical-terms.bin"
    target.write_bytes(blob)
    metadata={"source":"v3.12 kintaiyi/jieqi.py ecliptic_lon+sta+iteration","sourceSha256":hashlib.sha256(source.read_bytes()).hexdigest(),"records":len(rows),"bytes":len(blob),"sha256":hashlib.sha256(blob).hexdigest()}
    target.with_suffix(".json").write_text(json.dumps(metadata,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(metadata),flush=True)
