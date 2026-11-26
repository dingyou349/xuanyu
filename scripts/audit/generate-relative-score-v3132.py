"""Freeze the v3.13.2 upstream pure scoring function on existing and synthetic cases.

Run with Python 3 from the repository root; HOROSA_REFERENCE_REPO can override
the upstream Git repository. The function and constants are read from the fixed
release commit, without importing the unrelated Swiss dependencies.
"""
import ast
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import types

repo = Path(__file__).resolve().parents[2]
reference = Path(os.environ.get("HOROSA_REFERENCE_REPO",
    str(Path.home() / "Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows")))
revision = "af88b0de95796e3b3024ca9f7709bd5312a96f7e"
prefix = "local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astropy/astrostudy/"
relative_path = "astroextra_parts/relative.py"
common_path = "astroextra_parts/common.py"
chartcomp_path = "modern/chartcomp.py"

def source(path, expected_sha256):
    data = subprocess.check_output(["git", "show", f"{revision}:{prefix}{path}"], cwd=reference)
    actual = hashlib.sha256(data).hexdigest()
    if actual != expected_sha256:
        raise ValueError(f"Unexpected upstream {path} SHA-256: {actual}")
    return data

relative_bytes = source(relative_path, "89cbec12ba5d71eb756b5f6f5365e4328e25db61b794af5ad2dee8187ae99d43")
common_bytes = source(common_path, "bd91d5a2880337518714efe47d3b8e4ec8307efd804a8caa768025a0222ffcdf")
chartcomp_bytes = source(chartcomp_path, "efaf167e2897f0a46169ccb24e728fa6a49e1da28e72c67e8a5e7d37002c8b30")


def select(source, predicate, filename):
    tree = ast.parse(source, filename=filename)
    selected = [node for node in tree.body if predicate(node)]
    return compile(ast.fix_missing_locations(ast.Module(body=selected, type_ignores=[])), filename, "exec")


common = types.ModuleType("astrostudy.astroextra_parts.common")
exec(select(common_bytes, lambda n: isinstance(n, ast.FunctionDef) and n.name == "safe_float", str(common_path)), common.__dict__)
chartcomp = types.ModuleType("astrostudy.modern.chartcomp")
exec(select(chartcomp_bytes, lambda n: isinstance(n, ast.Assign) and any(
    isinstance(t, ast.Name) and t.id == "CROSS_ASPECT_ORB" for t in n.targets), str(chartcomp_path)), chartcomp.__dict__)
assert chartcomp.CROSS_ASPECT_ORB == 1.0
sys.modules[common.__name__] = common
sys.modules[chartcomp.__name__] = chartcomp
relative = types.ModuleType("relative_v3132")
exec(compile(relative_bytes, str(relative_path), "exec"), relative.__dict__)

old_bytes = (repo / "web/tests/fixtures/relative-extra-original-source-oracle.json").read_bytes()
old = json.loads(old_bytes)
cases = [{"id": f"old-score-{i}", "source": {"group": "score", "index": i}, "comp": c["comp"]}
         for i, c in enumerate(old["cases"]["score"])]
cases += [{"id": f"old-pair-{i}", "source": {"group": "pairs", "index": i}, "comp": c["expected"]["comp"]}
          for i, c in enumerate(old["cases"]["pairs"])]
cases += [
    {"id": "mirror-and-reversed-people", "comp": {
        "outToInAsp": [{"id": "Sun", "objects": [
            {"id": "Moon", "aspect": 0, "orb": 0.5},
            {"id": "Moon", "aspect": 0, "orb": 0.1},
            {"id": "Moon", "aspect": 90, "delta": 0.9}]},
            {"id": "Moon", "objects": [{"id": "Sun", "aspect": 0, "orb": 0.25}]}],
        "inToOutAsp": [{"id": "Moon", "objects": [{"id": "Sun", "aspect": 0, "orb": 0.5},
            {"id": "Sun", "aspect": 90, "delta": 0.9}]},
            {"id": "Sun", "objects": [{"id": "Moon", "aspect": 0, "orb": 0.25}]},
            {"id": "Venus", "objects": [{"id": "Mars", "aspect": 120, "orb": 0}]}]}},
    {"id": "one-sided-and-weight-floor", "bodyWeight": {"Sun": 0.5}, "comp": {
        "outToInAsp": [], "inToOutAsp": [{"id": "Sun", "objects": [
            {"idB": "Moon", "aspect": 0, "orb": 0},
            {"obj": "Venus", "aspect": 90, "orb": 0.8},
            {"id": "Mars", "aspect": 180, "delta": 1.2}]}]}},
]
for case in cases:
    case["expected"] = relative.score_relative_comp(case["comp"], case.get("bodyWeight"))
    if "source" in case:
        del case["comp"]
payload = {"reference": "v3.13.2 af88b0de95796e3b3024ca9f7709bd5312a96f7e",
           "sha256": {"relative.py": hashlib.sha256(relative_bytes).hexdigest(),
                      "common.py": hashlib.sha256(common_bytes).hexdigest(),
                      "chartcomp.py": hashlib.sha256(chartcomp_bytes).hexdigest(),
                      "historical-input": hashlib.sha256(old_bytes).hexdigest()},
           "cases": cases}
output = repo / "web/tests/fixtures/relative-score-v3132.json"
output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {len(cases)} upstream cases to {output}")
