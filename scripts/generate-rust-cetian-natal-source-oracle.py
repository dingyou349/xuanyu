"""Independent source oracle for CesTian 16 native natal placement & palace algorithms.

Actual original functions are compiled unmodified from Windows Python AST;
source source constants also extracted to a separate Rust runtime table.
The astronomical conversion / complete compute_cetian_ziwei_chart is NOT faked.
"""
import ast,dataclasses,hashlib,json,argparse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
DEFAULT=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy")
METHODS=[
 "_get_hour_branch","_get_year_stem","_get_year_branch","_get_ming_gong_branch",
 "_get_shen_gong_branch","_get_ming_gong_stem","_get_wu_xing_ju","_get_ziwei_branch",
 "_place_cetian_main_stars","_place_cetian_aux_stars","_compute_cetian_sihua",
 "_compute_sanhe_groups","_compute_star_flights","_detect_patterns",
 "_compute_cetian_feixing","_build_cetian_palaces",
]
TABLE_KEYS=["EARTHLY_BRANCHES","HEAVENLY_STEMS","PALACE_SEQUENCE_BOOK","PALACE_SEQUENCE_CLASSIC",
 "NAYIN_WUXING_JU","CETIAN_MAIN_OFFSETS","CETIAN_SIHUA_TABLE","CETIAN_FLYING_RULES",
 "CETIAN_PATTERNS","CETIAN_BRIGHTNESS_TABLE","CETIAN_BRIGHTNESS_TABLE_YIYU",
 "CETIAN_BRIGHTNESS_TABLE_CLASSIC","CETIAN_BRIGHTNESS_LABELS"]
def serialize(x):
 if dataclasses.is_dataclass(x):return serialize(dataclasses.asdict(x))
 if isinstance(x,dict):return {str(k):serialize(v) for k,v in x.items()}
 if isinstance(x,(tuple,list)):return [serialize(v) for v in x]
 if isinstance(x,(str,int,float,bool)) or x is None:return x
 raise TypeError(type(x))
def main():
 cli=argparse.ArgumentParser();cli.add_argument('--original-root',type=Path,default=DEFAULT)
 args=cli.parse_args()
 src=args.original_root/'cetian_ziwei.py'
 tree=ast.parse(src.read_text(encoding='utf8'))
 literals={}
 for node in tree.body:
  if isinstance(node,ast.Assign):
   for tgt in node.targets:
    if isinstance(tgt,ast.Name) and tgt.id in TABLE_KEYS:
     literals[tgt.id]=ast.literal_eval(node.value)
 assert len(literals)==len(TABLE_KEYS)
 literals['CETIAN_PATTERNS_SOURCE_ORDER']=list(literals['CETIAN_PATTERNS'].keys())
 table_path=ROOT/'web/src-tauri/resources/cetian-natal-original-source-tables.json'
 with table_path.open('w',encoding='utf8',newline='\n') as f:
  json.dump(serialize(literals),f,ensure_ascii=False,separators=(',',':'))
 selected=[]
 for n in tree.body:
  if isinstance(n,ast.FunctionDef) and n.name in METHODS:selected.append(n)
  elif isinstance(n,ast.ClassDef) and n.name=='CetianPalace':selected.append(n)
 ns={'__name__':'cetian_original_ast','dataclass':dataclasses.dataclass,'field':dataclasses.field}
 ns.update(literals)
 exec(compile(ast.Module(body=selected,type_ignores=[]),str(src),'exec'),ns)
 assert all(callable(ns[n]) for n in METHODS)
 cases=[]
 def emit(method,params,override=None):
  raw=ns[method](**(override if override is not None else params))
  cases.append(dict(method=method,params=params,expected=serialize(raw)))
 for idx in range(96):
  year=1860+idx*3; month=1+idx%12; day=1+idx%30
  hour=idx%24; minute=[0,1,30,59][idx%4]
  m=1+idx%12; hb=(idx*7)%12; stem=idx%10; br=idx%12
  wu=[2,3,4,5,6][idx%5]
  zi=idx%12;reverse=bool(idx%2); mg=(idx*5)%12;sg=(mg+idx%11)%12
  args=[
   ("_get_hour_branch",dict(hour=hour,minute=minute)),
   ("_get_year_stem",dict(lunar_year=year)),
   ("_get_year_branch",dict(lunar_year=year)),
   ("_get_ming_gong_branch",dict(lunar_month=m,hour_branch=hb)),
   ("_get_shen_gong_branch",dict(lunar_month=m,hour_branch=hb)),
   ("_get_ming_gong_stem",dict(year_stem=stem,ming_gong_branch=mg)),
   ("_get_wu_xing_ju",dict(ming_gong_stem=stem,ming_gong_branch=mg)),
   ("_get_ziwei_branch",dict(lunar_day=day,wu_xing_ju=wu)),
   ("_place_cetian_main_stars",dict(ziwei_branch=zi,reverse=reverse)),
   ("_place_cetian_aux_stars",dict(year_branch=br,lunar_month=m,hour_branch=hb)),
   ("_compute_cetian_sihua",dict(year_stem=stem)),
   ("_compute_sanhe_groups",dict(ming_gong_branch=mg)),
   ("_compute_cetian_feixing",dict(palace_stem=stem)),
  ]
  for name,p in args:emit(name,p)
  stars=ns['_place_cetian_main_stars'](zi,reverse)
  aux=ns['_place_cetian_aux_stars'](br,m,hb)
  # Source function inputs frozen with actual source-generated houses, not fixture labels.
  star_json=serialize(stars);aux_json=serialize(aux)
  p=dict(stars_by_branch=star_json,aux_by_branch=aux_json)
  emit('_compute_star_flights',p,dict(stars_by_branch=stars,aux_by_branch=aux))
  pat_p=dict(stars_by_branch=star_json,aux_by_branch=aux_json,ming_gong_branch=mg)
  emit('_detect_patterns',pat_p,dict(stars_by_branch=stars,aux_by_branch=aux,ming_gong_branch=mg))
  method="book" if idx%2==0 else "kentang"
  brightness="quanji" if idx%3==0 else "yiyu"
  daxian="legacy" if idx%3==0 else "yiyu"
  is_yang=bool(idx%2==0)
  shun=bool(idx%4<2)
  sihua=ns['_compute_cetian_sihua'](stem)
  flights=ns['_compute_star_flights'](stars,aux)
  pats=ns['_detect_patterns'](stars,aux,mg)
  params=dict(method=method,ming_gong_branch=mg,shen_gong_branch=sg,
   year_stem=stem,wu_xing_ju=wu,
   stars_by_branch=star_json,aux_by_branch=aux_json,
   sihua=sihua,star_flights=flights,active_patterns=pats,
   is_yang_male_or_yin_female=shun,is_yang_year=is_yang,
   daxian_mode=daxian,brightness_school=brightness)
  emit('_build_cetian_palaces',params,{**params,'stars_by_branch':stars,'aux_by_branch':aux})
 # Exhaust 30 lunar days and five bureau types, including all early-month branch seams.
 for day in range(1,31):
  for wu in range(2,7):
   emit('_get_ziwei_branch',dict(lunar_day=day,wu_xing_ju=wu))
 # Reverse / forward 12 star placements, each 24 hourly branches+ all months.
 for z in range(12):
  for reverse in (False,True):
   emit('_place_cetian_main_stars',dict(ziwei_branch=z,reverse=reverse))
 for m in range(1,13):
  for br in range(12):
   emit('_place_cetian_aux_stars',dict(year_branch=br,lunar_month=m,hour_branch=(br+m)%12))
 # Artificially alter placement to independently exercise source rare pattern matches.
 names=list(literals["CETIAN_MAIN_OFFSETS"])
 for k in range(12):
  main={x:[] for x in range(12)};aux={x:[] for x in range(12)}
  for j,n in enumerate(names):main[(j+k)%12].append(n)
  for pattern in literals["CETIAN_PATTERNS"].values():
   for n in pattern["stars"]:aux[(k*5)%12].append(n)
  ps=serialize(main);a=serialize(aux)
  emit('_detect_patterns',dict(stars_by_branch=ps,aux_by_branch=a,ming_gong_branch=k),
   dict(stars_by_branch=main,aux_by_branch=aux,ming_gong_branch=k))
  emit('_compute_star_flights',dict(stars_by_branch=ps,aux_by_branch=a),
   dict(stars_by_branch=main,aux_by_branch=aux))
 oracle={'meta':{'methods':METHODS,'cases':len(cases),
  'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),
  'source':'original cetian_ziwei.py compiled AST without modifying functions',
  'limitations':'pure natal functions only, not full Swiss/SXTWL live natal chart'},'cases':cases}
 target=ROOT/'web/src-tauri/test-data/cetian-natal-original-source-oracle.json'
 with target.open('w',encoding='utf8',newline='\n') as f:
  json.dump(oracle,f,ensure_ascii=False,separators=(',',':'))
 from collections import Counter
 print('CETIAN ORIGINAL Python source executed',len(cases),'cases over',len(METHODS),'methods')
 print(Counter(x['method'] for x in cases))
 print('golden size',target.stat().st_size,'source table size',table_path.stat().st_size)
 # Source-function-composed lunar-input prelude, NOT an independent original full-chart run.
 # Every sub-result below is produced by original AST-compiled functions.
 core_cases=[]
 for idx in range(84):
  lunar_year=1960+idx; lunar_month=1+idx%12; lunar_day=1+idx%30
  hour_branch=(idx*7)%12; gender="男" if idx%3 else "女"
  method="book" if idx%2 else "kentang"
  star_order="forward" if idx%5==0 else "reverse"
  shen_mode="literal" if idx%3==1 else "yizheng"
  daxian="legacy" if idx%4==0 else "yiyu"
  brightness="quanji" if idx%4<2 else "yiyu"
  ys=ns['_get_year_stem'](lunar_year); yb=ns['_get_year_branch'](lunar_year)
  book=method=="book"
  reverse=True if book else star_order!="forward"
  if book:
   zhang=(1-lunar_month)%12
   mg=(zhang+3-hour_branch)%12
   sg=(zhang-(int((lunar_day-1)//2.5) if shen_mode=="literal" else
       __import__('math').ceil((lunar_day-1)/2.5)))%12
   zi=(7+yb)%12;wu=0
  else:
   mg=ns['_get_ming_gong_branch'](lunar_month,hour_branch)
   sg=ns['_get_shen_gong_branch'](lunar_month,hour_branch)
   mg_stem=ns['_get_ming_gong_stem'](ys,mg)
   wu=ns['_get_wu_xing_ju'](mg_stem,mg)
   zi=ns['_get_ziwei_branch'](lunar_day,wu)
  stars=ns['_place_cetian_main_stars'](zi,reverse=reverse)
  aux=ns['_place_cetian_aux_stars'](yb,lunar_month,hour_branch)
  yin_yang="陽" if ys%2==0 else "陰"
  shun=(ys%2==0 and gender=="男") or (ys%2==1 and gender=="女")
  sihua={} if book else ns['_compute_cetian_sihua'](ys)
  flights={} if book else ns['_compute_star_flights'](stars,aux)
  patterns=[] if book else ns['_detect_patterns'](stars,aux,mg)
  palaces=ns['_build_cetian_palaces'](method,mg,sg,ys,wu,stars,aux,sihua,
      flights,patterns,shun,is_yang_year=(ys%2==0),daxian_mode=daxian,brightness_school=brightness)
  pp=dict(lunar_year=lunar_year,lunar_month=lunar_month,lunar_day=lunar_day,
      hour_branch=hour_branch,gender=gender,method=method,
      star_order=star_order,shen_gong_mode=shen_mode,daxian_mode=daxian,
      brightness_school=brightness)
  expected=dict(lunar_year=lunar_year,lunar_month=lunar_month,lunar_day=lunar_day,
      hour_branch=hour_branch,lunar_year_stem=ys,lunar_year_branch=yb,
      ming_gong_branch=mg,shen_gong_branch=sg,ziwei_branch=zi,
      wu_xing_ju=wu,yin_yang=yin_yang,method=method,
      star_order="reverse" if reverse else "forward",
      shen_gong_mode=shen_mode if book else "yizheng",
      daxian_mode=daxian if book else "yiyu",
      brightness_school=brightness if book else "yiyu",
      sihua=sihua,star_flight=flights,active_patterns=patterns,
      sanhe_groups=ns['_compute_sanhe_groups'](mg),
      palaces=palaces,requiresVerifiedLunarBirthInput=True,
      completeCetianAvailable=False)
  core_cases.append(dict(params=pp,expected=serialize(expected)))
 core_out=ROOT/'web/src-tauri/test-data/cetian-lunar-input-source-functions-oracle.json'
 with core_out.open('w',encoding='utf8',newline='\n') as f:
  json.dump({'meta':{'cases':len(core_cases),
   'scope':'Original source functions composed on VERIFIED EXTERNAL lunar inputs, NOT complete source chart with Swiss/SXTWL'},
   'cases':core_cases},f,ensure_ascii=False,separators=(',',':'))
 print('Additional source function composed lunar cases',len(core_cases),'bytes',core_out.stat().st_size)
if __name__=='__main__':main()
