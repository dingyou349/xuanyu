"""Capture v3.13.2 PerChart inputs for synthetic Guolao life-degree cases."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_ROOT", str(Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")))
revision = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
subprocess.run(["git", "diff", "--exit-code", revision, "--", "astropy", "flatlib-ctrad2"], cwd=reference, check=True, stdout=subprocess.DEVNULL)
sys.dont_write_bytecode = True
sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
from astrostudy import astroextra, perchart
cases=[]
for date, time, lat, lon, zone in [("2024/06/21","04:50:00","31n14","121e28","+08:00"), ("2000/01/01","23:30:00","33s52","151e12","+11:00")]:
 for su in (0,1,2,3,4,5,6,7,8):
  for sunrise in ("center","apparent"):
   p={"date":date,"time":time,"lat":lat,"lon":lon,"zone":zone,"hsys":0,"ad":1,"doubingSu28":su,"guolaoLifeMode":"yumao","sunriseMode":sunrise,"zodiacal":1 if su == 4 else 0,"guolaoZhengSidereal":1 if su == 4 else 0}
   pc=perchart.PerChart(astroextra.base_params(p))
   chart=pc.getChartObj()
   sun=next(x for x in chart["objects"] if x.id=="Sun")
   rows=[{"name":x.name,"ra":x.ra,"lon":x.lon} for x in chart["fixedStarSu28"]]
   objects=[{"id":x.id,"su28":getattr(x,"su28",None)} for x in chart["objects"]]
   cases.append({"id":f"{date}-{su}-{sunrise}","params":p,"displayCoord":chart["displayCoord"],"sun":{k:getattr(sun,k) for k in ("lon","ra")},"sunRiseTime":pc.getSunRiseTime()["timeStr"],"stars":rows,
                 "objects":objects,"doubingSigns":chart["signsRaDoubingSu28"]})
   print(cases[-1]["id"],flush=True)
out={"reference":"v3.13.2 "+revision,"sourceSha256":hashlib.sha256((reference / "astropy/astrostudy/perchart_parts/su28.py").read_bytes()).hexdigest(),"cases":cases}
output=repo / "rust/horosa-contract/test-data/guolao-chart-input-v3132.json"
output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
