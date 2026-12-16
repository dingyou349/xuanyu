"""Shared script-module loader for Python tooling tests."""

from __future__ import annotations

import importlib.util
import os
import sys
from contextlib import nullcontext
from pathlib import Path
from types import ModuleType
from unittest.mock import patch

REPO_ROOT = Path(__file__).resolve().parents[2]


def load_script_module(
    name: str,
    rel_path: str | Path,
    *,
    register: bool = False,
    non_posix_stubs: dict[str, object] | None = None,
) -> ModuleType:
    target = Path(rel_path)
    if not target.is_absolute():
        target = REPO_ROOT / target
    spec = importlib.util.spec_from_file_location(name, target)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load module {name} from {target}")
    module = importlib.util.module_from_spec(spec)
    if register:
        sys.modules[name] = module
    ctx = (
        patch.dict(sys.modules, non_posix_stubs)
        if non_posix_stubs and os.name != "posix"
        else nullcontext()
    )
    with ctx:
        spec.loader.exec_module(module)
    return module
