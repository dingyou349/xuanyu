#!/usr/bin/env python3
"""Freeze planet-return outputs from the installed StarQue 3.13 Python engine.

Run with the reference application's Python. HOROSA_ORIGINAL_ROOT may point
to another copy of its source tree; the default is the installed runtime.
"""
import hashlib
import json
import os
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
default = Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/Horosa/resources/rt/project'
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT', default))
sys.path[:0] = [str(original/'astropy'), str(original/'flatlib-ctrad2'), str(original/'vendor')]
from astrostudy.astroextra_parts.cycles import compute_planet_return

base = {'date':'1990/01/05','time':'10:00:00','zone':'+08:00','lat':'31n14','lon':'121e28'}
cases = []
for body in ('Saturn','Jupiter','Node','Sun','Moon','Mercury','Venus','Mars','Uranus','Neptune','Pluto'):
    cases.append((f'{body}-default', {**base,'body':body,'count':1}))
cases.extend([
    ('Saturn-retrograde', {**base,'date':'1990/05/18','body':'Saturn','count':2}),
    ('Mercury-multiple', {**base,'body':'Mercury','count':4}),
    ('Node-true', {**base,'body':'Node','count':1,'westNodeType':'true'}),
    ('Node-guolao-true', {**base,'body':'Node','count':1,'guolaoNodeType':'true'}),
    ('Sun-sidereal', {**base,'body':'Sun','count':5,'zodiacal':1,'siderealAyanamsa':'lahiri'}),
    ('Jupiter-historical', {**base,'date':'1500/03/01','time':'05:20:00','zone':'-04:30','body':'Jupiter','count':2}),
])
# Every count offered by the 3.13 selector, plus a distant return which can
# exceed the installed ephemeris range and must remain explicitly not found.
for count in (1,2,3,4,5,6,8,10,12):
    cases.append((f'Moon-count-{count}', {**base,'body':'Moon','count':count}))
cases.append(('Pluto-count-12', {**base,'body':'Pluto','count':12}))
results=[]
for name,params in cases:
    results.append({'name':name,'params':params,'expected':compute_planet_return(dict(params))})
    print(name, flush=True)
source=original/'astropy/astrostudy/astroextra_parts/cycles.py'
out=repo/'rust/horosa-western/test-data/extrareturns-v313-oracle.json'
with out.open('w', encoding='utf-8', newline='\n') as file:
    file.write(json.dumps({'source':'installed StarQue 3.13 compute_planet_return',
        'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':results},
        ensure_ascii=False,separators=(',',':'))+'\n')
print(f'Wrote {len(results)} cases to {out}')
