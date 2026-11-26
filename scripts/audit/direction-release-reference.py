"""Run v3.12's release table and metadata on one real natal request."""
import contextlib
import io
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
root = Path(__file__).resolve().parents[2] / '.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'
sys.path[:0] = [str(root / 'astropy'), str(root / 'flatlib-ctrad2')]
with contextlib.redirect_stdout(io.StringIO()):
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

params = json.load(sys.stdin)
with contextlib.redirect_stdout(io.StringIO()):
    tokens = push_classical_request(params)
    try:
        predict = PerChart(params).getPredict()
        result = {'rows': predict.getPrimaryDirection(), 'info': predict.getPdReleaseInfo()}
    finally:
        pop_classical_request(tokens)
print(json.dumps(result, ensure_ascii=True), flush=True)
