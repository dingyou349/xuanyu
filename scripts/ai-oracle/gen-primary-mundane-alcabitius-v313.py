#!/usr/bin/env python3
"""Capture installed 3.13 In Mundo Alcabitius tables and one 3D dispatch."""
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

births = {
    'hangzhou': {'date':'1990/01/01','time':'02:15:00','zone':'+08:00','lat':'30n00','lon':'120e00','hsys':0},
    'sydney': {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','hsys':0},
    'beijing': {'date':'1990/03/15','time':'12:30:00','zone':'+08:00','lat':'39n54','lon':'116e28','hsys':1,
                'zodiacal':1,'siderealAyanamsa':'fagan_bradley'},
    'bce': {'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00','hsys':0},
    'dawn': {'date':'1990/01/01','time':'06:45:00','zone':'+08:00','lat':'30n00','lon':'120e00','hsys':0},
    'seconds': {'date':'1990/01/01','time':'06:45:00','zone':'+08:00','lat':'30n12:34','lon':'120e34:56','hsys':0},
    'polar-north': {'date':'1990/06/01','time':'06:45:00','zone':'+08:00','lat':'68n00','lon':'120e00','hsys':0},
    'polar-south': {'date':'1990/06/01','time':'06:45:00','zone':'+08:00','lat':'68s00','lon':'120e00','hsys':0},
}
base = {'pdMethod':'core_alchabitius','pdProjection':'ptolemy','pdFrame':'alcabitius',
        'pdFramework':'aspect','pdtype':1,'pdYears':50,'pdTimeKey':'Ptolemy','pdDirect':1,'pdConverse':1}
cases = [
    ('default-hangzhou', 'hangzhou', {}), ('default-sydney', 'sydney', {}),
    ('default-sidereal', 'beijing', {}), ('default-bce', 'bce', {}),
    ('only-conjunction', 'hangzhou', {'pdaspects':[0]}),
    ('without-conjunction', 'hangzhou', {'pdaspects':[60,90,120,180]}),
    ('direct', 'hangzhou', {'pdDirect':1,'pdConverse':0}),
    ('converse', 'hangzhou', {'pdDirect':0,'pdConverse':1}),
    ('recurrent', 'hangzhou', {'pdYears':240,'pdaspects':[0,90]}),
    ('extensions', 'beijing', {'pdAntiscia':1,'pdTerms':1,'pdParallel':1,'pdRaptParallel':1,
                               'pdSignificators':['Desc','IC']}),
    ('extras', 'hangzhou', {'pdSignificators':['Spirit','Cusps'],'pdPromissorTypes':['cusps']}),
    ('classic', 'sydney', {'pdGeometry':'classic','pdParallel':1,'pdAntiscia':1}),
    ('neo', 'hangzhou', {'pdTradConverse':0}),
    ('neo-right', 'sydney', {'pdTradConverse':0,'pdAspectSide':1}),
    ('left', 'hangzhou', {'pdAspectSide':2}),
    ('ignored-significator-latitude', 'hangzhou', {'pdIgnoreSigLat':1}),
    ('ignored-promissor-latitude', 'sydney', {'pdIgnorePromLat':1}),
    ('ignored-both-latitudes', 'beijing', {'pdIgnoreSigLat':1,'pdIgnorePromLat':1,'pdAntiscia':1,'pdParallel':1}),
    ('true-position', 'hangzhou', {'pdTruePosition':1}),
    ('lunar-parallax', 'sydney', {'pdLunarParallax':1}),
    ('true-and-parallax', 'beijing', {'pdTruePosition':1,'pdLunarParallax':1}),
    ('neo-regressive-sun', 'hangzhou', {'pdTradConverse':0,'pdTimeKey':'TrueSolarArc','pdSolarArcRegressive':1}),
    ('nonconjunction-extensions', 'hangzhou', {'pdaspects':[60,90], 'pdAntiscia':1, 'pdTerms':1,'pdParallel':1}),
    ('stars', 'hangzhou', {'pdSignificators':['Stars'],'pdPromissorTypes':['stars']}),
    ('lots-and-syzygy', 'hangzhou', {'pdSignificators':['Lots','Syzygy'],'pdPromissorTypes':['lots']}),
    ('seconds-coordinates', 'seconds', {}),
    ('polar-north', 'polar-north', {}), ('polar-south', 'polar-south', {}),
    ('dawn-ptolemy5-true-position', 'dawn', {'sectBuffer':'ptolemy5','pdTruePosition':1}),
    ('dawn-apparent-true-position', 'dawn', {'sectBuffer':'apparent','pdTruePosition':1}),
]
out_cases = []
for name, birth, options in cases:
    params = {**births[birth], **base, **options}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows = predict.getPrimaryDirection()
            if name == 'default-hangzhou':
                sky = predict.getPrimaryDirection3D()['rows']
                assert [[r['arc'],r['prom'],r['sig'],r['cat'],r['date']] for r in sky] == rows
        finally:
            pop_classical_request(token)
    out_cases.append({'name':name, 'params':params, 'rows':rows})
    print(name, len(rows), flush=True)
sources = ('perpredict.py','pd_mundane.py','pd_classic.py')
meta = {'source':'installed StarQue 3.13 PerPredict In Mundo Alcabitius',
        'sourceSha256': {s:hashlib.sha256((original/'astropy/astrostudy'/s).read_bytes()).hexdigest() for s in sources},
        'cases':out_cases}
out = repo/'rust/horosa-western/test-data/primary-mundane-alcabitius-v313.json'
out.write_bytes((json.dumps(meta,ensure_ascii=False,separators=(',',':'))+'\n').encode('utf-8'))
print(f'Wrote {len(out_cases)} cases to {out}', flush=True)
