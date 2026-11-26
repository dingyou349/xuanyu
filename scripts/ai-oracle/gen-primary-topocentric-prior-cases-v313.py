#!/usr/bin/env python3
"""Recapture two formerly 3.12 Topocentric regressions from 3.13."""
import contextlib
import hashlib
import io
import json
import os
import sys
from pathlib import Path

repo=Path(__file__).resolve().parents[2]
original=Path(os.environ.get('HOROSA_ORIGINAL_ROOT',Path(os.environ.get('LOCALAPPDATA',''))/'Programs/Horosa/resources/rt/project'))
sys.path[:0]=[str(original/'astropy'),str(original/'flatlib-ctrad2'),str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart,push_classical_request,pop_classical_request

old=json.loads((repo/'rust/horosa-western/test-data/mundane-southern-v312.json').read_text(encoding='utf-8'))
southern=next(case['params'] for case in old if case['method']=='topocentric')
matrix={'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
        'hsys':1,'pdtype':1,'pdProjection':'topocentric','pdYears':30,'pdaspects':[0,60,90],
        'pdDirect':True,'pdConverse':True}
cases=[]
for name,params in [('prior-matrix',matrix),('prior-southern',southern)]:
    with contextlib.redirect_stdout(io.StringIO()):
        token=push_classical_request(params)
        try: rows=PerChart(dict(params)).getPredict().getPrimaryDirection()
        finally: pop_classical_request(token)
    cases.append({'name':name,'params':params,'rows':rows})
    print(name,len(rows),flush=True)
sources=('perpredict.py','pd_engine.py')
meta={'source':'installed StarQue 3.13 recapture of 3.12 Topocentric regression requests',
      'sourceSha256':{s:hashlib.sha256((original/'astropy/astrostudy'/s).read_bytes()).hexdigest() for s in sources},
      'cases':cases}
out=repo/'rust/horosa-western/test-data/primary-topocentric-prior-cases-v313.json'
out.write_bytes((json.dumps(meta,ensure_ascii=False,separators=(',',':'))+'\n').encode('utf-8'))
