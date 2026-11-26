"""Execute the current reference's unchanged timezone helper on finite inputs.

Uses the real AST function definitions from horosa_engine_common.py; only the
four standard-library functions they call are compiled, so no web service,
Rust calculation, or third-party runtime is involved. The five handler
imports and their helper call sites are verified and fingerprinted separately.
"""
from __future__ import annotations

import ast
import hashlib
import json
import os
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(os.environ.get("HOROSA_REFERENCE_ROOT", r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c"))
OUTPUT = ROOT / "rust/horosa-contract/test-data/kinastro-timezone-helper-current-source.json"
HEAD = "1f86099610876ae7a4ba6d8c36840a483d57c916"
KINDS = ("beiji", "fendjing", "nanji", "chunzi", "qizhengkin")
RELATIVE_FILES = ["astropy/websrv/horosa_engine_common.py", "astropy/websrv/kentang/kinastro_common.py",
                  *[f"astropy/websrv/web{kind}srv.py" for kind in KINDS]]
INPUTS = ["+08:00", "+05:30", "-03:30", "-00:00", "+00:53", "+05:45", "+00:00", "-12:00", "+14:00"]


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def git(*args: str) -> str:
    return subprocess.run(["git", "-C", str(REFERENCE), *args], check=True,
                          capture_output=True, text=True, encoding="utf-8").stdout.strip()


def fingerprint() -> dict[str, str]:
    return {relative: sha(REFERENCE / relative) for relative in RELATIVE_FILES}


def assert_import(tree: ast.AST, module: str, name: str) -> None:
    if not any(isinstance(node, ast.ImportFrom) and node.module == module
               and any(item.name == name for item in node.names) for node in ast.walk(tree)):
        raise ValueError(f"missing import {module}.{name}")


def main() -> None:
    if OUTPUT.exists():
        raise SystemExit(f"refusing to overwrite {OUTPUT}")
    head, status, before = git("rev-parse", "HEAD"), git("status", "--porcelain", "--untracked-files=no", "--", "."), fingerprint()
    if head != HEAD or status:
        raise SystemExit("unexpected reference revision or tracked changes")
    helper_path = REFERENCE / RELATIVE_FILES[0]
    helper_tree = ast.parse(helper_path.read_text(encoding="utf-8"), filename=str(helper_path))
    common_path = REFERENCE / RELATIVE_FILES[1]
    common_tree = ast.parse(common_path.read_text(encoding="utf-8"), filename=str(common_path))
    assert_import(common_tree, "websrv.horosa_engine_common", "format_timezone_label")
    handlers = {}
    for kind in KINDS:
        file = REFERENCE / f"astropy/websrv/web{kind}srv.py"
        tree = ast.parse(file.read_text(encoding="utf-8"), filename=str(file))
        assert_import(tree, "websrv.kentang.kinastro_common", "format_timezone_label")
        calls = [node for node in ast.walk(tree) if isinstance(node, ast.Call)
                 and isinstance(node.func, ast.Name) and node.func.id == "format_timezone_label"]
        if len(calls) != 1:
            raise ValueError(f"expected one formatter call in {kind}; got {len(calls)}")
        handlers[kind] = {"file": str(file.relative_to(REFERENCE)).replace("\\", "/"), "callLine": calls[0].lineno}

    required = ("clean_text", "to_float", "timezone_to_float", "format_timezone_label")
    functions = [node for node in helper_tree.body if isinstance(node, ast.FunctionDef) and node.name in required]
    if len(functions) != len(required) or {node.name for node in functions} != set(required):
        raise ValueError("source helper definitions changed")
    # Execute the reference AST nodes themselves with ordinary Python builtins.
    namespace: dict[str, object] = {}
    exec(compile(ast.Module(body=functions, type_ignores=[]), str(helper_path), "exec"), namespace)
    parse = namespace["timezone_to_float"]
    format_label = namespace["format_timezone_label"]
    cases = [{"input": value, "numericHours": parse(value), "label": format_label(value)} for value in INPUTS]
    recorder_sha = sha(Path(__file__))
    if git("rev-parse", "HEAD") != head or git("status", "--porcelain", "--untracked-files=no", "--", ".") != status or fingerprint() != before:
        raise SystemExit("reference changed during probe")
    result = {"schemaVersion": 1, "source": "Reference Python source function definitions executed directly via AST",
              "serviceBuildVerified": False, "git": {"head": head, "trackedChangesUnderReference": status},
              "sourceHashes": before, "recorderSha256": recorder_sha, "handlers": handlers, "cases": cases}
    with OUTPUT.open("x", encoding="utf-8", newline="\n") as target:
        json.dump(result, target, ensure_ascii=False, indent=2, allow_nan=False)
        target.write("\n")
    print(f"Recorded {len(cases)} direct source-helper inputs and {len(handlers)} handler call sites to {OUTPUT}")


if __name__ == "__main__":
    main()
