#!/usr/bin/env python3
"""Capture installed 3.13 In Mundo fallback kernels and their option switches."""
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

base = {'date':'1990/05/18','time':'10:00:00','zone':'+08:00','lat':'31n38','lon':'118e27','hsys':1,
        'pdMethod':'core_alchabitius','pdFramework':'aspect','pdtype':1,'pdYears':50,
        'pdTimeKey':'Ptolemy','pdDirect':1,'pdConverse':1}
variants = [
    ('default', {}),
    ('left', {'pdAspectSide':2}),
    ('right', {'pdAspectSide':1}),
    ('neo', {'pdTradConverse':0}),
    ('neo-left-direct', {'pdTradConverse':0,'pdAspectSide':2,'pdDirect':1,'pdConverse':0}),
    ('neo-right-converse', {'pdTradConverse':0,'pdAspectSide':1,'pdDirect':0,'pdConverse':1}),
    ('ignore-sig', {'pdIgnoreSigLat':1}),
    ('ignore-prom', {'pdIgnorePromLat':1}),
    ('parallax', {'pdLunarParallax':1}),
    ('true-position', {'pdTruePosition':1}),
    ('point-options', {'pdLunarParallax':1,'pdTruePosition':1,'pdIgnoreSigLat':1,'pdIgnorePromLat':1}),
    ('parallel', {'pdParallel':1}),
    ('rapt', {'pdRaptParallel':1,'pdaspects':[0]}),
    ('extras', {'pdAntiscia':1,'pdTerms':1,'pdParallel':1,'pdSignificators':['Stars','Cusps'],
                'pdPromissorTypes':['stars','cusps','lots']}),
    ('sydney', {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','southchart':1}),
    ('sidereal', {'zodiacal':1,'siderealAyanamsa':'fagan_bradley'}),
    ('future', {'date':'2024/05/17','time':'11:30:00'}),
    ('bce', {'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00','pdTimeKey':'Naibod'}),
    ('long-years', {'pdYears':370,'pdaspects':[0,90]}),
    ('without-conjunction', {'pdaspects':[60,90,120,180],'pdAntiscia':1}),
    ('seconds-coordinates', {'lat':'31n38:24','lon':'118e27:18'}),
    ('high-north', {'lat':'65n00'}),
    ('high-south', {'lat':'65s00'}),
]
projections = ('zodiacal','ra_direct','in_zodiaco_lon','in_zodiaco_abs','placidus_under_pole','horosa_legacy')
cases = [(f'{projection}-{name}', {'pdProjection':projection,'pdFrame':'alcabitius',**options})
         for projection in projections for name, options in variants]
cases += [(f'ptolemy-{frame}-{name}', {'pdProjection':'ptolemy','pdFrame':frame,**options})
          for frame in ('placidus','regiomontanus','campanus','topocentric','morinus','koch','wholesign')
          for name,options in variants if name in ('default','neo-left-direct','point-options')]
sky_names = {'default','neo-left-direct','point-options','extras','seconds-coordinates'}
prior_only = '--prior-only' in sys.argv
if prior_only:
    prior_path = repo/'rust/horosa-western/test-data/mundane-projection-dispatch-v312.json'
    prior = json.loads(prior_path.read_text(encoding='utf8'))
    cases = [(case['name']+'-prior', case['params']) for case in prior]
out = []
for name, options in cases:
    params = {**base, **options}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows = predict.getPrimaryDirection()
            sky = predict.getPrimaryDirection3D() if prior_only or name.startswith('ptolemy-') or name.split('-',1)[1] in sky_names else None
        finally:
            pop_classical_request(token)
    item = {'name':name,'params':params,'rows':rows}
    if sky is not None:
        item.update({k:sky[k] for k in ('points','circles','frame')})
    out.append(item)
    print(name, len(rows), flush=True)
source = original/'astropy/astrostudy/perpredict.py'
path = repo/'rust/horosa-western/test-data'/('primary-mundane-baseline-prior-v313.json' if prior_only else 'primary-mundane-baseline-v313.json')
path.write_bytes((json.dumps({'source':'installed StarQue 3.13 PerPredict',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':out},
    ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote',len(out),'cases',flush=True)
