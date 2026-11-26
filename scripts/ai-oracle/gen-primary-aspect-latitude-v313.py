#!/usr/bin/env python3
"""Capture installed 3.13 primary-direction aspect latitude options."""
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
        'pdMethod':'core_alchabitius','pdProjection':'ptolemy','pdFrame':'alcabitius',
        'pdFramework':'aspect','pdtype':0,'pdYears':70,'pdTimeKey':'Ptolemy','pdDirect':1,'pdConverse':1}
cases = [(f'core-{mode}', {'pdPromAspectLat':mode}) for mode in range(5)]
cases += [
    ('meridian-house', {'pdFrame':'meridian','pdPromAspectLat':4}),
    ('porphyry-house', {'pdFrame':'porphyry','pdPromAspectLat':4}),
    ('equal-house', {'pdFrame':'equal','pdPromAspectLat':4}),
    ('hour-house', {'pdFrame':'equal_hour_circle','pdPromAspectLat':4}),
    ('along-cosine', {'pdMethod':'in_zodiaco_lon','pdProjection':'in_zodiaco_lon','pdPromAspectLat':2}),
    ('along-house', {'pdMethod':'in_zodiaco_lon','pdProjection':'in_zodiaco_lon','pdPromAspectLat':4}),
    ('edmund-linear', {'pdMethod':'in_zodiaco_abs','pdProjection':'in_zodiaco_abs','pdPromAspectLat':3}),
    ('edmund-house', {'pdMethod':'in_zodiaco_abs','pdProjection':'in_zodiaco_abs','pdPromAspectLat':4}),
    ('core-ignore', {'pdPromAspectLat':2,'pdIgnorePromLat':1}),
    ('core-position', {'pdPromAspectLat':3,'pdLunarParallax':1,'pdTruePosition':1,'pdAspectSide':2}),
    ('core-extras', {'pdPromAspectLat':2,'pdAntiscia':1,'pdTerms':1,'pdParallel':1,
                     'pdSignificators':['Stars','Cusps'],'pdPromissorTypes':['stars','cusps','lots']}),
    ('southern-house', {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12',
                        'southchart':1,'pdPromAspectLat':4}),
    ('sidereal-cosine', {'zodiacal':1,'siderealAyanamsa':'fagan_bradley','pdPromAspectLat':2}),
    ('future-linear', {'date':'2024/05/17','time':'11:30:00','pdPromAspectLat':3}),
    ('bce-house', {'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00',
                   'pdTimeKey':'Naibod','pdPromAspectLat':4}),
    ('mundane-inert', {'pdtype':1,'pdPromAspectLat':3}),
]
out = []
for name, options in cases:
    params = {**base, **options}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows = predict.getPrimaryDirection()
            sky = predict.getPrimaryDirection3D() if name in ('core-2','core-4','core-position','core-extras','along-cosine','edmund-linear') else None
        finally:
            pop_classical_request(token)
    item = {'name':name,'params':params,'rows':rows}
    if sky is not None:
        item.update({k:sky[k] for k in ('points','circles','frame')})
    out.append(item)
    print(name, len(rows), flush=True)

source = original/'astropy/astrostudy/perpredict.py'
path = repo/'rust/horosa-western/test-data/primary-aspect-latitude-v313.json'
path.write_bytes((json.dumps({'source':'installed StarQue 3.13 PerPredict',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':out},
    ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote',len(out),'cases',flush=True)
