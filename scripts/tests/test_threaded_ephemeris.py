"""Optional real-runtime regression for worker-thread ephemeris loading."""

import json
import os
import subprocess
import unittest
from pathlib import Path


WORKSPACE = Path(__file__).resolve().parents[2]


class ThreadedEphemerisTests(unittest.TestCase):
    def test_runner_can_calculate_chiron_in_http_worker_thread(self):
        active = WORKSPACE / ".runtime/active-core.json"
        if not active.exists():
            self.skipTest("Import the pinned runtime to run this integration regression")
        snapshot = WORKSPACE / ".runtime/core" / json.loads(active.read_text())["fingerprint"]
        code = r'''
import concurrent.futures, importlib.util, json, os, pathlib, sys
workspace = pathlib.Path(os.environ['HOROSA_TEST_WORKSPACE'])
active = json.loads((workspace / '.runtime/active-core.json').read_text())
snapshot = workspace / '.runtime/core' / active['fingerprint']
spec = importlib.util.spec_from_file_location('runner', workspace / 'scripts/core-runner.py')
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)
def threaded_entrypoint(*args, **kwargs):
    from astrostudy.perchart import PerChart
    params = {'date':'1990-01-01','time':'12:00:00','zone':'+08:00',
              'lat':'39n54','lon':'116e24','gender':True,'hsys':0,'zodiacal':0,'ad':1}
    main = PerChart(params).chart.get('Chiron').lon
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        worker = pool.submit(lambda: PerChart(params).chart.get('Chiron').lon).result()
    assert abs(worker - main) < 1e-9, (main, worker)
runner.run_guarded_entrypoint = threaded_entrypoint
sys.argv = ['core-runner.py', '--snapshot', str(snapshot), '--workspace', str(workspace)]
runner.main()
'''
        env = {**os.environ, "HOROSA_TEST_WORKSPACE": str(WORKSPACE), "PYTHONDONTWRITEBYTECODE": "1"}
        env.pop("HOROSA_EPHE_PATH_FASTPATH", None)
        result = subprocess.run([str(snapshot / "python/python.exe"), "-X", "utf8", "-c", code],
                                env=env, capture_output=True, text=True, encoding="utf-8", timeout=30)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
