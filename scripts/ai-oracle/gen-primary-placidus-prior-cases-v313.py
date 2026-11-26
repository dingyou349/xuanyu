#!/usr/bin/env python3
"""Re-execute older Placidus regression requests on the installed 3.13 source.

The prior sky date fixture applied the new time-key conversion to 3.12 arcs;
3.13 also changed In Mundo geometry, so capture complete real sky responses.
"""
import contextlib
import hashlib
import io
import json
import os
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT', Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/Horosa/resources/rt/project'))
sys.path[:0] = [str(original/'astropy'), str(original/'flatlib-ctrad2'), str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

fixtures = repo/'rust/horosa-western/test-data'
old_south = json.loads((fixtures/'mundane-southern-v312.json').read_text(encoding='utf8'))
old_sky = json.loads((fixtures/'mundane-sidereal-v312.json').read_text(encoding='utf8'))
old_dates = json.loads((fixtures/'primary-timekeys-sky-dates-v313.json').read_text(encoding='utf8'))['cases']
matrix = {'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
          'hsys':1,'pdtype':1,'pdProjection':'placidus','pdYears':30,'pdaspects':[0,60,90],
          'pdDirect':True,'pdConverse':True}
parallel = {'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
            'pdProjection':'placidus','pdYears':100,'pdaspects':[0],
            'pdParallel':True,'pdRaptParallel':True,'pdtype':1}
requests = [('prior-matrix', matrix, False),
            ('prior-southern', next(c['params'] for c in old_south if c['method']=='placidus'), False),
            ('prior-parallel', parallel, False)]
for c in old_sky:
    if not c['name'].startswith('placidus-'): continue
    q = dict(c['params'])
    if q['pdTimeKey'] in ('TrueSolarArc','VanDam'): q['pdSolarArcRegressive']=1
    requests.append(('prior-sky-'+c['name'], q, True))
for c in old_dates:
    if c['name'].startswith('placidus-'):
        requests.append(('prior-dates-'+c['name'], c['params'], True))

cases = []
for name, params, need_sky in requests:
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            if need_sky:
                sky = predict.getPrimaryDirection3D()
                rows = [[r['arc'],r['prom'],r['sig'],r['cat'],r['date']] for r in sky['rows']]
            else:
                rows = predict.getPrimaryDirection()
        finally:
            pop_classical_request(token)
    case = {'name':name,'params':params,'rows':rows}
    if name == 'prior-sky-placidus-sidereal-Brahe':
        case.update(points=sky['points'], circles=sky['circles'])
    cases.append(case)
    print(name, len(rows), flush=True)
sources = ('perpredict.py','pd_mundane.py','pd_semiarc_pole.py','pd_classic.py','pd_engine.py')
out = {'source':'installed StarQue 3.13 recapture of exact Placidus prior regression requests',
       'sourceSha256':{s:hashlib.sha256((original/'astropy/astrostudy'/s).read_bytes()).hexdigest() for s in sources},
       'cases':cases}
path = fixtures/'primary-placidus-prior-cases-v313.json'
path.write_bytes((json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote', len(cases), 'cases to', path, flush=True)
