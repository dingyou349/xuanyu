"""Original 28 mansion source geometry and mansion/degree-lord oracle.

Unmodified AST of perchart.py _moira_distar_lon/_moira_distar_lons,
qizheng_election_scan.QizhengScanContext.xiu_bounds/xiu_of and
election_scan._norm360 is executed. Only external Swiss obliquity and
ayanamsha are injected; those astronomical outputs are inputs, not
claimed to be source-end-to-end independently executed ephemerides.
"""
import ast,argparse,hashlib,json,math,random,types
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ORIGINAL=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy")
def pick(src,names):
 return [n for n in ast.parse(src.read_text(encoding="utf8")).body if isinstance(n,ast.FunctionDef) and n.name in names]
def consts(src,names):
 out={}
 for node in ast.parse(src.read_text(encoding="utf8")).body:
  if isinstance(node,ast.Assign):
   for target in node.targets:
    if isinstance(target,ast.Name) and target.id in names:out[target.id]=ast.literal_eval(node.value)
 return out
def main():
 parser=argparse.ArgumentParser();parser.add_argument("--original-root",type=Path,default=ORIGINAL)
 args=parser.parse_args();root=args.original_root
 per=root/"perchart.py";scan=root/"qizheng_election_scan.py";elect=root/"election_scan.py";gc=root/"guolao_const.py"
 source=consts(per,["MOIRA_STELLAR_ORDER","MOIRA_DISTAR_J2000","MOIRA_KAIXI_STELLAR_DEGREES",
 "MOIRA_AYAN_BASE_YMD","MOIRA_AYAN_BASE_DEG"])
 assert len(source["MOIRA_STELLAR_ORDER"])==len(source["MOIRA_DISTAR_J2000"])==28
 g=ast.parse(gc.read_text(encoding="utf8"))
 # Execute the three literal original source assignments (including original
 # _DUZHU_CYCLE dependency) rather than copying the 28 lord values by hand.
 wanted={"SU28","_DUZHU_CYCLE","SU28_DEGREE_LORD"}
 original_gc=[node for node in g.body if isinstance(node,ast.Assign) and
  any(isinstance(t,ast.Name) and t.id in wanted for t in node.targets)]
 assert len(original_gc)==3
 gc_env={}
 exec(compile(ast.Module(body=original_gc,type_ignores=[]),str(gc),"exec"),gc_env)
 source["SU28"]=gc_env["SU28"]
 source["SU28_DEGREE_LORD"]=gc_env["SU28_DEGREE_LORD"]
 source["HUAYAO_A"]=consts(gc,["HUAYAO_A"])["HUAYAO_A"]
 class SwStub:
  ECL_NUT=-1
  def __init__(self):self.obliquity=23.4392911
  def calc_ut(self,jd,body):assert body==-1;return ((self.obliquity,0.,0.,0.,0.,0.),0)
 sw=SwStub()
 ns={"math":math,"swisseph":sw}
 ns.update(source)
 funcs=pick(per,["_moira_distar_lon","_moira_distar_lons"])
 exec(compile(ast.Module(body=funcs,type_ignores=[]),str(per),"exec"),ns)
 norms=pick(elect,["_norm360"])
 assert norms
 exec(compile(ast.Module(body=norms,type_ignores=[]),str(elect),"exec"),ns)
 # Extract true original class methods without original init/swe dependencies.
 cls=next(n for n in ast.parse(scan.read_text(encoding='utf8')).body
  if isinstance(n,ast.ClassDef) and n.name=="QizhengScanContext")
 cls.body=[n for n in cls.body if isinstance(n,ast.FunctionDef) and n.name in ["xiu_bounds","xiu_of"]]
 cls.decorator_list=[]
 assert len(cls.body)==2
 ns["_moira_ayanamsha"]=lambda jd:ns["source_ayan"]
 exec(compile(ast.Module(body=[cls],type_ignores=[]),str(scan),"exec"),ns)
 cases=[]
 rnd=random.Random(3112102026)
 dates=[2195875.5,2415020.5,2433282.5,2451545.,2458000.75,2461000.,2475000.,2300000.,2600000.]
 # Real original source geometric transforms fed explicit ecliptic obliquity
 # levels, including epoch and historical extremes.
 for jd in dates:
  for ob in [23.4392911,23.38,23.5]:
   sw.obliquity=ob
   got=ns["_moira_distar_lons"](jd)
   assert len(got)==28
   cases.append({"op":"distar_lons","jd":jd,"obliquity":ob,"expected":got})
   for rec in source["MOIRA_DISTAR_J2000"]:
    r=ns["_moira_distar_lon"](rec,jd)
    cases.append({"op":"distar_single","jd":jd,"obliquity":ob,"star":rec[0],"expected":list(r)})
 for mode in [2,3]:
  for jd in dates:
   for ay in [-4.5,4.,16.7,25.42]:
    sw.obliquity=23.4392911
    ns["source_ayan"]=ay
    ctx=object.__new__(ns["QizhengScanContext"]);ctx.su28_mode=mode;ctx._xiu_cum_cache={}
    bounds=ctx.xiu_bounds(jd)
    cases.append({"op":"xiu_bounds","mode":mode,"jd":jd,"obliquity":sw.obliquity,"ayanamsha":ay,"expected":bounds})
    angles=[0.,0.001,359.999,90.,180.,270.]
    for b,_ in bounds:angles+=[(b+e)%360 for e in (-0.001,0,0.001)]
    angles+=[rnd.random()*360 for _ in range(3)]
    for lon in angles:
     cases.append({"op":"xiu_of","mode":mode,"jd":jd,"obliquity":sw.obliquity,"ayanamsha":ay,"lon":lon,"expected":ctx.xiu_of(jd,lon)})
    # Source 28 mansion index maps to original degree lords (not 28 equal slices).
    for name in source["SU28"]:
     cases.append({"op":"degree_lord","xiu":name,"expected":
       source["SU28_DEGREE_LORD"][source["SU28"].index(name)]})
 output={"meta":{"sourceSha256":{f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in [per,scan,elect,gc]},
 "sourceFunctions":["_moira_distar_lon","_moira_distar_lons","_norm360","QizhengScanContext.xiu_bounds",
 "QizhengScanContext.xiu_of"],
 "externalSwissInjected":"obliquity and ayanamsha injected as inputs; NOT an independent full dynamic Swiss scan",
 "count":len(cases)},"cases":cases}
 paths=[
  (ROOT/"web/src-tauri/resources/qizheng-election-mansion-original-tables.json",source),
  (ROOT/"web/src-tauri/test-data/qizheng-election-mansion-original-source-oracle.json",output)
 ]
 for f,d in paths:
  with f.open("w",encoding="utf8",newline="\n") as handle:json.dump(d,handle,ensure_ascii=False,separators=(',',':'))
  print(f.name,len(f.read_bytes()))
 from collections import Counter
 print('Unmodified original Python geometry',len(cases),'by op',Counter(c["op"] for c in cases))
if __name__=="__main__":main()
