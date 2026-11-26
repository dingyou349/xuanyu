"""Record official v3.12 getMiddleDate results; run with a pyswisseph Python runtime."""
import argparse
import ast
import hashlib
import json
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("--source", type=Path, default=root / ".data/upstream-v3.12.0")
args = parser.parse_args()
sys.dont_write_bytecode = True
sys.path[:0] = [str(args.source / "astropy"), str(args.source / "flatlib-ctrad2")]
source = args.source / "astropy/astrostudy/helper.py"
body = source.read_text(encoding="utf-8")
function = next(n for n in ast.parse(body).body if isinstance(n, ast.FunctionDef) and n.name == "getMiddleDate")
namespace = {}
exec(compile(ast.Module(body=[function], type_ignores=[]), str(source), "exec"), namespace)
legacy = json.loads((root / "web/tests/fixtures/relative-extra-original-source-oracle.json").read_text(encoding="utf-8"))
inputs = [case["args"] for case in legacy["cases"]["middle"]]
inputs += [
    ["1582/10/04", "23:00:00", "1582/10/15", "01:00:00", "+00:00", "+00:00"],
    ["-0001/12/31", "23:30:00", "0001/01/01", "00:30:00", "+00:00", "+00:00"],
    ["-0044/03/15", "12:00:00", "0001/03/15", "12:00:00", "+01:00", "-07:00"],
]
output = {
    "source": "official v3.12.0 e31e684315804409818fcc9a89f7e7d714b03b19 astrostudy/helper.py getMiddleDate",
    "sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
    "cases": [{"args": values, "expected": namespace["getMiddleDate"](*values)} for values in inputs],
}
target = root / "web/tests/fixtures/relative-middle-v312.json"
target.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Recorded {len(inputs)} official getMiddleDate cases")
