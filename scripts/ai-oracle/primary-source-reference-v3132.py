"""Run the reference workspace's primary calculation without starting a server."""
import contextlib
import io
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
workspace = Path(__file__).resolve().parents[3] / 'Horosa-Web-App-comprehensively-improved-Windows'
root = workspace / 'local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'
sys.path[:0] = [str(root / 'astropy'), str(root / 'flatlib-ctrad2'), str(root / 'vendor')]
request = json.load(sys.stdin)
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request
    params = request['params']
    tokens = push_classical_request(params)
    try:
        chart = PerChart(params)
        predict = chart.getPredict()
        if request['method'] == 'primary_direction':
            result = {'pd': predict.getPrimaryDirection()}
        elif request['method'] == 'primary_directed_chart':
            zone = params.get('dirZone') or chart.zone
            converse = str(params.get('direction', '')).lower() == 'converse'
            result = predict.getPrimaryDirectionChartByDate(params['datetime'], zone, converse)
        else:
            raise ValueError('Unsupported primary method')
    finally:
        pop_classical_request(tokens)
print(json.dumps(result, ensure_ascii=True, allow_nan=False))
