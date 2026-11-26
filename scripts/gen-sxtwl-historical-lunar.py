"""Reproducible sxtwl lunar ephemeris for kin's signed-year source domain.

The source passes literal signed years into sxtwl (astronomical in that API),
independently of kin_year_domain's historical-year pillars. Preserve that
source behavior, without modifying Java NongLi or the UI calendar.

Ancient calendar regimes are isolated in one source process per civil month;
a continuous multi-century sweep can otherwise retain native SSQ state.
Every successful source day is recorded. No chart/Rust data is used.

SXLU v2: header <4sHI>, records <iiiBBB> = raw-year JDN, valid-through JDN,
lunar year, lunar month, leap flag, lunar day at the checkpoint.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import ctypes
import hashlib
import json
import struct
import subprocess
import sys
import sxtwl

if sys.platform == "win32":
    ctypes.windll.kernel32.SetErrorMode(3)


def jdn(y, m, d):
    a = (14-m)//12
    yy, mm = y+4800-a, m+12*a-3
    value = d+(153*mm+2)//5+365*yy+yy//4
    return value-yy//100+yy//400-32045 if (y,m,d)>=(1582,10,15) else value-32083


def source_row(day):
    key=jdn(day.getSolarYear(),day.getSolarMonth(),day.getSolarDay())
    return (key,key,day.getLunarYear(),day.getLunarMonth(),int(day.isLunarLeap()),day.getLunarDay())


if len(sys.argv)>1 and sys.argv[1]=="--month":
    y,m,start=map(int,sys.argv[2:5])
    day=sxtwl.fromSolar(y,m,start)
    while day.getSolarYear()==y and day.getSolarMonth()==m:
        # The final TRY line identifies a native failing source day. getLunarDay
        # itself is safe and lets the parent skip exactly the unreadable lunar
        # month, then resume at its next new moon rather than dropping a year.
        print("TRY",day.getSolarYear(),day.getSolarMonth(),day.getSolarDay(),day.getLunarDay(),flush=True)
        print("ROW",json.dumps(source_row(day)),flush=True)
        day=day.after(1)
    sys.exit(0)


def ancient_month(pair):
    y,m=pair
    day=sxtwl.fromSolar(y,m,1)
    out=[]
    excluded=[]
    while day.getSolarYear()==y and day.getSolarMonth()==m:
        command=[sys.executable,"-X","utf8",__file__,"--month",str(y),str(m),str(day.getSolarDay())]
        result=subprocess.run(command,capture_output=True,text=True,encoding="utf-8")
        last=None
        for line in result.stdout.splitlines():
            if line.startswith("ROW "):out.append(tuple(json.loads(line[4:])))
            elif line.startswith("TRY "):last=tuple(map(int,line.split()[1:]))
        if result.returncode==0:break
        if last is None:raise RuntimeError(f"source worker failed before identifying its date: {y}/{m}: {result.stderr}")
        fy,fm,fd,lunar_day=last
        failed=sxtwl.fromSolar(fy,fm,fd)
        following=failed.after(max(1,30-lunar_day))
        if following.getLunarDay()!=1:following=following.after(1)
        first=jdn(fy,fm,fd)
        end=jdn(following.getSolarYear(),following.getSolarMonth(),following.getSolarDay())-1
        excluded.append((first,end))
        day=following
    return out,excluded


if __name__=="__main__":
    rows=[]
    excluded=[]
    # These source regimes are safe to traverse directly. Modern 1..9999 is
    # served by the existing original Shouxing/UI port and remains unchanged.
    for first,last in [(-13200,-721),(-100,0),(10000,17191)]:
        for year in range(first,last+1):
            day=sxtwl.fromSolar(year,1,1)
            yearly=[]
            while day.getSolarYear()==year:
                yearly.append(source_row(day))
                day=day.after(max(1,30-day.getLunarDay()))
                if day.getSolarYear()==year and day.getLunarDay()!=1:day=day.after(1)
            end_jdn=jdn(year+1,1,1)-1
            for i,row in enumerate(yearly):
                valid_end=yearly[i+1][0]-1 if i+1<len(yearly) else end_jdn
                rows.append((row[0],valid_end,*row[2:]))
            if year%1000==0:print(f"sxtwl lunar year {year}",flush=True)
    # Isolate ancient calendar regimes: the bundled native library caches
    # mutable SSQ state globally; sweeping centuries in one process can leave
    # getters with stale state. A real chart is also an independent request.
    pairs=[(y,m) for y in range(-720,-100) for m in range(1,13)]
    with ThreadPoolExecutor(max_workers=8) as workers:
        for i,(values,failures) in enumerate(workers.map(ancient_month,pairs)):
            rows.extend(values);excluded.extend(failures)
            if i%500==0:print(f"sxtwl ancient month {i}/{len(pairs)}",flush=True)
    rows=sorted(set(rows))
    blob=b"SXLU"+struct.pack("<HI",2,len(rows))+b"".join(struct.pack("<iiiBBB",*row) for row in rows)
    root=Path(__file__).resolve().parents[1]
    target=root/"rust/horosa-bazi/data/sxtwl-historical-lunar.bin"
    target.write_bytes(blob)
    metadata={"source":"sxtwl 2.0.7 fromSolar lunar getters","ranges":[[-13200,0],[10000,17191]],"records":len(rows),"bytes":len(blob),"sha256":hashlib.sha256(blob).hexdigest(),"sourceNativeErrorIntervals":sorted(set(excluded))}
    target.with_suffix(".json").write_text(json.dumps(metadata,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({k:v for k,v in metadata.items() if k!="sourceNativeErrorIntervals"}),flush=True)
