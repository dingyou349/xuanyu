#!/usr/bin/env python3
"""Run the installed 3.13 agepoint engine to freeze option-combination oracles.

Run with the reference application's Python (pyswisseph required). Set
HOROSA_ORIGINAL_ROOT when the reference source lives outside the sibling tree.
"""
import hashlib
import itertools
import json
import os
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT', repo.parent /
    'Horosa-Web-App-comprehensively-improved-Windows/local/workspace/'
    'Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'))
sys.path[:0] = [str(original/'astropy'), str(original/'flatlib-ctrad2'), str(original/'vendor')]
from astrostudy import agepoint
from astrostudy.perchart import PerChart

samples = [
    ('hangzhou', {'date':'1990/05/18','time':'10:00:00','zone':'+08:00','lat':'30n15','lon':'120e10','hsys':1}),
    ('sydney-sidereal', {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','hsys':1,'zodiacal':1,'siderealAyanamsa':'lahiri'}),
    ('historical', {'date':'1500/03/01','time':'05:20:00','zone':'-04:30','lat':'19n04','lon':'72w53','hsys':1}),
    ('polar-fallback', {'date':'1990/05/18','time':'10:00:00','zone':'+01:00','lat':'69n40','lon':'18e55','hsys':0}),
]
profiles=[]
cases=[]
for name, raw in samples:
    pc=PerChart(dict(raw))
    chart=pc.getChart()
    objects=[{'id':point,'lon':float(chart.get(point).lon)} for point in agepoint.FULL_POINTS]
    params={**raw, 'natalAsc':float(chart.getAngle('Asc').lon), 'natalObjects':objects}
    profiles.append({'name':name,'params':params})
    for method,events,year,span in itertools.product(agepoint.METHODS,agepoint.EVENTS,agepoint.YEAR_DAYS,agepoint.SPANS):
        settings={'apMethod':method,'apEvents':events,'apYear':year,'apMaxAge':span}
        cases.append({'profile':name,'settings':settings,'expected':agepoint.compute(pc,settings)})

fixture={'source':'StarQue 3.13 astrostudy.agepoint.compute with original PerChart',
    'sourceSha256':hashlib.sha256((original/'astropy/astrostudy/agepoint.py').read_bytes()).hexdigest(),
    'profiles':profiles,'cases':cases}
dest=repo/'rust/horosa-western/test-data/agepoint-v313-oracle.json'
dest.write_text(json.dumps(fixture,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
print(f'Wrote {len(cases)} original-source cases across {len(profiles)} charts: {dest}')
