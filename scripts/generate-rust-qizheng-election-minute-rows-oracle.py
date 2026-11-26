"""Freeze actual unmodified original scanner minute inward alignment and pick.

Extract original AST functions for qizheng scan, zone day helper, Julian
conversion helpers and interval normalization, then run them. Only external
Swiss Gregorian julday/revjul are simulated with datetime, and expensive
astronomical leaf results are explicitly supplied. NOT source Swiss scan.
"""
import ast,datetime,hashlib,json,math,random,sys,types,argparse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ORIG=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy")
def source_funcs(path,names):
 nodes=[n for n in ast.parse(path.read_text(encoding="utf8")).body if isinstance(n,ast.FunctionDef) and n.name in names]
 assert len(nodes)==len(names),(path,len(nodes),names)
 return nodes
def main():
 p=argparse.ArgumentParser();p.add_argument('--original-root',type=Path,default=ORIG);args=p.parse_args()
 src=args.original_root/'qizheng_election_scan.py'
 election=args.original_root/'election_scan.py';astroextra=args.original_root/'astroextra.py'
 class Swe:
  GREG_CAL=1
  @staticmethod
  def julday(y,m,d,h=0.0,*_):
   return 2440587.5+(datetime.datetime(y,m,d)-datetime.datetime(1970,1,1)).total_seconds()/86400+h/24
  @staticmethod
  def revjul(jd,greg=1):
   dt=datetime.datetime(1970,1,1)+datetime.timedelta(days=jd-2440587.5)
   return dt.year,dt.month,dt.day,dt.hour+dt.minute/60+(dt.second+dt.microsecond/1e6)/3600
 sw=Swe()
 websrv=types.ModuleType('websrv')
 guards=types.ModuleType('websrv._guards');guards.validate_geo=lambda data:None
 websrv._guards=guards
 sys.modules['websrv']=websrv;sys.modules['websrv._guards']=guards
 ns={'math':math,'swisseph':sw}
 for path,names in [(astroextra,['zone_value','date_time_from_jd']),
  (election,['_jd_from','norm_intervals']),
  (src,['_zone_days','scan'])]:
  exec(compile(ast.Module(body=source_funcs(path,names),type_ignores=[]),str(path),'exec'),ns)
 class Context:
  def __init__(self,data):self.eval_points=17;self.su28_mode=2
 ns['QizhengScanContext']=Context
 ns['_validate_tree']=lambda tree:None
 ns['_eval_node']=lambda tree,ctx,domain:ns['provided_intervals']
 ns['MAX_SPAN_DAYS']=93.;ns['MAX_INTERVALS']=1000
 cases=[];rnd=random.Random(12102026)
 zones=['+08:00','-05:30','+00:00','+05:45','-12:00','+14:00']
 for idx in range(510):
  zone=zones[idx%len(zones)]
  local_jd=ns['_jd_from']('2026-10-12','00:00:00',zone,1)
  jitter=(idx%48)*17/1440.
  base=local_jd+jitter
  seconds=[0.,0.001,0.5,17.,30.,59.999,60.0,-12.5][idx%8]
  start=base+seconds/86400.
  length=[15.,30.,59.,60.,61.,100.,3600.,86400.,3.][(idx*7)%9]/86400.
  if idx%23==0:start=local_jd+23.999*3600/86400
  end=start+length
  domain_end=ns['_jd_from']('2026-10-13','00:00:00',zone,1)
  ns['provided_intervals']=[(start,end)]
  req={'zone':zone,'gpsLat':39.9,'gpsLon':116.4,
       'startDate':'2026-10-12','endDate':'2026-10-13',
       'startTime':'00:00:00','endTime':'00:00:00',
       'conditions':{'type':'day_night','params':{'value':'day'}}}
  result=ns['scan'](req)
  assert 'intervals' in result,result
  cases.append({'s':start,'e':end,'endJd':domain_end,'zone':zone,'expected':result['intervals']})
 oracle={'meta':{'sourceHashes':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in [src,election,astroextra]},
  'cases':len(cases),'originalUnmodifiedFunctions':['scan','_zone_days','_jd_from','norm_intervals',
     'zone_value','date_time_from_jd'],
  'injectedExternalInputs':'Swiss Gregorian Julian conversion replaced with datetime; leaf intervals supplied; not original end-to-end Swiss scan'},'cases':cases}
 out=ROOT/'web/src-tauri/test-data/qizheng-election-minute-rows-original-oracle.json'
 with out.open('w',encoding='utf8',newline='\n') as f:json.dump(oracle,f,ensure_ascii=False,separators=(',',':'))
 print('original unchanged 6 Python functions',len(cases),'row cases,',out.stat().st_size,'bytes')
 from collections import Counter
 print('row counts',Counter(len(c['expected']) for c in cases))
if __name__=='__main__':main()
