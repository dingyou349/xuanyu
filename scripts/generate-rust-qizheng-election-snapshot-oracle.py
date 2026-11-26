"""Run exact original qizheng election predicate AST and original interval kernel.

The production Windows source imports Swiss ephemeris; these ten pure predicate
functions are compiled UNMODIFIED from their source AST, with an explicitly
provided immutable single-moment context. Original true_intervals and supporting
functions are likewise compiled unchanged, not replaced by canned booleans.
This validates snapshot leaf logic ONLY, not ephemeris or time-range scan.
"""
import argparse, ast, hashlib, importlib.util, json, math, random
from pathlib import Path

REPO=Path(__file__).resolve().parents[1]
ROOT=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy")
LEAVES=["body_in_gong","body_in_xiu","dignity","dignity_seven",
        "deg_lord","speed_state","combust","day_night","asc_gong","body_rel"]
def load(path):
 spec=importlib.util.spec_from_file_location("_source_"+path.stem,path)
 mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod

def extract(path, names, globals_):
 src=path.read_text(encoding="utf8")
 root=ast.parse(src)
 nodes=[n for n in root.body if isinstance(n,ast.FunctionDef) and n.name in names]
 assert len(nodes)==len(names),(path.name,names,[x.name for x in nodes])
 exec(compile(ast.Module(body=nodes,type_ignores=[]),str(path),"exec"),globals_)
 return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
 parser=argparse.ArgumentParser()
 parser.add_argument("--source-root",type=Path,default=ROOT)
 args=parser.parse_args()
 root=args.source_root
 files={n:root/n for n in ["qizheng_election_scan.py","election_scan.py","guolao_const.py"]}
 for f in files.values():
  if not f.is_file():parser.error("Original source missing: "+str(f))
 gc=load(files["guolao_const.py"])
 globals_={"gc":gc,"math":math,"_STEP_FAST":0.5/24,"_STEP_SLOW":6/24}
 hashes={}
 hashes["election_scan.py"]=extract(files["election_scan.py"],["_find_flips","true_intervals","norm_intervals"],globals_)
 hashes["qizheng_election_scan.py"]=extract(files["qizheng_election_scan.py"],
  ["_dignity_of","_step_for","_lat_step"]+["_eval_"+x for x in LEAVES],globals_)
 hashes["guolao_const.py"]=hashlib.sha256(files["guolao_const.py"].read_bytes()).hexdigest()
 # Since Python AST functions are original, all logic is executed from actual original source.
 gong_seq=ast.literal_eval(next(n.value for n in ast.parse(files["qizheng_election_scan.py"].read_text(encoding="utf8")).body
  if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=="GONG_SEQ" for t in n.targets)))
 data={"su28":gc.SU28,"degreeLords":gc.SU28_DEGREE_LORD,"dignities":gc.DIGNITY_TABLE,
       "branches":gc.DIZHI,"signStatuses":gc.QIZHENG_SIGN_STATUS_RAW,
       "speedSpec":gc.QIZHENG_SPEED_SPEC,"gongSequence":gong_seq}
 asset=REPO/"web/src-tauri/resources/qizheng-election-snapshot-source-tables.json"
 asset.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":")),encoding="utf8")

 class Moment:
  def __init__(self,snapshot):self.d=snapshot
  def lon(self,body):return self.d["objects"][body]["lon"]
  def speed(self,body):return self.d["objects"][body]["speed"]
  def gong(self,body):return gong_seq[int(self.lon(body)//30)%12]
  def xiu(self,body):return self.d["objects"][body]["xiu"]
  def sun_alt(self):return self.d["sunAltitude"]
  def asc_gong(self):return self.d["ascGong"]
 class Context:
  def __init__(self,snapshot):
   self._moment=Moment(snapshot);self.lat=snapshot["lat"]
   self.fu_orb=snapshot["fuOrb"];self.combust_orb=snapshot["combustOrb"]
  def moment(self,jd):return self._moment
 rng=random.Random(422670)
 samples=[]
 bodies=["日","月","水","金","火","木","土","罗","计","炁","孛"]
 for i in range(64):
  obj={}
  for b in bodies:
   lon=round((rng.randrange(-720,1081)+rng.random())%360,8)
   sp=round(rng.uniform(-2.2,2.2),8)
   if i<12 and b=="金":sp=[0.,.149999,.15,.150001,.70999,.71,1.24499,1.245,1.24501,-.15,0.02,-.02][i]
   obj[b]={"lon":lon,"speed":sp,"xiu":gc.SU28[rng.randrange(28)]}
  if i<8:
   obj["金"]["lon"]=(obj["日"]["lon"]+[0.,3.,3.00001,8.,8.00001,180.,357.,352.][i])%360
  samples.append({"objects":obj,"lat":[0.,45.,55.,65.,-60.][i%5],
   "sunAltitude":[-2.,0.,.00001,10.][i%4],
   "ascGong":gong_seq[i%12],"fuOrb":3.,"combustOrb":8.})
 cases=[]
 def add(method,params,snapshot):
  ctx=Context(snapshot)
  func=globals_["_eval_"+method]
  ivs=func(params,ctx,(2451545.,2451545.+0.01))
  # Original source true_intervals has no transition with constant snapshot:
  expected=any(a<=2451545.005<=b for a,b in ivs)
  cases.append({"method":method,"params":params,"snapshot":snapshot,"expected":expected})
 for i, snap in enumerate(samples):
  b=bodies[i%len(bodies)]
  gong=gong_seq[int(snap["objects"][b]["lon"]//30)%12]
  xiu=snap["objects"][b]["xiu"]
  for kind,params_list in [
    ("body_in_gong",[{"body":b,"values":[gong]},{"body":b,"values":["子","寅"]}]),
    ("body_in_xiu",[{"body":b,"values":[xiu]},{"body":b,"values":["角","亢"]}]),
    ("dignity",[{"body":b,"values":["庙","旺"]},{"body":b,"values":["平","陷","落"]}]),
    ("dignity_seven",[{"body":b,"values":["庙","垣","旺"]},{"body":b,"values":["喜","怒","乐"]}]),
    ("deg_lord",[{"body":b,"values":["日","月"]},{"body":b,"values":["木","土"]}]),
    ("speed_state",[{"body":b,"state":state} for state in ["retro","direct","stationary","slow","fast"]]+
         [{"body":b,"state":"stationary","threshold":.05}]),
    ("combust",[{"body":b,"mode":mode} for mode in ["combust","fu","free"]]),
    ("day_night",[{"value":"day"},{"value":"night"}]),
    ("asc_gong",[{"values":[snap["ascGong"]]},{"values":["卯","酉"]}]),
    ("body_rel",[{"bodyA":b,"bodyB":"日","rel":relation} for relation in ["same","opposite","trine"]])
  ]:
   for params in params_list:
    add(kind,params,snap)
 golden={"meta":{"originalHashes":hashes,"count":len(cases),"methods":LEAVES,
         "scope":"original-source instant leaf predicates with immutable supplied moment; not a time-range scan"},"cases":cases}
 out=REPO/"web/src-tauri/test-data/qizheng-election-snapshot-original-oracle.json"
 out.write_text(json.dumps(golden,ensure_ascii=False,separators=(",",":")),encoding="utf8")
 print("Original Python source AST + actual source interval kernel:",len(cases),"cases",len(LEAVES),"leaf methods")
 for k,v in hashes.items(): print(k,v)

if __name__=="__main__":main()
