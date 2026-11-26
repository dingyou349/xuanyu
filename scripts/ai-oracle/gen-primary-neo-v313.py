#!/usr/bin/env python3
"""Capture installed 3.13 traditional/nontraditional Ptolemy directions."""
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
    'future': {'date':'2024/05/17','time':'11:30:00','zone':'+10:00','lat':'33s52','lon':'151e12','hsys':0},
    'bce': {'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00','hsys':0},
}
base = {'pdMethod':'core_alchabitius','pdProjection':'ptolemy','pdFrame':'alcabitius',
        'pdFramework':'aspect','pdtype':0,'pdYears':50,'pdTimeKey':'Ptolemy',
        'pdDirect':1,'pdConverse':1,'pdTradConverse':0}
cases = [
    ('neo-default', 'hangzhou', {}),
    ('traditional-control', 'hangzhou', {'pdTradConverse':1}),
    ('neo-direct', 'hangzhou', {'pdConverse':0}),
    ('neo-converse', 'hangzhou', {'pdDirect':0}),
    ('neo-neither', 'hangzhou', {'pdDirect':0,'pdConverse':0}),
    ('neo-right', 'hangzhou', {'pdAspectSide':1}),
    ('neo-left', 'hangzhou', {'pdAspectSide':2}),
    ('neo-conjunction', 'hangzhou', {'pdaspects':[0]}),
    ('neo-extensions', 'hangzhou', {'pdAntiscia':1,'pdTerms':1,'pdParallel':1}),
    ('neo-axes', 'hangzhou', {'pdSignificators':['Desc','IC','Spirit','Cusps'],'pdPromissorTypes':['cusps']}),
    ('neo-stars', 'hangzhou', {'pdSignificators':['Stars'],'pdPromissorTypes':['stars'],'pdaspects':[0,90,180]}),
    ('neo-position', 'hangzhou', {'pdIgnoreSigLat':1,'pdIgnorePromLat':1,'pdLunarParallax':1,'pdTruePosition':1}),
    ('neo-sydney', 'sydney', {'pdAspectSide':1}),
    ('neo-southchart', 'sydney', {'southchart':1,'pdSignificators':['Desc','IC'],'pdAntiscia':1}),
    ('neo-sidereal', 'sidereal', {'pdAspectSide':2}),
    ('neo-future', 'future', {'pdTruePosition':1,'pdLunarParallax':1}),
    ('neo-bce', 'bce', {'pdTimeKey':'Naibod'}),
    ('neo-long', 'hangzhou', {'pdYears':240,'pdaspects':[0,90]}),
    ('neo-solar', 'hangzhou', {'pdTimeKey':'TrueSolarArc','pdSolarArcRegressive':1}),
]
out = []
for name, birth, options in cases:
    params = {**births[birth], **base, **options}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows = predict.getPrimaryDirection()
            sky = predict.getPrimaryDirection3D() if name in ('neo-default','neo-extensions','neo-position','neo-southchart') else None
            if sky is not None:
                assert [[r['arc'],r['prom'],r['sig'],r['cat'],r['date']] for r in sky['rows']] == rows
        finally:
            pop_classical_request(token)
    entry = {'name':name,'params':params,'rows':rows}
    if sky is not None: entry['points'] = sky['points']
    out.append(entry)
    print(name,len(rows),flush=True)
path = repo/'rust/horosa-western/test-data/primary-neo-v313.json'
source = original/'astropy/astrostudy/perpredict.py'
path.write_text(json.dumps({'source':'installed StarQue 3.13 PerPredict','sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),
                            'cases':out},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
print('Wrote',len(out),'cases to',path,flush=True)
