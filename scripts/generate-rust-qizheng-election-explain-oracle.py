"""Generate original, independently executed qizheng_election_scan.explain_at tree oracle.

Original explain_at and original guolao_const.qizheng_sign_statuses
AST function bodies are compiled/executed unchanged. The astronomical
QizhengScanContext and evaluator interval outcomes are injected as explicit
test inputs, not presented as full original Swiss Ephemeris runs.
"""
import ast,hashlib,json,random,argparse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ORIG=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy")
def find_function(path,name):
 return next(n for n in ast.parse(path.read_text(encoding='utf8')).body if isinstance(n,ast.FunctionDef) and n.name==name)
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--original-root',type=Path,default=ORIG);r=parser.parse_args().original_root
 src=r/'qizheng_election_scan.py';gcsrc=r/'guolao_const.py'
 root={}
 gc_tree=ast.parse(gcsrc.read_text(encoding='utf8'))
 raw=next(n for n in gc_tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='QIZHENG_SIGN_STATUS_RAW' for t in n.targets))
 gcenv={}
 exec(compile(ast.Module(body=[raw,find_function(gcsrc,'qizheng_sign_statuses')],type_ignores=[]),str(gcsrc),'exec'),gcenv)
 class Gc: pass
 gc=Gc();gc.qizheng_sign_statuses=gcenv['qizheng_sign_statuses']
 class Moment:
  def __init__(self,ctx):self.ctx=ctx
  def gong(self,body):return self.ctx['bodies'][body]['gong']
  def xiu(self,body):return self.ctx['bodies'][body]['xiu']
  def speed(self,body):return self.ctx['bodies'][body]['speed']
 class Context:
  def __init__(self,data):self.payload=data;self.zone=data.get('zone','+08:00')
  def moment(self,jd):return Moment(self.payload)
 methods=['body_in_gong','body_in_xiu','dignity','dignity_seven','deg_lord',
  'speed_state','combust','day_night','asc_gong','body_rel','hua_lu']
 ns={'gc':gc,'GROUP_TYPES':{'all','any','not','xor'},'QizhengScanContext':Context,
     '_validate_tree':lambda t:None,'_jd_from':lambda *a:2451545.}
 # Directly original source explain_at code, without an edited body.
 exec(compile(ast.Module(body=[find_function(src,'explain_at')],type_ignores=[]),str(src),'exec'),ns)
 for method in methods:
  def evaluator(params,ctx,domain):
   return [(domain[0],domain[1])] if ctx.payload['flags'][params['caseId']] else []
  ns.setdefault('_EVALUATORS',{})[method]=evaluator
 rng=random.Random(2026101209)
 cases=[]
 stems=['日','月','金','木','水','火','土','计','罗','炁','孛']
 gongs='子丑寅卯辰巳午未申酉戌亥'
 su='角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸'
 for i in range(850):
  bodies={}
  for name in stems:
   bodies[name]={'gong':rng.choice(gongs),'xiu':rng.choice(su),'speed':round(rng.uniform(-15,15),6)}
  flags={}
  count=[1,2,3,5,8,13][i%6]
  leaves=[]
  for j in range(count):
   kind=methods[(i+j*7)%len(methods)]
   body=stems[(j+i)%len(stems)]
   params={'caseId':str(j)}
   if kind not in ('hua_lu','day_night','asc_gong') or i%5==0:
    params['body']=body
   flags[str(j)]=(i*17+j*29)%5<3
   leaves.append({'type':kind,'params':params})
  mode=['all','any','not','xor'][i%4]
  if i%7==0 and count>=3:
   mid=count//2
   tree={'type':mode,'conditions':[
    {'type':'not','conditions':leaves[:mid]},
    {'type':'xor','conditions':leaves[mid:]},
   ]}
  elif i%11==0 and count>=5:
   tree={'type':'all','conditions':[{'type':'any','conditions':leaves[:2]},
    {'type':'not','conditions':[{'type':'xor','conditions':leaves[2:]}]}]}
  elif count==1:tree=leaves[0]
  else:tree={'type':mode,'conditions':leaves}
  req={'t':'2026-10-12 09:30','zone':'+08:00','conditions':tree,'bodies':bodies,'flags':flags}
  result=ns['explain_at'](req)
  assert 'tree' in result
  cases.append({'tree':tree,'bodies':bodies,'flags':flags,'expected':result['tree']})
 path=ROOT/'web/src-tauri/test-data/qizheng-election-explain-original-source-oracle.json'
 data={'meta':{'count':len(cases),'sourceHashes':{
  src.name:hashlib.sha256(src.read_bytes()).hexdigest(),
  gcsrc.name:hashlib.sha256(gcsrc.read_bytes()).hexdigest()},
  'sourceFunctions':['explain_at','qizheng_sign_statuses'],
  'externalAstronomyInjected':'QizhengMoment body positions and leaf evaluator time intervals are provided inputs; not original end-to-end Swiss scan'},'cases':cases}
 with path.open('w',encoding='utf8',newline='\n') as f:json.dump(data,f,ensure_ascii=False,separators=(',',':'))
 print('Original Python explain_at and statuses executed',len(cases), 'goldens',path.stat().st_size,'bytes')
if __name__=='__main__':main()
