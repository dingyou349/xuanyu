"""Re-record existing five arc and one raw comparison-score inputs from unchanged Python source.
This is direct Python/domain evidence, not an HTTP or Java/BFF observation.
"""
from pathlib import Path
import contextlib, copy, gzip, hashlib, io, json, os, sys
ROOT=Path(__file__).resolve().parents[2]
REF=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE=ROOT/".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
OUTPUT=ROOT/"rust/horosa-western/test-data/western-inline-current-source.json.gz"
sys.dont_write_bytecode=True
sys.path[:0]=[str(REF/"astropy"),str(REF/"flatlib-ctrad2"),str(SITE)]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
paths=["astropy/astrostudy/perchart.py","astropy/astrostudy/perpredict.py","astropy/astrostudy/solararc.py","astropy/astrostudy/astroextra_parts/relative.py","astropy/astrostudy/modern/chartcomp.py","flatlib-ctrad2/flatlib/chart.py"]
before={p:sha(REF/p) for p in paths}
with contextlib.redirect_stdout(io.StringIO()):
 import jsonpickle, swisseph
 from astrostudy.perchart import PerChart,push_classical_request,pop_classical_request
 from astrostudy.perpredict import PerPredict
 from astrostudy import solararc
 from astrostudy.astroextra_parts.relative import score_relative_comp
 from flatlib.datetime import Datetime
 def primitive(v):return json.loads(jsonpickle.encode(v,unpicklable=False))
 comp={"outToInAsp":[{"id":"Sun","objects":[{"id":"Moon","aspect":0,"orb":1.0}]}],"inToOutAsp":[]}
 score_input={"comp":comp}
 score=primitive(score_relative_comp(copy.deepcopy(comp)))
 bj={"date":"1990/03/15","time":"12:30:00","zone":"+08:00","lat":"39N54","lon":"116E28","hsys":3}
 south={"date":"2024/04/05","time":"05:06:00","zone":"-08:00","lat":"57S52","lon":"124W46","hsys":3}
 cases=[]
 for name,birth,source,retro in [("bj_tropical",bj,"Sun",False),("bj_node_retro",bj,"Sun",True),("bj_fagan",dict(bj,hsys=10,zodiacal=1,siderealAyanamsa="fagan_bradley"),"Sun",False),("south",south,"Sun",False),("moon_arc",bj,"Moon",False)]:
  swisseph.close()
  request=dict(birth,targetDate="2026/10/15",targetTime="15:20:30",dirZone="+11:00" if name=="south" else "+08:00",arcSource=source,nodeRetrograde=retro,orb=1.0)
  token=push_classical_request(copy.deepcopy(request))
  try:
   per=PerChart(copy.deepcopy(birth))
   target=Datetime(request["targetDate"],request["targetTime"],request["dirZone"])
   raw=solararc.compute(per.chart,target,1.0,retro,source)
   predictor=PerPredict(per)
   final=predictor.getSolarArcByDate("2026/10/15 15:20:30",1.0,retro,request["dirZone"]) if source=="Sun" else predictor.getPlanetaryArcByDate("2026/10/15 15:20:30",1.0,retro,source,request["dirZone"])
   obj=lambda arr,id:next(o for o in arr if o.id==id)
   natal=obj(list(per.chart.objects)+list(per.chart.angles),source).lon
   direct=obj(raw["objects"],source).lon
   cases.append({"id":name,"request":request,"natalArcLon":natal,"arc":(direct-natal)%360,"rawCompute":primitive(raw),"final":primitive(final)})
  finally:pop_classical_request(token)
after={p:sha(REF/p) for p in paths}
assert before==after
result={"scope":"actual unchanged Python functions, not HTTP or Java/BFF", "sourceBuildVerified":False,"sourceUnchanged":True,"sourceHashes":before,"swissephVersion":swisseph.version,"swissephModuleSha256":sha(Path(swisseph.__file__)),"recorderSha256":sha(Path(__file__)),"rawRelativeScore":{"request":score_input,"result":score},"solarArcCases":cases}
with OUTPUT.open("xb") as stream:stream.write(gzip.compress((json.dumps(result,ensure_ascii=False,allow_nan=False)+"\n").encode(),mtime=0))
print(json.dumps({"solarArcCases":len(cases),"rawScore":score["score"],"output":str(OUTPUT),"sha256":sha(OUTPUT)}))
