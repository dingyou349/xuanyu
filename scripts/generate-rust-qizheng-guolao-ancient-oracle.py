"""Generate both source constants and independent original-Python golden cases."""
import argparse, hashlib, importlib.util, json
from pathlib import Path
repo=Path(__file__).resolve().parents[1]
default=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy")
parser=argparse.ArgumentParser()
parser.add_argument("--source-root",type=Path,default=default)
args=parser.parse_args()
paths=[args.source_root/name for name in ("guolao_tuibian.py","guolao_const.py")]
for p in paths:
 if not p.is_file(): parser.error("missing original Python: "+str(p))
def load(path):
 s=importlib.util.spec_from_file_location("_golden_"+path.stem,path)
 m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
tui,con=map(load,paths)
asset={"su28Names":tui.SU28_NAMES,"equatorialSu":tui.YUANMING_EQUATORIAL_SU,
 "palaceRaw":tui.SHOUSHI_PALACE_RAW,"dignity":con.DIGNITY_TABLE,
 "branches":con.DIZHI,"signStatus":con.QIZHENG_SIGN_STATUS_RAW}
(repo/"web/src-tauri/resources/qizheng-ancient-source-tables.json").write_text(json.dumps(asset,ensure_ascii=False,separators=(',',':')),encoding="utf8")
cases=[]
def add(method,params,expected):cases.append({"method":method,"params":params,"expected":expected})
for m in ("jiyuan","jintui","huiyuan"):
 for ob in (23.9,22.75,24.25,20.0):
  add(m+"Table",{"obliquity":ob},tui.mansion_huangdao_table(m,ob))
 for ra in [-730,-365.2575,-0.001,0,0.001,12,45,45.6571875,90,180,270,360,365.2575,730]+[(i+.137)*365.2575/37 for i in range(37)]:
  for ob in (23.9,22.75):
   add(m+"Longitude",{"ra":ra,"obliquity":ob},tui.chidao_to_huangdao(ra,m,ob))
for zh in (360,365.2575,400):
 add("palaceBoundaries",{"zhoutian":zh},tui.shoushi_palace_boundaries(zh))
for bounds in (None,tui.shoushi_palace_boundaries(),tui.shoushi_palace_boundaries(365.2575)):
 for lon in [-720,-361,-30,-.001,0,.001,10,30,60,90,120,180,225,270,300,330,359.999,360,365,721]+[(i+.23)*360/29 for i in range(29)]:
  params={"lon":lon}
  if bounds is not None:params["boundaries"]=bounds
  add("palaceIndex",params,tui.palace_index_of_longitude(lon,bounds))
for stem in range(-2,12):
 add("wuhuStem",{"yearStemIndex":stem},con.wuhu_yin_stem_index(stem))
 for branch in range(12):
  add("lifePalaceStem",{"yearStemIndex":stem,"lifeBranchIndex":branch},con.life_palace_stem_index(stem,branch))
for star in ["日","月","水","金","火","木","土","未知"]:
 for branch in con.DIZHI:
  add("dignity",{"star":star,"branch":branch},con.dignity_of(star,branch))
for star in list(con.QIZHENG_SIGN_STATUS_RAW)+["未知"]:
 for branch in con.DIZHI:
  add("signStatuses",{"star":star,"branch":branch},con.qizheng_sign_statuses(star,branch))
meta={"count":len(cases),"methods":sorted(set(x["method"] for x in cases)),"sourceFiles":{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}}
(repo/"web/src-tauri/test-data/qizheng-guolao-original-source-oracle.json").write_text(json.dumps({"meta":meta,"cases":cases},ensure_ascii=False,separators=(',',':')),encoding="utf8")
print("original Python computed",len(cases),"independent cases over",len(meta["methods"]),"methods")
for p in paths:print(p.name,meta["sourceFiles"][p.name])
