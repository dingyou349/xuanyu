"""Run *unmodified* original Starque Qizheng scanner with real pyswisseph.

This builds an isolated source-AST environment because the complete original
Windows web process has many unrelated Flask/flatlib modules. No astronomical
functions, original evaluator bodies, original interval algebra, or actual
Swiss Ephemeris calls are mocked. Only HTTP guard validation is replaced by a
minimum geographical precheck performed here; invalid data is never used.

The original original qizheng_election_scan.py functions (including scan,
explain_at, QizhengMoment and all 11 evaluators) are compiled unchanged.
Original perchart star geometry, election_scan algebra and guolao_const tables
are also compiled unchanged. The 3rd-party pyswisseph wheel is installed only
in local .artifacts and is not submitted to git.
"""
import ast,hashlib,json,math,random,sys,types
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
STARQUE=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy")
sys.path.insert(0,str(ROOT/".artifacts/qizheng-original-python"))
import swisseph as swe

def selected(src,functions=(),classes=(),assigns=()):
 tree=ast.parse(src.read_text(encoding="utf8"))
 out=[]
 for node in tree.body:
  if isinstance(node,ast.FunctionDef) and node.name in functions:out.append(node)
  elif isinstance(node,ast.ClassDef) and node.name in classes:out.append(node)
  elif isinstance(node,ast.Assign) and any(isinstance(t,ast.Name) and t.id in assigns for t in node.targets):out.append(node)
 return out
def inject(env,src,**kwargs):
 nodes=selected(src,**kwargs)
 exec(compile(ast.Module(body=nodes,type_ignores=[]),str(src),"exec"),env)
 return len(nodes)
def build_source():
 env={"math":math,"swisseph":swe}
 gcfile=STARQUE/"guolao_const.py"
 gc_names=["SU28","_DUZHU_CYCLE","SU28_DEGREE_LORD","DIZHI","DIGNITY_TABLE",
 "HUAYAO_A","QIZHENG_SIGN_STATUS_RAW","QIZHENG_SPEED_SPEC"]
 gc={}
 inject(gc,gcfile,assigns=gc_names,functions=["qizheng_sign_statuses"])
 gc_module=types.SimpleNamespace(**gc)
 env["gc"]=gc_module

 per=STARQUE/"perchart.py"
 per_names=["MOIRA_STELLAR_ORDER","MOIRA_DISTAR_J2000","MOIRA_KAIXI_STELLAR_DEGREES",
 "MOIRA_AYAN_BASE_YMD","MOIRA_AYAN_BASE_DEG"]
 inject(env,per,assigns=per_names,
  functions=["_moira_ayanamsha","_moira_distar_lon","_moira_distar_lons"])

 astroextra=STARQUE/"astroextra.py"
 inject(env,astroextra,functions=["zone_value","date_time_from_jd"])

 elect=STARQUE/"election_scan.py"
 inject(env,elect,functions=["_jd_from","_norm360","norm_intervals",
  "iv_and","iv_or","iv_not","iv_xor","_find_flips","true_intervals"])

 kernel=STARQUE/"election_scan_kernel.py"
 inject(env,kernel,assigns=["GROUP_TYPES"],functions=["make_validate","make_tree_evaluator"])

 q=STARQUE/"qizheng_election_scan.py"
 program=selected(q,
  functions=["_zone_days","_dignity_of","_step_for","_eval_body_in_gong",
   "_eval_body_in_xiu","_eval_dignity","_eval_dignity_seven","_eval_deg_lord",
   "_eval_speed_state","_eval_combust","_lat_step","_eval_day_night",
   "_eval_asc_gong","_eval_body_rel","_lichun_jd","_eval_hua_lu","scan","explain_at"],
  classes=["QizhengScanContext","QizhengMoment"],
  assigns=["MAX_SPAN_DAYS","MAX_INTERVALS","QIZHENG_BODIES","_SWE","GONG_SEQ",
   "_BODY_ALIAS","_STEP_FAST","_STEP_SLOW","_LICHUN_CACHE","CONDITION_TYPES",
   "_EVALUATORS","_validate_tree","_eval_node"])
 assert len(program)==33,(len(program),[ast.unparse(n)[:25] for n in program])
 # Server boundary only; all actual scanner/QizhengMoment/Swiss code unmodified.
 module=types.ModuleType("websrv");guards=types.ModuleType("websrv._guards")
 guards.validate_geo=lambda req:None if (abs(float(req['gpsLat']))<=90
  and abs(float(req['gpsLon']))<=180) else {"err":"invalid_geo"}
 module._guards=guards;sys.modules["websrv"]=module;sys.modules["websrv._guards"]=guards
 exec(compile(ast.Module(body=program,type_ignores=[]),str(q),"exec"),env)
 return env

def run():
 env=build_source()
 randomizer=random.Random(2026101277)
 # Location/time boundary, two mansion schools, all eleven leaves, relational
 # and nested boolean groups. Each full original scan evaluates Swiss for real.
 days=["2000-01-01","2026-10-12","2025-02-03","2025-02-04","2030-03-20"]
 leaves=[
  ("body_in_gong",{"body":"日","values":["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"]}),
  ("body_in_xiu",{"body":"月","values":["角","亢","氐","房","心","尾","箕"]}),
  ("dignity",{"body":"火","values":["庙","旺","平"]}),
  ("dignity_seven",{"body":"水","values":["垣","庙","旺","乐","喜"]}),
  ("deg_lord",{"body":"月","values":["木","金","土"]}),
  ("speed_state",{"body":"金","state":"retro"}),
  ("combust",{"body":"水","mode":"fu"}),
  ("day_night",{"value":"day"}),
  ("asc_gong",{"values":["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"]}),
  ("body_rel",{"bodyA":"日","bodyB":"月","rel":"same"}),
  ("hua_lu",{"where":"gong","values":["戌","酉","申","未","午","巳","辰","卯","寅","丑","子","亥"]})
 ]
 cases=[]
 for i in range(180):
  date=days[i%len(days)]
  k,params=leaves[i%11]
  tree={"type":k,"params":params}
  if i%9==0:
   b,pr=leaves[(i+5)%11]
   tree={"type":["all","any","xor"][i//9%3],"conditions":[tree,{"type":b,"params":pr}]}
  if i%13==0:tree={"type":"not","conditions":[tree]}
  minutes=[20,45,120,175,360,480,690,885][(i//11)%8]
  # Keep manageable scans (Swiss ~small)
  endh=minutes//60;endm=minutes%60
  zone=["+08:00","-05:30","+00:00"][i%3]
  lat,lon=[(39.9,116.4),(51.5,-0.1),(66.0,25.0),(-33.9,151.2)][i%4]
  req={"startDate":date,"endDate":date,"startTime":"08:00:00",
   "endTime":f"{8+endh:02}:{endm:02}:00","zone":zone,
   "gpsLat":lat,"gpsLon":lon,"su28Mode":(2 if i%2==0 else 3),
   "nodeType":"true" if i%4==0 else "mean",
   "lilithType":"true" if i%6==0 else "mean",
   "conditions":tree}
  result=env["scan"](req)
  if "err" in result:raise RuntimeError(f"original scanner rejected valid: {i}: {result}")
  jd0=env["_jd_from"](date,req["startTime"],zone,1)
  jd1=env["_jd_from"](date,req["endTime"],zone,1)
  assert isinstance(result["intervals"],list)
  cases.append({"request":req,"startJd":jd0,"endJd":jd1,"scan":result})
  if i%6==0:
   detail=dict(req);detail["t"]=date+" 08:15"
   explained=env["explain_at"](detail)
   if "err" in explained:raise RuntimeError(f"original explain invalid: {i}: {explained}")
   cases[-1]["explain"]={"jd":env["_jd_from"](date,"08:15:00",zone,1),"result":explained}
  if (i+1)%15==0:print("source full Swiss real scans",i+1,flush=True)
 # Independent original Swiss boundary scans: 30-hour windows force
 # day/night, rising sign and Moon mansion transitions rather than only
 # always-true or always-false trivially short samples.
 from datetime import date as Date,timedelta
 long_cases=[
  ("day_night",{"value":"day"},"2026-10-12"),
  ("day_night",{"value":"night"},"2026-10-12"),
  ("asc_gong",{"values":["戌"]},"2026-10-12"),
  ("body_in_xiu",{"body":"月","values":["角"]},"2026-10-12"),
  ("deg_lord",{"body":"月","values":["木"]},"2026-10-12"),
  ("body_in_gong",{"body":"月","values":["戌"]},"2026-10-12"),
  ("dignity",{"body":"月","values":["庙"]},"2026-10-12"),
  ("dignity_seven",{"body":"月","values":["庙"]},"2026-10-12"),
  ("speed_state",{"body":"水","state":"stationary"},"2024-04-01"),
  ("combust",{"body":"水","mode":"fu"},"2026-10-12"),
  ("body_rel",{"bodyA":"日","bodyB":"月","rel":"opposite"},"2026-10-12"),
  ("hua_lu",{"where":"xiu","values":["角","亢"]},"2025-02-03"),
  ("body_in_xiu",{"body":"日","values":["心","尾","箕"]},"2025-02-04"),
 ]
 for idx,(kind,params,date) in enumerate(long_cases):
  for mode in [2,3]:
   after=(Date.fromisoformat(date)+timedelta(days=1)).isoformat()
   lat,lon=[(39.9,116.4),(66.0,25.0),(-33.9,151.2)][idx%3]
   req={"startDate":date,"endDate":after,"startTime":"04:00:00",
    "endTime":"10:00:00","zone":"+08:00" if idx%2==0 else "+00:00",
    "gpsLat":lat,"gpsLon":lon,"su28Mode":mode,
    "nodeType":"true" if mode==3 else "mean","lilithType":"mean",
    "conditions":{"type":kind,"params":params}}
   result=env["scan"](req)
   if "err" in result:raise RuntimeError(f"source Swiss long {idx}/{mode} invalid: {result}")
   jd0=env["_jd_from"](date,"04:00:00",req["zone"],1)
   jd1=env["_jd_from"](after,"10:00:00",req["zone"],1)
   detail=dict(req);detail["t"]=date+" 11:00"
   explanation=env["explain_at"](detail)
   if "err" in explanation:raise RuntimeError(f"source explain long {idx}/{mode}: {explanation}")
   cases.append({"request":req,"startJd":jd0,"endJd":jd1,"scan":result,
    "explain":{"jd":env["_jd_from"](date,"11:00:00",req["zone"],1),"result":explanation}})
   print("source real Swiss 30-hour transition",idx,mode,"minute rows",len(result["intervals"]),flush=True)
 files=["qizheng_election_scan.py","election_scan.py","election_scan_kernel.py",
  "astroextra.py","guolao_const.py","perchart.py"]
 out={"meta":{"cases":len(cases),"realOriginalSwiss":True,
  "pyswissephVersion":swe.version,
  "sourceHashes":{name:hashlib.sha256((STARQUE/name).read_bytes()).hexdigest() for name in files},
  "onlyExternalGuardStubbed":"websrv._guards.validate_geo: all supplied coordinates prevalidated",
  "sourceUnchanged":"all algorithm classes, 11 leaf evaluators, time interval boolean algebra, full scan and explain_at have original AST function bodies"},
 "cases":cases}
 target=ROOT/"web/src-tauri/test-data/qizheng-election-full-live-swiss-original-oracle.json"
 with target.open("w",encoding="utf8",newline="\n") as fh:json.dump(out,fh,ensure_ascii=False,separators=(",",":"))
 print("Original FULL scanner + explain actual Swiss cases:",len(cases),
  "explanations:",sum("explain" in c for c in cases),"bytes",target.stat().st_size)
if __name__=="__main__":run()
