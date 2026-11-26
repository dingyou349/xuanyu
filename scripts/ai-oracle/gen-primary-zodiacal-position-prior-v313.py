#!/usr/bin/env python3
"""Recapture the exact earlier zodiacal regression inputs on installed 3.13."""
import contextlib
import hashlib
import io
import json
import os
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT', Path(os.environ['LOCALAPPDATA']) / 'Programs/Horosa/resources/rt/project'))
sys.path[:0] = [str(original/'astropy'), str(original/'flatlib-ctrad2'), str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

projections = ('placidus', 'regiomontanus', 'campanus', 'topocentric')
matrix = {'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
          'hsys':1,'pdtype':0,'pdYears':30,'pdDirect':True,'pdConverse':True}
requests = []
for projection in projections:
    for name, aspects in [('conjunction',[0]), ('nonconjunction',[0,60,90])]:
        requests.append((f'{projection}-matrix-{name}', {**matrix,'pdProjection':projection,'pdaspects':aspects}, False))

roster = {'date':'1990/01/01','time':'12:00:00','zone':'+08:00','lat':'39n54','lon':'116e24',
          'pdYears':50,'pdaspects':[0,90],'pdFrame':'alcabitius'}
for projection in ('regiomontanus','topocentric'):
    requests.append((f'{projection}-fortune', {**roster,'pdProjection':projection,'pdMethod':projection,
                                                  'pdSignificators':['Lots']}, False))
requests.append(('topocentric-order', {**roster,'pdProjection':'topocentric','pdMethod':'topocentric',
    'pdSignificators':['Desc','IC','Spirit','Syzygy','Cusps','Stars','Lots'],
    'pdPromissorTypes':['cusps','stars','lots']}, False))

# These prior Rust tests use numeric latitude/longitude aliases.  Translate
# them to the same DMS input required by PerChart, retaining the request in
# the fixture so that the test also checks its exact original parameters.
sky_base = {'date':'1990-01-01','time':'12:00:00','zone':'+08:00',
            'latitude':39.9,'longitude':116.4,'gender':'male','pdYears':50,
            'pdaspects':[0,90]}
for projection in projections:
    requests.append((f'{projection}-sky-projection', {**sky_base,'pdProjection':projection,'pdFrame':'alcabitius'}, True))
    requests.append((f'{projection}-sky-method', {**sky_base,'pdProjection':projection,'pdMethod':projection}, True))

event = {'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
         'hsys':3,'pdFrame':'alcabitius','pdAntiscia':1,'pdParallel':1,'pdTerms':1}
for projection in projections:
    requests.append((f'{projection}-event-points', {**event,'pdProjection':projection}, True))
requests.append(('placidus-event-extra', {**event,'pdProjection':'placidus',
                                           'pdSignificators':['Syzygy']}, True))
category = {'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
            'pdProjection':'topocentric','pdFrame':'alcabitius'}
requests.append(('topocentric-event-z', category, True))
requests.append(('topocentric-event-m', {**category,'pdtype':1}, True))

cases = []
for name, params, with_sky in requests:
    source_params = dict(params)
    if 'latitude' in source_params:
        source_params.update(lat='39n54',lon='116e24')
        source_params.pop('latitude')
        source_params.pop('longitude')
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(source_params)
        try:
            predict = PerChart(source_params).getPredict()
            rows = predict.getPrimaryDirection()
            sky = predict.getPrimaryDirection3D() if with_sky else None
        finally:
            pop_classical_request(token)
    case = {'name':name,'params':params,'rows':rows}
    if sky is not None:
        case.update({key:sky[key] for key in ('points','circles','frame')})
    cases.append(case)
    print(name, len(rows), flush=True)

source = original/'astropy/astrostudy/perpredict.py'
output = {'source':'installed StarQue 3.13 recapture of prior zodiacal regressions',
          'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':cases}
path = repo/'rust/horosa-western/test-data/primary-zodiacal-position-prior-v313.json'
path.write_bytes((json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote', len(cases), 'cases', flush=True)
