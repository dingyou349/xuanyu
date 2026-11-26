#!/usr/bin/env python3
"""Apply the installed 3.13 date converter to independently captured 3.12 sky arcs.

The 3.13 mundane geometry uses a different event roster. These fixtures
isolate the date conversion: they do not assert that the old roster is current.
"""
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

cases = json.loads((repo/'rust/horosa-western/test-data/mundane-sidereal-v312.json').read_text(encoding='utf-8'))
out_cases = []
for case in cases:
    key = case['params'].get('pdTimeKey')
    if key not in ('Brahe', 'Simmonite', 'Kepler', 'TrueSolarArc', 'VanDam', 'SymbolicSolarArc'):
        continue
    for regressive in ((0, 1) if key in ('TrueSolarArc', 'VanDam') else (0,)):
        params = {**case['params'], 'pdSolarArcRegressive': regressive}
        rows = []
        for sign in (1, -1):
            selected = [r for r in case['rows'] if r['arc'] * sign > 0][:25]
            assert len(selected) == 25, case['name']
            rows.extend([[r['arc'], r['prom'], r['sig'], r['cat']] for r in selected])
        with contextlib.redirect_stdout(io.StringIO()):
            token = push_classical_request(params)
            try:
                PerChart(dict(params)).getPredict().appendDateStr(rows)
            finally:
                pop_classical_request(token)
        out_cases.append({'name': f'{case["name"]}-{regressive}', 'params': params, 'rows': rows})
source = original/'astropy/astrostudy/perpredict.py'
fixture = {'source': 'installed StarQue 3.13 appendDateStr on 3.12 sky arcs',
           'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'cases': out_cases}
out = repo/'rust/horosa-western/test-data/primary-timekeys-sky-dates-v313.json'
out.write_bytes((json.dumps(fixture, ensure_ascii=False, separators=(',', ':'))+'\n').encode('utf-8'))
print(f'Wrote {len(out_cases)} cases to {out}', flush=True)
