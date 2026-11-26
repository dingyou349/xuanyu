#!/usr/bin/env python3
"""Re-capture affected 3.12 regression inputs against the installed 3.13 app.

Only the new Ptolemy/Alcabitius In Mundo route is captured here.  Unaffected
3.12 cases stay in their original fixtures so they remain independently tested.
"""
import contextlib
import hashlib
import io
import json
import os
import sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
data = repo / 'rust/horosa-western/test-data'
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT', Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/Horosa/resources/rt/project'))
sys.path[:0] = [str(original / 'astropy'), str(original / 'flatlib-ctrad2'), str(original / 'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

sources = [
    ('core', 'mundane-core-v312-1990.json'),
    ('aspects', 'mundane-aspect-selection-v312.json'),
    ('terms', 'mundane-term-options-v312.json'),
    ('sidereal', 'mundane-sidereal-v312.json'),
    ('dates', 'primary-timekeys-sky-dates-v313.json'),
    ('options', 'primary-mundane-alcabitius-v313.json'),
]
cases = []
for group, filename in sources:
    source = json.loads((data / filename).read_text(encoding='utf8'))
    if isinstance(source, dict):
        source = source['cases']
    for case in source:
        if group == 'options' and case['name'] not in (
            'ignored-significator-latitude', 'ignored-promissor-latitude', 'ignored-both-latitudes',
            'true-position', 'lunar-parallax', 'true-and-parallax', 'extras', 'stars', 'lots-and-syzygy',
            'seconds-coordinates', 'polar-north', 'polar-south', 'dawn-ptolemy5-true-position',
            'dawn-apparent-true-position',
        ):
            continue
        params = case['params']
        if not (params.get('pdtype') == 1 and params.get('pdProjection') == 'ptolemy'
                and params.get('pdFrame') == 'alcabitius'):
            continue
        with contextlib.redirect_stdout(io.StringIO()):
            token = push_classical_request(params)
            try:
                sky = PerChart(dict(params)).getPredict().getPrimaryDirection3D()
            finally:
                pop_classical_request(token)
        captured = {'group': group, 'name': case['name'], 'params': params, 'rows': sky['rows']}
        if group in ('aspects', 'sidereal', 'options'):
            captured['points'] = sky['points']
        if group == 'terms':
            captured['termPoints'] = {k: v for k, v in sky['points'].items() if k.startswith('T_')}
        if group in ('sidereal', 'options'):
            captured['circles'] = sky['circles']
        cases.append(captured)
        print(group, case['name'], len(sky['rows']), flush=True)

source_names = ('perpredict.py', 'pd_mundane.py', 'pd_classic.py')
result = {'source': 'installed StarQue 3.13 PerPredict.getPrimaryDirection3D',
          'sourceSha256': {name: hashlib.sha256((original / 'astropy/astrostudy' / name).read_bytes()).hexdigest()
                           for name in source_names},
          'cases': cases}
out = data / 'primary-mundane-alcabitius-regression-v313.json'
out.write_bytes((json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf8'))
print(f'Wrote {len(cases)} cases to {out}', flush=True)
