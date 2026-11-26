#!/usr/bin/env python3
"""Capture installed 3.13 Field Plane event rows and selected sky results."""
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
        'pdFramework':'aspect','pdtype':4,'pdYears':70,'pdTimeKey':'Ptolemy','pdDirect':1,'pdConverse':1,
        'pdMethod':'core_alchabitius','pdFrame':'alcabitius'}
projections = ('ptolemy','placidus','regiomontanus','campanus','topocentric','placidus_under_pole',
               'zodiacal','ra_direct','in_zodiaco_lon','in_zodiaco_abs','morinus','horizontal','koch')
cases = [(f'{p}-default', {'pdProjection':p}) for p in projections]
cases += [
    ('ptolemy-classic', {'pdProjection':'ptolemy','pdGeometry':'classic'}),
    ('placidus-classic', {'pdProjection':'placidus','pdGeometry':'classic'}),
    ('regiomontanus-classic', {'pdProjection':'regiomontanus','pdGeometry':'classic'}),
    ('edmund-classic', {'pdProjection':'in_zodiaco_abs','pdGeometry':'classic'}),
    ('ignore-prom', {'pdProjection':'ptolemy','pdIgnorePromLat':1}),
    ('classic-ignore-prom', {'pdProjection':'ptolemy','pdGeometry':'classic','pdIgnorePromLat':1}),
    ('ignore-sig', {'pdProjection':'ptolemy','pdIgnoreSigLat':1}),
    ('true-position', {'pdProjection':'ptolemy','pdLunarParallax':1,'pdTruePosition':1}),
    ('neo-left', {'pdProjection':'placidus','pdTradConverse':0,'pdAspectSide':2}),
    ('right', {'pdProjection':'regiomontanus','pdAspectSide':1}),
    ('extras', {'pdProjection':'ptolemy','pdAntiscia':1,'pdTerms':1,'pdParallel':1,
                'pdSignificators':['Stars','Cusps'],'pdPromissorTypes':['stars','cusps','lots']}),
    ('sydney', {'pdProjection':'ptolemy','date':'2000/02/29','time':'23:45:30','zone':'+10:00',
                'lat':'33s52','lon':'151e12','southchart':1}),
    ('sidereal', {'pdProjection':'placidus','zodiacal':1,'siderealAyanamsa':'fagan_bradley'}),
    ('future', {'pdProjection':'ptolemy','date':'2024/05/17','time':'11:30:00'}),
    ('bce', {'pdProjection':'ptolemy','date':'-44/03/15','time':'12:00:00','zone':'+00:00',
             'lat':'40n00','lon':'10w00','pdTimeKey':'Naibod'}),
    ('long-years', {'pdProjection':'ptolemy','pdYears':370,'pdaspects':[0,90]}),
    ('without-conjunction', {'pdProjection':'ptolemy','pdaspects':[60,90,120,180],'pdAntiscia':1}),
    ('direct-only', {'pdProjection':'ptolemy','pdDirect':1,'pdConverse':0}),
    ('converse-only', {'pdProjection':'ptolemy','pdDirect':0,'pdConverse':1}),
    ('high-north', {'pdProjection':'placidus','lat':'65n00','lon':'18e00'}),
    ('high-south', {'pdProjection':'regiomontanus','lat':'65s00','lon':'18e00'}),
]
sky_names = {'ptolemy-default','ptolemy-classic','placidus-default','regiomontanus-default',
             'edmund-classic','ignore-prom','true-position','neo-left','extras','sydney','high-north'}
out = []
for name, options in cases:
    params = {**base, **options}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows = predict.getPrimaryDirection()
            sky = predict.getPrimaryDirection3D() if name in sky_names else None
        finally:
            pop_classical_request(token)
    item = {'name':name,'params':params,'rows':rows}
    if sky is not None:
        item.update({k:sky[k] for k in ('points','circles','frame')})
    out.append(item)
    print(name, len(rows), flush=True)

source = original/'astropy/astrostudy/perpredict.py'
path = repo/'rust/horosa-western/test-data/primary-field-plane-v313.json'
path.write_bytes((json.dumps({'source':'installed StarQue 3.13 PerPredict',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':out},
    ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote',len(out),'cases',flush=True)
