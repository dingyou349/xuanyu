#!/usr/bin/env python3
"""Capture installed 3.13 mundane Morinus, Horizontal and Koch event tables."""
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
        'pdFramework':'aspect','pdtype':1,'pdYears':70,'pdTimeKey':'Ptolemy','pdDirect':1,'pdConverse':1}
variants = [
    ('default', {}),
    ('classic', {'pdGeometry':'classic'}),
    ('neo-left', {'pdTradConverse':0,'pdAspectSide':2}),
    ('right', {'pdAspectSide':1}),
    ('parallel', {'pdParallel':1}),
    ('parallel-classic', {'pdParallel':1,'pdGeometry':'classic'}),
    ('rapt', {'pdRaptParallel':1,'pdaspects':[0]}),
    ('rapt-classic', {'pdRaptParallel':1,'pdGeometry':'classic','pdaspects':[0]}),
    ('point-options', {'pdLunarParallax':1,'pdTruePosition':1,'pdIgnoreSigLat':1,'pdIgnorePromLat':1}),
    ('extras', {'pdAntiscia':1,'pdTerms':1,'pdParallel':1,'pdSignificators':['Stars','Cusps'],
                'pdPromissorTypes':['stars','cusps','lots']}),
    ('sydney', {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','southchart':1}),
    ('sidereal', {'zodiacal':1,'siderealAyanamsa':'fagan_bradley'}),
    ('future', {'date':'2024/05/17','time':'11:30:00'}),
    ('bce', {'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00','pdTimeKey':'Naibod'}),
    ('long-years', {'pdYears':370,'pdaspects':[0,90]}),
    ('direct-only', {'pdDirect':1,'pdConverse':0}),
    ('converse-only', {'pdDirect':0,'pdConverse':1}),
    ('without-conjunction', {'pdaspects':[60,90,120,180],'pdAntiscia':1}),
    ('other-frame', {'pdFrame':'equal','pdSignificators':['Cusps']}),
    ('seconds-coordinates', {'lat':'31n38:24','lon':'118e27:18'}),
    ('classic-neo', {'pdGeometry':'classic','pdTradConverse':0,'pdaspects':[0,90]}),
    ('high-north', {'lat':'65n00'}),
    ('high-south', {'lat':'65s00'}),
]
cases = [(f'{projection}-{name}', {'pdMethod':'core_alchabitius','pdProjection':projection,'pdFrame':'alcabitius',**options})
         for projection in ('morinus','horizontal','koch') for name, options in variants]
cases.append(('legacy-morinus', {'pdMethod':'morinus'}))
out = []
for name, options in cases:
    params = {**base, **options}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows = predict.getPrimaryDirection()
            sky = predict.getPrimaryDirection3D() if name.startswith('legacy-') or name in tuple(
                f'{p}-{n}' for p in ('morinus','horizontal','koch')
                for n in ('default','classic','neo-left','parallel','point-options','extras','other-frame','seconds-coordinates')) else None
        finally:
            pop_classical_request(token)
    item = {'name':name,'params':params,'rows':rows}
    if sky is not None:
        item.update({k:sky[k] for k in ('points','circles','frame')})
    out.append(item)
    print(name, len(rows), flush=True)

source = original/'astropy/astrostudy/perpredict.py'
path = repo/'rust/horosa-western/test-data/primary-new-circles-mundane-v313.json'
path.write_bytes((json.dumps({'source':'installed StarQue 3.13 PerPredict',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':out},
    ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote',len(out),'cases',flush=True)
