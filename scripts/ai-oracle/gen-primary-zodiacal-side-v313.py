#!/usr/bin/env python3
"""Capture the installed 3.13 Ptolemy zodiacal aspect-side tables."""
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

births = {
    'hangzhou': {'date':'1990/01/01','time':'02:15:00','zone':'+08:00','lat':'30n00','lon':'120e00','hsys':0},
    'sydney': {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','hsys':0},
    'sidereal': {'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39n54','lon':'116e28','hsys':1,
                 'zodiacal':1,'siderealAyanamsa':'fagan_bradley'},
    'bce': {'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00','hsys':0},
}
base = {'pdMethod':'core_alchabitius','pdProjection':'ptolemy','pdFrame':'alcabitius',
        'pdFramework':'aspect','pdtype':0,'pdYears':50,'pdTimeKey':'Ptolemy','pdDirect':1,'pdConverse':1}
cases = [
    ('right-default', 'hangzhou', {'pdAspectSide':1}),
    ('left-default', 'hangzhou', {'pdAspectSide':2}),
    ('right-sydney', 'sydney', {'pdAspectSide':1,'pdaspects':[0,90,180]}),
    ('left-sydney', 'sydney', {'pdAspectSide':2,'pdaspects':[0,90,180]}),
    ('right-sidereal', 'sidereal', {'pdAspectSide':1}),
    ('left-bce', 'bce', {'pdAspectSide':2}),
    ('right-conjunction', 'hangzhou', {'pdAspectSide':1,'pdaspects':[0]}),
    ('left-without-conjunction', 'hangzhou', {'pdAspectSide':2,'pdaspects':[60,90,120,180]}),
    ('right-extensions', 'hangzhou', {'pdAspectSide':1,'pdAntiscia':1,'pdTerms':1,'pdParallel':1}),
    ('left-extensions', 'hangzhou', {'pdAspectSide':2,'pdAntiscia':1,'pdTerms':1,'pdParallel':1}),
    ('right-axes', 'hangzhou', {'pdAspectSide':1,'pdSignificators':['Desc','IC','Spirit','Cusps'],'pdPromissorTypes':['cusps']}),
    ('left-axes', 'hangzhou', {'pdAspectSide':2,'pdSignificators':['Desc','IC','Spirit','Cusps'],'pdPromissorTypes':['cusps']}),
    ('stars-both', 'hangzhou', {'pdSignificators':['Stars'],'pdPromissorTypes':['stars']}),
    ('stars-right', 'hangzhou', {'pdAspectSide':1,'pdSignificators':['Stars'],'pdPromissorTypes':['stars']}),
    ('stars-left', 'hangzhou', {'pdAspectSide':2,'pdSignificators':['Stars'],'pdPromissorTypes':['stars']}),
    ('stars-sidereal', 'sidereal', {'pdAspectSide':2,'pdaspects':[0,90,180],'pdSignificators':['Stars'],'pdPromissorTypes':['stars']}),
    ('stars-south', 'sydney', {'pdAspectSide':1,'pdaspects':[0,90,180],'pdSignificators':['Stars'],'pdPromissorTypes':['stars']}),
    ('right-direct', 'hangzhou', {'pdAspectSide':1,'pdConverse':0,'pdTimeKey':'Naibod'}),
    ('left-converse', 'hangzhou', {'pdAspectSide':2,'pdDirect':0,'pdTimeKey':'Naibod'}),
    ('right-recurrent', 'hangzhou', {'pdAspectSide':1,'pdYears':240,'pdaspects':[0,90]}),
    ('left-recurrent', 'hangzhou', {'pdAspectSide':2,'pdYears':240,'pdaspects':[0,90]}),
]
out = []
for name, birth, options in cases:
    params = {**births[birth], **base, **options}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows = predict.getPrimaryDirection()
            if name in ('right-default', 'left-default', 'stars-right', 'stars-sidereal', 'stars-south'):
                sky = predict.getPrimaryDirection3D()['rows']
                assert [[r['arc'],r['prom'],r['sig'],r['cat'],r['date']] for r in sky] == rows
            if name in ('stars-right', 'stars-sidereal', 'stars-south'):
                sky_points = predict.getPrimaryDirection3D()['points']
        finally:
            pop_classical_request(token)
    entry = {'name':name, 'params':params, 'rows':rows}
    if name in ('stars-right', 'stars-sidereal', 'stars-south'):
        entry['starPoints'] = {k:v for k,v in sky_points.items() if k.startswith(('FS_', 'FSD_', 'FSS_'))}
    out.append(entry)
    print(name, len(rows), flush=True)
path = repo/'rust/horosa-western/test-data/primary-zodiacal-side-v313.json'
source = original/'astropy/astrostudy/perpredict.py'
path.write_bytes((json.dumps({'source':'installed StarQue 3.13 PerPredict In Zodiaco Ptolemy',
                              'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),
                              'cases':out}, ensure_ascii=False, separators=(',',':'))+'\n').encode('utf-8'))
print('Wrote', len(out), 'cases to', path, flush=True)
