#!/usr/bin/env python3
"""Capture installed 3.13 primary-direction time-key conversions."""
import contextlib
import hashlib
import io
import json
import os
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT',
    Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/Horosa/resources/rt/project'))
sys.path[:0] = [str(original/'astropy'), str(original/'flatlib-ctrad2'), str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart

keys = ['Ptolemy','Naibod','NaibodRA','TrueSolarArc','TrueSolarArcMean','VanDam',
        'SymbolicSolarArc','Simmonite','BirthdaySunLon','Kepler','KeplerClassic','Brahe',
        'BraheClassic','AscendantArc','VerticalArc','Cardano','Umar','Wollner',
        'WollnerClassic','Plantiko','SynodicYear','SynodicYearClassic','Kundig',
        'SymbolicDegree','SymbolicYear','SymbolicMoon','SymbolicMoonClassic','SymbolicMonth',
        'SymbolicWeek','Quarterly','Quinary','Septenary','Novenary','NovenaryClassic',
        'Duodenary','SubDuodenary','SelfMeasure','User','Placidus_Key']
births = [
    ('hangzhou', {'date':'1990/01/01','time':'02:15:00','zone':'+08:00','lat':'30n00','lon':'120e00'}, 30, 120),
    ('sydney-leap', {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12'}, -33-52/60, 151+12/60),
    ('bce', {'date':'-44/03/15','time':'12:00:00','zone':'+00:00','lat':'40n00','lon':'10w00'}, 40, -10),
]
arcs = [-120.25, -9.611153258212141, -0.25, 0, 0.25, 8.423594058688536, 120.25, 361.5]
ages = [0, 0.25, 8.5, 30.25, 120.5, 361.5]
cases=[]
for name, birth, lat, lon in births:
    with contextlib.redirect_stdout(io.StringIO()):
        pc=PerChart({**birth, 'pdTimeKeyCustom':1.2345})
        chart=pc.getChart()
        predict=pc.getPredict()
    for key in keys:
        for regressive in (0,1):
            pc.pdTimeKey,pc.pdSolarArcRegressive=key,regressive
            convert,reverse=predict._pdTimeKeyConverter(chart)
            cases.append({'name':f'{name}-{key}-{regressive}', 'birthJd':float(chart.date.jd),
                'lat':lat,'lon':lon,'key':key,'custom':1.2345,'regressive':regressive,
                'forward':[{'arc':a,'years':float(convert(a))} for a in arcs],
                'reverse':[{'years':y,'direct':float(reverse(y,False)),'converse':float(reverse(y,True))} for y in ages]})
    print(name, len(keys)*2, flush=True)
source=original/'astropy/astrostudy/pd_engine.py'
meta={'source':'installed StarQue 3.13 pd_engine and PerPredict',
      'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':cases}
out=repo/'rust/horosa-ephe/test-data/primary-timekeys-v313.json'
out.write_bytes((json.dumps(meta,ensure_ascii=False,separators=(',',':'))+'\n').encode('utf-8'))
print(f'Wrote {len(cases)} cases to {out}',flush=True)
