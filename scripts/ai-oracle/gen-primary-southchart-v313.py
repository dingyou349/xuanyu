#!/usr/bin/env python3
"""Capture primary direction tables for the installed 3.13 south chart."""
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
    'sydney': {'date':'2000/02/29', 'time':'23:45:30', 'zone':'+10:00', 'lat':'33s52', 'lon':'151e12', 'hsys':0},
    'future': {'date':'2024/05/17', 'time':'11:30:00', 'zone':'+10:00', 'lat':'33s52', 'lon':'151e12', 'hsys':0},
    'north': {'date':'1990/01/01', 'time':'02:15:00', 'zone':'+08:00', 'lat':'30n00', 'lon':'120e00', 'hsys':0},
    'north_sidereal': {'date':'1990/03/15', 'time':'12:30:00', 'zone':'+08:00', 'lat':'39n54', 'lon':'116e28', 'hsys':1, 'zodiacal':1, 'siderealAyanamsa':'fagan_bradley'},
}
base = {'pdMethod':'core_alchabitius', 'pdProjection':'ptolemy', 'pdFrame':'alcabitius',
        'pdFramework':'aspect', 'pdtype':0, 'pdYears':35, 'pdTimeKey':'Ptolemy',
        'pdDirect':1, 'pdConverse':1, 'southchart':1}
variants = [
    ('zodiac-default', 'sydney', {}),
    ('zodiac-future', 'future', {}),
    ('zodiac-north-control', 'north', {}),
    ('zodiac-sidereal', 'sydney', {'zodiacal':1, 'siderealAyanamsa':'fagan_bradley'}),
    ('zodiac-right', 'sydney', {'pdAspectSide':1}),
    ('zodiac-extra', 'sydney', {'pdaspects':[0,90], 'pdAntiscia':1, 'pdTerms':1,
        'pdSignificators':['Desc','IC','Spirit','Cusps','Stars'], 'pdPromissorTypes':['cusps','stars']}),
    ('zodiac-topo-moon', 'sydney', {'topocentricMoon':1}),
    ('zodiac-topo-parallax', 'sydney', {'topocentricMoon':1, 'pdLunarParallax':1}),
    ('zodiac-true', 'sydney', {'pdTruePosition':1}),
    ('zodiac-parallax', 'sydney', {'pdLunarParallax':1}),
    ('zodiac-ignore', 'sydney', {'pdIgnoreSigLat':1, 'pdIgnorePromLat':1}),
    ('zodiac-true-extra', 'sydney', {'pdTruePosition':1, 'pdLunarParallax':1, 'pdAntiscia':1, 'pdaspects':[0,90]}),
    ('zodiac-north-true-parallax', 'north', {'pdTruePosition':1, 'pdLunarParallax':1}),
    ('zodiac-north-sidereal-axes', 'north_sidereal', {'pdYears':50, 'pdaspects':[0,90,180], 'pdAntiscia':1, 'pdTerms':1, 'pdParallel':1, 'pdRaptParallel':1, 'pdSignificators':['Desc','IC'], 'pdPromissorTypes':['cusps']}),
    ('zodiac-true-parallax', 'sydney', {'pdTruePosition':1, 'pdLunarParallax':1}),
    ('mundane-alcabitius', 'sydney', {'pdtype':1}),
    ('mundane-alcabitius-future', 'future', {'pdtype':1}),
    ('mundane-placidus', 'sydney', {'pdtype':1, 'pdProjection':'placidus', 'pdFrame':'placidus', 'pdMethod':'placidus'}),
    ('mundane-regio', 'sydney', {'pdtype':1, 'pdProjection':'regiomontanus', 'pdFrame':'regiomontanus', 'pdMethod':'regiomontanus'}),
    ('mundane-meridian', 'sydney', {'pdtype':1, 'pdFrame':'meridian', 'pdMethod':'meridian'}),
]
cases = []
for name, birth, options in variants:
    params = {**births[birth], **base, **options}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows = predict.getPrimaryDirection()
            sky = predict.getPrimaryDirection3D()
            assert [[r['arc'], r['prom'], r['sig'], r['cat'], r['date']] for r in sky['rows']] == rows
        finally:
            pop_classical_request(token)
    cases.append({'name':name, 'params':params, 'rows':rows, 'points':sky['points']})
    print(name, len(rows), len(sky['points']), flush=True)
source = original/'astropy/astrostudy/perpredict.py'
path = repo/'rust/horosa-western/test-data/primary-southchart-v313.json'
path.write_text(json.dumps({'source':'installed StarQue 3.13',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(), 'cases':cases},
    ensure_ascii=False, separators=(',',':'))+'\n', encoding='utf8')
print('Wrote', len(cases), 'cases to', path, flush=True)
