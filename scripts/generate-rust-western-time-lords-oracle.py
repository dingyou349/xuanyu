#!/usr/bin/env python3
"""Actual Windows StarQue Python execution: 3 traditional time-lord techniques.
Imports the original source, never computes expected values using Rust.
"""
from pathlib import Path
from datetime import datetime
import hashlib,json,sys,tempfile
REPO=Path(__file__).resolve().parents[1]
ROOT=Path(r'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c')
sys.path[:0]=[str(Path(tempfile.gettempdir())/'horosa_rectification_oracle_deps'),str(ROOT/'flatlib-ctrad2'),str(ROOT/'astropy')]
from flatlib.datetime import Datetime
from flatlib import const
from astrostudy import firdaria,yearsystem129,zreleasing
files=['firdaria.py','yearsystem129.py','zreleasing.py']
source={name:hashlib.sha256((ROOT/'astropy/astrostudy'/name).read_bytes()).hexdigest() for name in files}
class Chart:
    def __init__(self,dt,day):
        self.date=dt;self.day=day
    def isDiurnal(self):return self.day
cases=[]
starts=[('1987/09/04','23:48:51','+05:30'),('1999/12/31','23:58:00','+00:00'),
        ('2021/04/12','05:37:29','-07:00'),('2000/02/29','12:22:02','+05:45')]
for date,time,zone in starts:
    dt=Datetime(date,time,zone)
    for day in (True,False):
        for method,module in [('firdaria',firdaria),('year129',yearsystem129)]:
            cases.append({'id':f'{method}-{len(cases):04d}','method':method,
                'params':{'jd':dt.jd,'zone':zone,'diurnal':day},
                'expected':module.compute(Chart(dt,day))})
    for i,sign in enumerate(const.LIST_SIGNS):
        # Level 1 + entire level 2 with real clipped terminal periods
        method='zr-level'
        cases.append({'id':f'{method}-{len(cases):04d}','method':method,
            'params':{'jd':dt.jd,'zone':zone,'sign':sign,'levelIdx':0,'stopLevelIdx':1},
            'expected':zreleasing.computeLevel(sign,dt,0,1,zone)})
# leaf boundary and unusual short inner periods; original is authoritative.
for idx,sign in enumerate(const.LIST_SIGNS):
    dt=Datetime('1987/09/04','23:48:51','+05:30')
    cases.append({'id':f'zr-leaf-{idx:02d}','method':'zr-level',
        'params':{'jd':dt.jd,'zone':'+05:30','sign':sign,'levelIdx':1,'stopLevelIdx':1},
        'expected':zreleasing.computeLevel(sign,dt,1,1,'+05:30')})
out={'source':'Windows StarQue original firdaria.py + yearsystem129.py + zreleasing.py actual Python execution',
     'sourceSha256':source,'cases':cases}
dst=REPO/'web/src-tauri/test-data/western-time-lords-source-oracle.json'
dst.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
print('Actual original Python algorithms executed:',len(cases),'cases',{'methods':{k:sum(c['method']==k for c in cases) for k in ['firdaria','year129','zr-level']}},
      'output',dst)
