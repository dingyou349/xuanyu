#!/usr/bin/env python3
"""Capture installed 3.13 primary tables and date-chart outputs for year length."""
import contextlib
import hashlib
import io
import json
import os
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
default = Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/Horosa/resources/rt/project'
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT', default))
sys.path[:0] = [str(original/'astropy'), str(original/'flatlib-ctrad2'), str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

births = [
    ('hangzhou', {'date':'1990/01/01','time':'02:15:00','zone':'+08:00','lat':'30n00','lon':'120e00','hsys':0}),
    ('leap', {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','hsys':0}),
]
tables, charts = [], []
for name, birth in births:
    for mode in (0, 1):
        for framework, projection in [('aspect','ptolemy'),('bounds','ptolemy'),('release','ptolemy'),('aspect','horosa_legacy')]:
            params = {**birth, 'pdFramework':framework,'pdProjection':projection,
                      'pdTimeKey':'Ptolemy','pdYears':100,'pdYearDays':mode}
            with contextlib.redirect_stdout(io.StringIO()):
                token = push_classical_request(params)
                try:
                    rows = PerChart(dict(params)).getPredict().getPrimaryDirection()
                finally:
                    pop_classical_request(token)
            tables.append({'name':f'{name}-{framework}-{projection}-{mode}', 'params':params,'rows':rows})
            print(tables[-1]['name'], len(rows), flush=True)
        for direction in ('direct','converse'):
            for target in ('2026-10-29 12:00:00', '2027-01-01 12:00:00'):
                params = {**birth,'pdMethod':'core_alchabitius','pdTimeKey':'Ptolemy',
                          'pdYearDays':mode,'datetime':target,'dirZone':birth['zone'],'direction':direction}
                with contextlib.redirect_stdout(io.StringIO()):
                    token = push_classical_request(params)
                    try:
                        result = PerChart(dict(params)).getPredict().getPrimaryDirectionChartByDate(
                            target, zone=birth['zone'], converse=direction=='converse')
                    finally:
                        pop_classical_request(token)
                charts.append({'name':f'{name}-{mode}-{direction}-{target}', 'params':params,
                               'arc':result['arc'], 'date':result['date']})
source = original/'astropy/astrostudy/perpredict.py'
meta = {'source':'installed StarQue 3.13 PerPredict', 'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest()}
for out, cases in [(repo/'rust/horosa-western/test-data/primary-year-days-table-v313.json',tables),
                   (repo/'rust/horosa-contract/test-data/primary-year-days-chart-v313.json',charts)]:
    out.write_bytes((json.dumps({**meta,'cases':cases},ensure_ascii=False,separators=(',',':'))+'\n').encode('utf-8'))
    print(f'Wrote {len(cases)} cases to {out}', flush=True)
