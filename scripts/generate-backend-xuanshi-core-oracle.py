"""Record full summary/search/daily responses from the original Python service.

Run with a Python environment containing opencc-python-reimplemented 0.1.7:
    python scripts/generate-backend-xuanshi-core-oracle.py --reference-root PATH

The endpoint methods and parameter parsing are the reference implementation;
only the CherryPy transport and SQLite connection creation are replaced. The
connection uses the same read-only immutable mode plus in-memory temporary
storage, so no reference database or sidecar is modified.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.metadata
import importlib.util
import json
import sqlite3
import sys
import types
from pathlib import Path

sys.dont_write_bytecode = True

REPO = Path(__file__).resolve().parents[1]
DEFAULT_REFERENCE = Path(
    r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows"
    r"\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c"
)
OUTPUT = REPO / "rust/horosa-core/tests/data/xuanshi-core-oracle.json"


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def service_from(reference: Path):
    cp = types.ModuleType("cherrypy")
    cp.expose = lambda fn: fn
    cp.tools = types.SimpleNamespace(json_in=lambda: (lambda fn: fn))
    cp.request = types.SimpleNamespace(params={}, json={})
    jp = types.ModuleType("jsonpickle")
    jp.encode = lambda obj, **_: json.dumps(obj, ensure_ascii=False)
    helper = types.ModuleType("websrv.helper")
    helper.enable_crossdomain = lambda: False
    sys.modules.update(cherrypy=cp, jsonpickle=jp, **{"websrv.helper": helper})
    sys.path.insert(0, str(reference / "astropy"))
    source = reference / "astropy/websrv/webxuanshisrv.py"
    spec = importlib.util.spec_from_file_location("reference_xuanshi_core_service", source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    # Original connections use exactly the same mode. The explicit URI also
    # handles installation paths containing # or %, and temp_store avoids
    # platform-specific SQLite temporary-file failures during ORDER BY.
    from astrostudy.xuanshi import db

    def open_readonly(path):
        path = Path(path).resolve()
        if not path.is_file():
            raise FileNotFoundError(f"xuanshi data not found: {path}")
        conn = sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA temp_store=MEMORY")
        return conn

    db._open_readonly = open_readonly
    return module, cp


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, default=DEFAULT_REFERENCE)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    version = importlib.metadata.version("opencc-python-reimplemented")
    if version != "0.1.7":
        raise RuntimeError(f"Expected opencc-python-reimplemented 0.1.7; found {version}")
    service, cp = service_from(reference)
    if not all(service.xs_textquery._converters()):
        raise RuntimeError("Reference OpenCC converters are unavailable")
    server = service.XuanShiSrv()
    cases = []

    def add(name: str, action: str, request: dict) -> None:
        cp.request.params = {}
        cp.request.json = request
        expected = json.loads(getattr(server, action)())
        if isinstance(expected, dict) and "err" in expected:
            raise RuntimeError(f"reference {name}: {expected['err']}")
        cases.append({"name": name, "action": action, "request": request, "expected": expected})

    add("complete overview", "summary", {})
    add("search simplified and automatic traditional", "search", {"q": "诸葛亮", "limit": 2})
    add("search query alias and traditional filter", "search", {"query": "易", "tradition": "野载", "limit": 2})
    add("search explicit alternative", "search", {"q": "孔子", "q_any": ["孟子", "孔子"], "limit": 3})
    add("search alternatives without base", "search", {"q_any": ["史記", "史记"], "limit": 2})
    add("search zero limit clamps to one", "search", {"q": "孔子", "limit": 0})
    add("search negative limit clamps to one", "search", {"q": "孔子", "limit": -3})
    add("search string limit and ignored event filters", "search", {"q": "孔子", "limit": "2", "dynasty": "不存在"})
    add("search malformed limit uses default", "search", {"q": "0xNO_MATCH", "limit": "abc"})
    add("search empty input", "search", {"q": "   "})
    add("search SQL metacharacters remain literal", "search", {"q": "' OR 1=1 --"})
    add("daily missing date falls back", "daily", {"date_key": "2000-01-01"})
    add("daily camel-case date alias", "daily", {"dateKey": "2026-06-01"})

    base = reference / "astropy"
    sources = [
        "websrv/webxuanshisrv.py", "astrostudy/xuanshi/__init__.py",
        "astrostudy/xuanshi/db.py", "astrostudy/xuanshi/queries.py",
        "astrostudy/xuanshi/celestial.py", "astrostudy/xuanshi/editorial.py",
        "astrostudy/xuanshi/period.py", "astrostudy/xuanshi/omen.py",
        "astrostudy/xuanshi/textquery.py", "astrostudy/xuanshi/data/public_data.sqlite",
        "astrostudy/xuanshi/data/editorial.sqlite",
    ]
    result = {
        "meta": {"reference": reference.name, "opencc_version": version,
                 "sha256": {name: digest(base / name) for name in sources}, "case_count": len(cases)},
        "cases": cases,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Recorded {len(cases)} full reference results: {args.output}")


if __name__ == "__main__":
    main()
