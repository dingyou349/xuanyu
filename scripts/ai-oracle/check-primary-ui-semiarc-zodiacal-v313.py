#!/usr/bin/env python3
"""Compare real UI requests and native rows with installed 3.13 Python."""
import contextlib
import hashlib
import io
import json
import os
import sys
from collections import defaultdict
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
original = Path(os.environ.get('HOROSA_ORIGINAL_ROOT', Path(os.environ['LOCALAPPDATA']) / 'Programs/Horosa/resources/rt/project'))
sys.path[:0] = [str(original/'astropy'), str(original/'flatlib-ctrad2'), str(original/'vendor')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

captures = []
for projection in ('placidus', 'topocentric', 'placidus_under_pole'):
    for geometry in (('improved',) if projection == 'placidus_under_pole' else ('improved', 'classic')):
        folder = repo / f'.artifacts/direction-zodiacal-{projection}-{geometry}-v313'
        capture = json.loads((folder/'capture.json').read_text(encoding='utf8'))
        if capture.get('failure') or len(capture.get('cases', [])) != 1 or not capture.get('comparedRows'):
            raise RuntimeError(f'Browser calculation capture is incomplete: {folder}')
        case = capture['cases'][0]
        case['name'] = f'{projection}-{geometry}-left-position'
        captures.append((folder, case))

def grouped(rows):
    result = defaultdict(list)
    for arc, prom, sig, category, date in rows:
        result[(prom, sig, category)].append((float(arc), date))
    return {key: sorted(value) for key, value in result.items()}

report = {'source': 'installed StarQue 3.13',
          'sourceSha256': hashlib.sha256((original/'astropy/astrostudy/perpredict.py').read_bytes()).hexdigest(),
          'cases': []}
for folder, case in captures:
    params = case['params']
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            reference = PerChart(dict(params)).getPredict().getPrimaryDirection()
        finally:
            pop_classical_request(token)
    actual = case['rows']
    a, b = grouped(actual), grouped(reference)
    errors = []
    if len(actual) != len(reference): errors.append(f'row count {len(actual)} != {len(reference)}')
    if a.keys() != b.keys(): errors.append(f'event keys missing={list(b.keys()-a.keys())[:5]} extra={list(a.keys()-b.keys())[:5]}')
    for key in a.keys() & b.keys():
        if len(a[key]) != len(b[key]):
            errors.append(f'{key} recurrence count {len(a[key])} != {len(b[key])}')
            continue
        for x, y in zip(a[key], b[key]):
            if abs(x[0]-y[0]) >= 1e-7 or x[1] != y[1]:
                errors.append(f'{key}: {x} != {y}')
                if len(errors) >= 10: break
        if len(errors) >= 10: break
    report['cases'].append({'name':case['name'], 'nativeRows':len(actual), 'referenceRows':len(reference), 'errors':errors})
    print(case['name'], len(actual), len(reference), 'PASS' if not errors else 'FAIL', flush=True)
    for error in errors: print(' ', error, flush=True)
output = repo/'.artifacts/direction-zodiacal-semiarc-v313-comparison.json'
output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
if any(case['errors'] for case in report['cases']): raise SystemExit(1)
