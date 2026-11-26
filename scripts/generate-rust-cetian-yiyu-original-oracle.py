"""Freeze genuine ORIGINAL cetian_yiyu.py outputs for 11 separate algorithms.

Runs the original unmodified Python function AST on deterministic genuine
structures; no swisseph or Tauri interpreter is needed for these pure leaves.
"""
import ast,hashlib,json,runpy,random,argparse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ORIG=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy")
METHODS=["compute_zayao","compute_liunian","compute_shensha","compute_huizhao",
"compute_yunxian","compute_bianyao","match_duanjue","compute_yinyang_gong",
"compute_nayin","collect_xingge_verses","ruyuan_month_row"]
EXTRA=["_bn","_buwei","_palace_star_sets"]
CONST=["EARTHLY_BRANCHES","HEAVENLY_STEMS","_PALACE_SEQ","_WUXING_SHUN","_WUXING_NI"]
def serialize(x):
 if isinstance(x,set):return sorted((serialize(v) for v in x),key=lambda v:str(v))
 if isinstance(x,dict):return {str(k):serialize(v) for k,v in x.items()}
 if isinstance(x,(tuple,list)):return [serialize(v) for v in x]
 if x is None or isinstance(x,(str,int,bool,float)):return x
 raise TypeError((type(x),str(x)[:100]))
def main():
 cli=argparse.ArgumentParser()
 cli.add_argument("--original-root",type=Path,default=ORIG)
 args=cli.parse_args()
 src=args.original_root/"cetian_yiyu.py"
 data=args.original_root/"cetian_yiyu_data.py"
 ns=runpy.run_path(str(data))
 a=ast.parse(src.read_text(encoding="utf8"))
 selected=[]
 for n in a.body:
  if isinstance(n,(ast.FunctionDef,)) and n.name in METHODS+EXTRA:
   selected.append(n)
  elif isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in CONST for t in n.targets):
   selected.append(n)
 exec(compile(ast.Module(body=selected,type_ignores=[]),str(src),"exec"),ns)
 assert all(callable(ns[x]) for x in METHODS)
 # Data tables are independent real ORIGINAL values, never computed oracle results.
 ziwei_source=args.original_root/'cetian_ziwei.py'
 ziwei_ast=ast.parse(ziwei_source.read_text(encoding='utf8'))
 lore_node=next(n.value for n in ziwei_ast.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='CETIAN_STAR_LORE' for t in n.targets))
 real_lore=ast.literal_eval(lore_node)
 assert len(real_lore)==19
 tables={name:serialize(value) for name,value in ns.items() if name in
   {x.id for node in ast.parse(data.read_text(encoding="utf8")).body
     if isinstance(node,ast.Assign) for x in node.targets if isinstance(x,ast.Name)}}
 tables['CETIAN_STAR_LORE']=serialize(real_lore)
 # Exclude unused original unicode constants only if not needed? Retain all authored tables.
 (ROOT/"web/src-tauri/resources/cetian-yiyu-original-source-tables.json").write_text(
   json.dumps(tables,ensure_ascii=False,separators=(",",":"),allow_nan=False),encoding="utf8")
 rnd=random.Random(20161012)
 cases=[]
 def emit(name,input):
  result=ns[name](**input)
  cases.append({"method":name,"params":input,"expected":serialize(result)})
 branches=[x for x in ns["EARTHLY_BRANCHES"]]
 star_names=list(ns["YIYU_XINGGE"].keys())
 palace_seq=ns["_PALACE_SEQ"]
 for i in range(75):
  month=1+(i%12);day=1+(i%30);stem=(i*7)%10;yb=(i*5)%12
  h=(i*11)%12;mg=(i*7)%12;sg=(mg+6+i%6)%12
  year=1984+i%42;born=1968+i%47
  palaces=[]
  for j in range(12):
   b=(mg+j)%12
   # Distinct source-style houses, true star names/branches, different empty cases.
   stars=[] if (j+i)%5==0 else [star_names[(j*3+i)%len(star_names)]]
   aux=[] if (j+i)%3==0 else [star_names[(j*7+i+1)%len(star_names)]]
   if i%9==0 and j==0:stars=star_names[:7]  # dense source ancient-text combinations
   palaces.append({"branch":b,"name":palace_seq[j],"stars":stars,
    "aux_stars":aux,"da_xian_start":1+10*j})
  lore=real_lore
  zayao,notes=ns["compute_zayao"](yb,stem,month,day,h,sg,
   "zhongtian" if i%2 else "benshu")
  emit("compute_zayao",dict(year_branch=yb,year_stem=stem,lunar_month=month,
   lunar_day=day,hour_branch=h,shen_gong_branch=sg,
   tianluo_mode="zhongtian" if i%2 else "benshu"))
  emit("compute_liunian",dict(liunian_year=year,birth_lunar_year=born,
   hour_branch=h,qisha_mode="suishu" if i%2 else "shengshi"))
  emit("compute_shensha",dict(liunian_branch=(year-4)%12,liunian_stem=(year-4)%10,
   year_stem=stem,lunar_month=month))
  emit("compute_huizhao",dict(ming_gong_branch=mg,shen_gong_branch=sg))
  emit("compute_yunxian",dict(palaces=palaces,ming_gong_branch=mg,
   shen_gong_branch=sg,year_branch=yb,is_shun=(i%2==0),start_branch=mg))
  emit("compute_bianyao",dict(year_stem=stem,liunian_stem=(year-4)%10))
  emit("match_duanjue",dict(palaces=palaces,ming_gong_branch=mg,
   shen_gong_branch=sg,zayao=zayao if i%3 else None))
  emit("compute_yinyang_gong",dict(palaces=palaces,star_lore=lore))
  emit("compute_nayin",dict(year_stem=stem,year_branch=yb))
  emit("collect_xingge_verses",dict(palaces=palaces))
  emit("ruyuan_month_row",dict(lunar_month=month))
 # Exhaust all 60 sexagenary stem/branch and all month rows, including invalid parity.
 for idx in range(60):
  emit("compute_nayin",dict(year_stem=idx%10,year_branch=idx%12))
 for i in range(12):
  emit("ruyuan_month_row",dict(lunar_month=i+1))
 # Independent sparse cases / alternate star patterns exercising text matches.
 for i in range(12):
  p=[{"branch":j,"name":palace_seq[(j-i)%12],"stars":star_names[j%len(star_names):j%len(star_names)+1],
     "aux_stars":([] if j%2 else star_names[(j+5)%len(star_names):(j+5)%len(star_names)+1]),
     "da_xian_start":i+1+10*j} for j in range(12)]
  emit("match_duanjue",dict(palaces=p,ming_gong_branch=i,shen_gong_branch=(i+6)%12,zayao={}))
  emit("compute_yunxian",dict(palaces=p,ming_gong_branch=i,shen_gong_branch=(i+6)%12,
    year_branch=i,is_shun=bool(i%2),start_branch=(i+1)%12))
 result={"meta":{"cases":len(cases),"methods":METHODS,"sourceSha256":{
   "cetian_yiyu.py":hashlib.sha256(src.read_bytes()).hexdigest(),
   "cetian_yiyu_data.py":hashlib.sha256(data.read_bytes()).hexdigest(),
   "cetian_ziwei.py":hashlib.sha256(ziwei_source.read_bytes()).hexdigest()},
   "scope":"11 independent original pure CesTian YiYu computational functions; not complete Cetian Chart"},
  "cases":cases}
 (ROOT/"web/src-tauri/test-data/cetian-yiyu-original-source-oracle.json").write_text(
   json.dumps(result,ensure_ascii=False,separators=(",",":"),allow_nan=False),encoding="utf8")
 from collections import Counter
 print("ORIGINAL source AST execution",len(cases),Counter(c["method"] for c in cases))
 print("Original hashes",result["meta"]["sourceSha256"])
 print("Source constants bytes",(ROOT/"web/src-tauri/resources/cetian-yiyu-original-source-tables.json").stat().st_size)
 print("Golden bytes",(ROOT/"web/src-tauri/test-data/cetian-yiyu-original-source-oracle.json").stat().st_size)
if __name__=="__main__":main()
