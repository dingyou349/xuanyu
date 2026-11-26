#!/usr/bin/env python3
"""Recapture the 3.12 implicit Morinus test input from installed StarQue 3.13."""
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

prior = json.loads((repo/'rust/horosa-western/test-data/mundane-implicit-legacy-v312.json').read_text(encoding='utf8'))
params = next(case['params'] for case in prior if case['name'] == 'morinus')
with contextlib.redirect_stdout(io.StringIO()):
    token = push_classical_request(params)
    try:
        predict = PerChart(dict(params)).getPredict()
        rows = predict.getPrimaryDirection()
        sky = predict.getPrimaryDirection3D()
    finally:
        pop_classical_request(token)
case = {'name':'legacy-morinus-prior','params':params,'rows':rows}
case.update({key:sky[key] for key in ('points','circles','frame')})
source = original/'astropy/astrostudy/perpredict.py'
out = repo/'rust/horosa-western/test-data/primary-new-circles-mundane-prior-v313.json'
out.write_text(json.dumps({'source':'installed StarQue 3.13 PerPredict',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':[case]},
    ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8',newline='\n')
print(case['name'],len(rows),len(case['points']),len(case['circles']))
