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
cases = [
    ('along-neo-options', {'pdProjection':'in_zodiaco_lon','pdTradConverse':0,'pdAspectSide':2,
                           'pdPromAspectLat':4,'pdTruePosition':1,'pdLunarParallax':1}),
    ('along-classic-right', {'pdProjection':'in_zodiaco_lon','pdGeometry':'classic','pdAspectSide':1,
                             'pdPromAspectLat':3,'pdIgnoreSigLat':1}),
    ('along-extras', {'pdProjection':'in_zodiaco_lon','pdAntiscia':1,'pdTerms':1,'pdParallel':1,
                      'pdSignificators':['Stars','Cusps'],'pdPromissorTypes':['stars','cusps','lots']}),
    ('morinus-classic-options', {'pdProjection':'morinus','pdGeometry':'classic','pdAspectSide':1,
                                 'pdIgnorePromLat':1,'pdTruePosition':1}),
    ('horizontal-classic-options', {'pdProjection':'horizontal','pdGeometry':'classic','pdAspectSide':2,
                                    'pdIgnorePromLat':1,'pdLunarParallax':1}),
    ('koch-classic-options', {'pdProjection':'koch','pdGeometry':'classic','pdAspectSide':2,
                              'pdIgnorePromLat':1,'pdTruePosition':1}),
    ('topocentric-options', {'pdProjection':'topocentric','pdAspectSide':2,'pdLunarParallax':1}),
    ('under-pole-options', {'pdProjection':'placidus_under_pole','pdAspectSide':2,'pdTruePosition':1}),
    ('legacy-neo-left', {'pdProjection':'horosa_legacy','pdTradConverse':0,'pdAspectSide':2}),
    ('classic-extra-axes', {'pdProjection':'regiomontanus','pdGeometry':'classic',
                            'pdSignificators':['Desc','IC']}),
    ('campanus-south-classic', {'pdProjection':'campanus','pdGeometry':'classic','lat':'65s00',
                                'lon':'18e00','pdTradConverse':0,'pdAspectSide':1}),
]
sky_names = {'along-neo-options','morinus-classic-options','horizontal-classic-options',
             'koch-classic-options','topocentric-options','under-pole-options',
             'legacy-neo-left','classic-extra-axes'}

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
path = repo/'rust/horosa-western/test-data/primary-field-plane-extra-v313.json'
path.write_bytes((json.dumps({'source':'installed StarQue 3.13 PerPredict',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':out},
    ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
print('Wrote',len(out),'cases',flush=True)
