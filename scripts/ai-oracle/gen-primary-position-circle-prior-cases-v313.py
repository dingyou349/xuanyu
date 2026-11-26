#!/usr/bin/env python3
"""Recapture the exact Regiomontanus/Campanus 3.12 regression requests on 3.13."""
import contextlib, hashlib, io, json, os, sys
from pathlib import Path
repo=Path(__file__).resolve().parents[2]
original=Path(os.environ.get('HOROSA_ORIGINAL_ROOT',Path(os.environ.get('LOCALAPPDATA',''))/'Programs/Horosa/resources/rt/project'))
sys.path[:0]=[str(original/'astropy'),str(original/'flatlib-ctrad2'),str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request
fixtures=repo/'rust/horosa-western/test-data'
south=json.loads((fixtures/'mundane-southern-v312.json').read_text(encoding='utf8'))
base={'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
      'hsys':1,'pdtype':1,'pdYears':30,'pdaspects':[0,60,90],'pdDirect':True,'pdConverse':True}
requests=[]
for method in ('regiomontanus','campanus'):
    requests.append((method+'-prior-matrix',{**base,'pdProjection':method}))
    requests.append((method+'-prior-southern',next(c['params'] for c in south if c['method']==method)))
    q={**base,'pdProjection':method,'pdYears':25,'pdaspects':[0,60]}
    q['pdRaptParallel' if method=='regiomontanus' else 'pdParallel']=True
    requests.append((method+'-prior-parallel',q))
cases=[]
for name,params in requests:
    with contextlib.redirect_stdout(io.StringIO()):
        token=push_classical_request(params)
        try: rows=PerChart(dict(params)).getPredict().getPrimaryDirection()
        finally: pop_classical_request(token)
    cases.append({'name':name,'params':params,'rows':rows})
    print(name,len(rows),flush=True)
sources=('perpredict.py','pd_mundane.py','pd_classic.py','pd_semiarc_pole.py','pd_engine.py')
output={'source':'installed StarQue 3.13 recapture of exact prior regression requests',
        'sourceSha256':{s:hashlib.sha256((original/'astropy/astrostudy'/s).read_bytes()).hexdigest() for s in sources},'cases':cases}
path=fixtures/'primary-position-circle-prior-cases-v313.json'
path.write_bytes((json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote',len(cases),'cases to',path)
