"""Generate independent REAL-original-source reference results for qizheng interval kernel.

Uses AST-compiled bodies of unmodified original Python functions, not Rust output.
Swiss-free purpose: interval algebra, bisection, valley-catching and tree logic.
"""
import ast,hashlib,json,random,math,argparse
from pathlib import Path
REPO=Path(__file__).resolve().parents[1]
SOURCE=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy")
FN_NAMES=["norm_intervals","iv_and","iv_or","iv_not","iv_xor",
 "_find_roots_time","negative_intervals","_find_flips","true_intervals"]
def extract(path,names,scope):
 root=ast.parse(path.read_text(encoding="utf8"))
 fns=[f for f in root.body if isinstance(f,ast.FunctionDef) and f.name in names]
 assert len(fns)==len(names),(path,names)
 exec(compile(ast.Module(body=fns,type_ignores=[]),str(path),"exec"),scope)
 return root,hashlib.sha256(path.read_bytes()).hexdigest()
def fn(spec):
 typ=spec["type"]
 c=spec.get("center",0.);w=spec.get("width",1.)
 if typ=="linear":return lambda x:x-c
 if typ=="parabola":return lambda x:(x-c)**2-w*w
 if typ=="sine":return lambda x:math.sin((x-c)*spec["rate"])
 if typ=="jump":return lambda x:(x-c) if x<c else (x-c-100.)
 raise ValueError(spec)
def pred(spec):
 if spec["type"]=="parabola":return lambda x:abs(x-spec["center"])<spec["width"]
 if spec["type"]=="linear":return lambda x:x>spec["center"]
 if spec["type"]=="sine":return lambda x:math.sin((x-spec["center"])*spec["rate"])>0.
 raise ValueError(spec)
def pairs(rng):
 a=[]
 for _ in range(rng.randint(0,6)):
  lo=round(rng.uniform(-2,12),6);hi=lo+round(rng.uniform(-.1,4),6)
  a.append([lo,hi])
 return a
def main():
 cli=argparse.ArgumentParser();cli.add_argument("--source-root",type=Path,default=SOURCE)
 src=cli.parse_args().source_root
 scope={"math":math};root,h1=extract(src/"election_scan.py",FN_NAMES,scope)
 scope['GROUP_TYPES']=ast.literal_eval(next(n.value for n in ast.parse((src/'election_scan_kernel.py').read_text(encoding='utf8')).body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='GROUP_TYPES' for t in n.targets)))
 kernel,h2=extract(src/"election_scan_kernel.py",["make_validate","make_tree_evaluator"],scope)
 source_conditions=next(n.value for n in ast.parse((src/"qizheng_election_scan.py").read_text(encoding="utf8")).body
  if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=="CONDITION_TYPES" for t in n.targets))
 conditions=ast.literal_eval(source_conditions)
 validator=scope["make_validate"](conditions)
 calculators={key:(lambda params,_ctx,domain: params["intervals"]) for key in conditions}
 eval_node=scope["make_tree_evaluator"](calculators,scope["iv_and"],scope["iv_or"],scope["iv_not"],scope["iv_xor"])
 rng=random.Random(42281012)
 cases=[]
 def add(kind,request,got):cases.append({"method":kind,"request":request,"expected":got})
 for _ in range(85):
  a,b,c=pairs(rng),pairs(rng),pairs(rng)
  domain=[round(rng.uniform(-1,2),5),round(rng.uniform(7,11),5)]
  add("norm",{"intervals":a},scope["norm_intervals"](a))
  add("and",{"a":a,"b":b},scope["iv_and"](a,b))
  add("or",{"a":a,"b":b},scope["iv_or"](a,b))
  add("not",{"a":a,"domain":domain},scope["iv_not"](a,domain))
  add("xor",{"sets":[a,b,c],"domain":domain},scope["iv_xor"]([a,b,c],domain))
  leaf=lambda intervals: {"type":"body_in_gong","params":{"body":"月","values":["寅"],"intervals":intervals}}
  shapes=[{"type":"all","conditions":[leaf(a),leaf(b)]},
    {"type":"any","conditions":[leaf(a),leaf(b)]},
    {"type":"not","conditions":[leaf(a)]},
    {"type":"xor","conditions":[leaf(a),leaf(b),leaf(c)]},
    {"type":"all","conditions":[{"type":"any","conditions":[leaf(a),leaf(b)]},
                      {"type":"not","conditions":[leaf(c)]}]}]
  for tree in shapes:
   validator(tree)
   add("tree",{"tree":tree,"domain":domain},eval_node(tree,None,domain))
 for i in range(82):
  domain=[0.,10.]
  spec={"type":("linear","parabola","sine","jump")[i%4],
   "center":round(rng.uniform(1,9),5),"width":round(rng.uniform(.035,1.8),5),
   "rate":round(rng.uniform(.8,5.0),4)}
  step=[.125,.5,1.,2.][i%4]
  request={"spec":spec,"domain":domain,"step":step}
  add("roots",request,scope["_find_roots_time"](fn(spec),*domain,step))
  add("negative",request,scope["negative_intervals"](fn(spec),*domain,step))
  if spec["type"]!="jump":
   add("flips",request,scope["_find_flips"](pred(spec),*domain,step))
   add("true",request,scope["true_intervals"](pred(spec),*domain,step))
 # Deterministic narrow negative valley inside coarse positive sample intervals.
 for center,width in [(2.43,.1),(4.38,.05),(5.2,.17),(7.8,.05)]:
  spec={"type":"parabola","center":center,"width":width,"rate":1.}
  req={"spec":spec,"domain":[0.,10.],"step":1.}
  add("negative",req,scope["negative_intervals"](fn(spec),0.,10.,1.))
 # Non-recursive validation errors and valid registered qizheng keys, from original registry.
 good={"type":"body_in_gong","params":{"body":"日","values":["戌"],"intervals":[[1.,2.]]}}
 invalid=[{"type":"unknown","params":{}},{"type":"all","conditions":[]},
 {"type":"not","conditions":[good,good]},{"type":"body_in_gong","params":{"values":[]}},
 {"type":"all","conditions":[{"type":"unknown"}]},None,[good],
 {"type":"body_in_gong","params":{"body":"月"}}]
 for tree in [good,{"type":"any","conditions":[good]},{"type":"not","conditions":[good]}]+invalid:
  try:validator(tree);passed=True
  except (ValueError,TypeError):passed=False
  add("validate",{"tree":tree},passed)
 # No ephemeris or source-derived locations are fabricated.
 out={"meta":{"count":len(cases),"sourceHashes":{"election_scan.py":h1,
   "election_scan_kernel.py":h2,
   "qizheng_election_scan.py":hashlib.sha256((src/"qizheng_election_scan.py").read_bytes()).hexdigest()},
  "methods":sorted(set(c["method"] for c in cases)),
  "scope":"Original-source Swiss-independent interval mathematical kernel & condition AST only"},
  "cases":cases}
 target=REPO/"web/src-tauri/test-data/qizheng-election-interval-original-oracle.json"
 target.write_text(json.dumps(out,ensure_ascii=False,separators=(",",":"),allow_nan=False),encoding="utf8")
 print("Executed ORIGINAL Python bodies on",len(cases),"cases and",
   len(out["meta"]["methods"]),"distinct algorithms",out["meta"]["methods"])
 for k,v in out["meta"]["sourceHashes"].items():print(k,v)
if __name__=="__main__":main()
