#!/usr/bin/env python3
"""Capture genuine 3.13 table and date-chart integration cases for time keys."""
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

births = [
    ('hangzhou', {'date':'1990/01/01','time':'02:15:00','zone':'+08:00','lat':'30n00','lon':'120e00','hsys':0}),
    ('leap', {'date':'2000/02/29','time':'23:45:30','zone':'+10:00','lat':'33s52','lon':'151e12','hsys':0}),
]
all_keys = ['Ptolemy','Naibod','NaibodRA','TrueSolarArc','TrueSolarArcMean','VanDam','SymbolicSolarArc',
    'Simmonite','BirthdaySunLon','Kepler','KeplerClassic','Brahe','BraheClassic','AscendantArc','VerticalArc',
    'Cardano','Umar','Wollner','WollnerClassic','Plantiko','SynodicYear','SynodicYearClassic','Kundig',
    'SymbolicDegree','SymbolicYear','SymbolicMoon','SymbolicMoonClassic','SymbolicMonth','SymbolicWeek',
    'Quarterly','Quinary','Septenary','Novenary','NovenaryClassic','Duodenary','SubDuodenary','SelfMeasure','User','Placidus_Key']
table_keys = [('TrueSolarArc',0),('TrueSolarArc',1),('TrueSolarArcMean',1),('VanDam',1),('SymbolicSolarArc',0),
              ('Kepler',0),('Simmonite',0),('AscendantArc',0),('VerticalArc',0)]
tables, charts = [], []
for birth_name, birth in births:
    for framework, projection in [('aspect','ptolemy'),('bounds','ptolemy'),('release','ptolemy'),('aspect','horosa_legacy')]:
        for key, regressive in table_keys:
            params = {**birth, 'pdFramework':framework,'pdProjection':projection, 'pdYears':100,
                      'pdTimeKey':key,'pdSolarArcRegressive':regressive,'pdTimeKeyCustom':1.2345}
            with contextlib.redirect_stdout(io.StringIO()):
                token = push_classical_request(params)
                try:
                    rows = PerChart(dict(params)).getPredict().getPrimaryDirection()
                finally:
                    pop_classical_request(token)
            tables.append({'name':f'{birth_name}-{framework}-{projection}-{key}-{regressive}', 'params':params,'rows':rows})
            print(tables[-1]['name'],len(rows),flush=True)
    for key in all_keys:
        for regressive in ((0,1) if key in ('TrueSolarArc','TrueSolarArcMean','VanDam','Placidus_Key') else (0,)):
            for direction in ('direct','converse'):
                target = '2026-10-29 12:00:00'
                params = {**birth,'pdMethod':'core_alchabitius','pdTimeKey':key,'pdTimeKeyCustom':1.2345,
                          'pdSolarArcRegressive':regressive,'datetime':target,'dirZone':birth['zone'],'direction':direction}
                with contextlib.redirect_stdout(io.StringIO()):
                    token = push_classical_request(params)
                    try:
                        result = PerChart(dict(params)).getPredict().getPrimaryDirectionChartByDate(
                            target, zone=birth['zone'], converse=direction=='converse')
                    finally:
                        pop_classical_request(token)
                charts.append({'name':f'{birth_name}-{key}-{regressive}-{direction}', 'params':params,
                               'arc':result['arc'],'date':result['date']})
    print(birth_name,'charts',len(charts),flush=True)
# Preserve broad 3.12 sidereal birth/framework coverage while capturing the
# changed 3.13 dates from the installed engine rather than updating by hand.
for filename in ('framework-sidereal-timekeys-v312.json','legacy-timekeys-v312.json','mundane-sidereal-v312.json'):
    cases = json.loads((repo/'rust/horosa-western/test-data'/filename).read_text(encoding='utf-8'))
    for old in cases:
        key = old['params'].get('pdTimeKey')
        if key not in ('Brahe','Simmonite','Kepler','TrueSolarArc','VanDam'):
            continue
        if filename.startswith('legacy') and not old['name'].startswith('sidereal-'):
            continue
        for regressive in ((0,1) if key in ('TrueSolarArc','VanDam') else (0,)):
            params = {**old['params'], 'pdSolarArcRegressive':regressive}
            with contextlib.redirect_stdout(io.StringIO()):
                token = push_classical_request(params)
                try:
                    rows = PerChart(dict(params)).getPredict().getPrimaryDirection()
                finally:
                    pop_classical_request(token)
            tag = 'sky' if filename.startswith('mundane') else 'sidereal'
            tables.append({'name':f'{tag}-{old["name"]}-{regressive}', 'params':params,'rows':rows})
    print(filename,'total tables',len(tables),flush=True)
source = original/'astropy/astrostudy/perpredict.py'
meta = {'source':'installed StarQue 3.13 PerPredict', 'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest()}
for out, cases in [(repo/'rust/horosa-western/test-data/primary-timekeys-table-v313.json',tables),
                   (repo/'rust/horosa-contract/test-data/primary-timekeys-chart-v313.json',charts)]:
    out.write_bytes((json.dumps({**meta,'cases':cases},ensure_ascii=False,separators=(',',':'))+'\n').encode('utf-8'))
    print('Wrote',len(cases),'cases to',out,flush=True)
