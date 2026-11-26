#!/usr/bin/env python3
"""Capture 3.13 zodiacal Placidus under-pole rows and selected skies."""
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
        'pdFramework':'aspect','pdtype':0,'pdYears':70,'pdTimeKey':'Ptolemy','pdDirect':1,'pdConverse':1}
variants = [(f'mode-{mode}', {'pdPromAspectLat':mode}) for mode in range(5)]
variants += [
    ('classic', {'pdGeometry':'classic'}),
    ('neo-left', {'pdTradConverse':0,'pdAspectSide':2}),
    ('right-mode-2', {'pdAspectSide':1,'pdPromAspectLat':2}),
    ('mode-1-ignore', {'pdPromAspectLat':1,'pdIgnorePromLat':1}),
    ('mode-4-position', {'pdPromAspectLat':4,'pdLunarParallax':1,'pdTruePosition':1}),
    ('extras', {'pdAntiscia':1,'pdTerms':1,'pdParallel':1,'pdSignificators':['Stars','Cusps'],
                'pdPromissorTypes':['stars','cusps','lots']}),
    ('sydney', {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12',
                'southchart':1,'pdPromAspectLat':4}),
    ('sidereal', {'zodiacal':1,'siderealAyanamsa':'fagan_bradley','pdPromAspectLat':2}),
    ('future', {'date':'2024/05/17','time':'11:30:00','pdPromAspectLat':3}),
    ('bce', {'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00','pdTimeKey':'Naibod'}),
    ('long-years', {'pdYears':370,'pdaspects':[0,90]}),
    ('ignore-both', {'pdIgnoreSigLat':1,'pdIgnorePromLat':1,'pdPromAspectLat':2}),
    ('direct-only', {'pdDirect':1,'pdConverse':0}),
    ('converse-only', {'pdDirect':0,'pdConverse':1}),
    ('without-conjunction', {'pdaspects':[60,90,120,180],'pdAntiscia':1,'pdParallel':1}),
    ('other-frame', {'pdFrame':'equal','pdSignificators':['Cusps'],'pdPromAspectLat':4}),
    ('seconds-coordinates', {'lat':'31n38:24','lon':'118e27:18','pdPromAspectLat':4}),
    ('classic-neo', {'pdGeometry':'classic','pdTradConverse':0,'pdPromAspectLat':2}),
    ('high-north', {'lat':'65n00','lon':'18e00','pdPromAspectLat':2}),
    ('high-south', {'lat':'65s00','lon':'18e00','pdPromAspectLat':4}),
]
cases = [(f'{projection}-{name}', {'pdMethod':'core_alchabitius','pdProjection':projection,'pdFrame':'alcabitius',**options})
         for projection in ('placidus_under_pole',) for name, options in variants]
matrix = {'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39N54','lon':'116E28',
          'hsys':1,'pdtype':0,'pdYears':30,'pdDirect':True,'pdConverse':True,
          'pdProjection':'placidus_under_pole'}
cases += [(f'placidus_under_pole-matrix-{name}', {**matrix,'pdaspects':aspects})
          for name, aspects in [('conjunction',[0]),('nonconjunction',[0,60,90])]]
out = []
for name, options in cases:
    params = options if '-matrix-' in name else {**base, **options}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows = predict.getPrimaryDirection()
            sky = predict.getPrimaryDirection3D() if name in tuple(f'{p}-{n}' for p in ('placidus_under_pole',) for n in ('mode-0','mode-1','mode-4','neo-left','mode-4-position','extras','other-frame','seconds-coordinates','high-north','high-south')) else None
        finally:
            pop_classical_request(token)
    item = {'name':name,'params':params,'rows':rows}
    if sky is not None:
        item.update({k:sky[k] for k in ('points','circles','frame')})
    out.append(item)
    print(name, len(rows), flush=True)

source = original/'astropy/astrostudy/perpredict.py'
path = repo/'rust/horosa-western/test-data/primary-under-pole-zodiacal-v313.json'
path.write_bytes((json.dumps({'source':'installed StarQue 3.13 PerPredict',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':out},
    ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote',len(out),'cases',flush=True)
