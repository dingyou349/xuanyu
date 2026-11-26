#!/usr/bin/env python3
"""Capture explicit world projection with the legacy method saved in a chart."""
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

base_path = repo/'rust/horosa-western/test-data/primary-mundane-baseline-v313.json'
base = json.loads(base_path.read_text(encoding='utf8'))['cases']
out = []
for variant in ('default', 'neo-left-direct', 'point-options', 'extras', 'seconds-coordinates'):
    item = next(c for c in base if c['name'] == 'horosa_legacy-'+variant)
    params = {**item['params'], 'pdMethod':'horosa_legacy'}
    with contextlib.redirect_stdout(io.StringIO()):
        token = push_classical_request(params)
        try:
            predict = PerChart(dict(params)).getPredict()
            rows, sky = predict.getPrimaryDirection(), predict.getPrimaryDirection3D()
        finally:
            pop_classical_request(token)
    out.append({'name':variant,'params':params,'rows':rows,**{k:sky[k] for k in ('points','circles','frame')}})
    print(variant,len(rows),flush=True)
source = original/'astropy/astrostudy/perpredict.py'
path = repo/'rust/horosa-western/test-data/primary-mundane-baseline-legacy-method-v313.json'
path.write_bytes((json.dumps({'source':'installed StarQue 3.13 PerPredict',
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'cases':out},
    ensure_ascii=False,separators=(',',':'))+'\n').encode('utf8'))
