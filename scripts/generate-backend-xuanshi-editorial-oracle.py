"""Record editorial endpoint results from the unmodified reference service.

The reference's Python query modules read the original immutable SQLite files.
CherryPy transport, jsonpickle serialization, and the Windows SQLite URI opener
are shimmed; no Rust or browser fallback data participate. Run with the reference
runtime's Python (opencc-python-reimplemented 0.1.7 required), and use
--reference-root to select another reference checkout.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import importlib.metadata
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
OUTPUT = REPO / "rust/horosa-core/tests/data/xuanshi-editorial-oracle.json"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_service(reference: Path):
    # Preserve the endpoint bodies and their parameter parsing. This transport
    # shim makes their output ordinary JSON without starting a network service.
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
    path = reference / "astropy/websrv/webxuanshisrv.py"
    spec = importlib.util.spec_from_file_location("reference_xuanshi_service", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    # The packaged Windows Python expects an RFC-compliant SQLite file URI.
    # Keep the source's read-only/immutable semantics and prevent temp files.
    def open_readonly(path):
        path = Path(path).resolve()
        if not path.exists():
            raise FileNotFoundError(f"xuanshi data not found: {path}")
        conn = sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA temp_store=MEMORY")
        return conn
    module.xs_editorial.db._open_readonly = open_readonly
    module.xs_textquery._CONVERTERS = None
    return module, cp


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, default=DEFAULT_REFERENCE)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    try:
        converter_version = importlib.metadata.version("opencc-python-reimplemented")
    except importlib.metadata.PackageNotFoundError as exc:
        raise SystemExit("Use reference Python with opencc-python-reimplemented 0.1.7 installed") from exc
    if converter_version != "0.1.7":
        raise SystemExit(f"Expected reference OpenCC 0.1.7, found {converter_version}")
    reference = args.reference_root.resolve()
    service, cp = load_service(reference)
    server = service.XuanShiSrv()
    cases = []

    def add(name: str, action: str, request: dict) -> None:
        cp.request.params = {}
        cp.request.json = request
        expected = json.loads(getattr(server, action)())
        if isinstance(expected, dict) and "err" in expected:
            raise RuntimeError(f"reference {name}: {expected['err']}")
        cases.append({"name": name, "action": action, "request": request, "expected": expected})

    add("figure default page", "figures", {"limit": 2})
    add("all figures page", "figures", {"status": "all", "limit": 3, "offset": 150})
    add("figure dynasty and offset", "figures", {"dynasty": "唐", "limit": 3, "offset": 1})
    add("figure draft status", "figures", {"status": "draft", "limit": 2})
    add("figure pinyin", "figures", {"q": "guan", "status": "all", "limit": 3})
    add("figure multi spelling", "figures", {"q": "郭璞", "q_any": ["管辂", "郭璞"], "limit": 5})
    add("figure alternatives without base", "figures", {"q_any": ["郭璞", "管辂"], "limit": 2})
    add("figure automatic traditional variant", "figures", {"q": "張", "status": "all", "limit": 3})
    add("figure automatic simplified variant", "figures", {"q": "张", "status": "all", "limit": 3})
    add("figure automatic phrase conversion", "figures", {"q": "歷法", "status": "all", "limit": 3})
    add("figure automatic and explicit alternatives", "figures", {"q": "張", "q_any": ["郭璞"], "status": "all", "limit": 3})
    add("figure SQL wildcard", "figures", {"q": "%", "status": "draft", "limit": 2})
    add("figure zero page retains count", "figures", {"limit": 0, "offset": -2})
    add("figure missing", "figure", {"slug": "not-a-figure"})
    add("figure draft detail", "figure", {"slug": "fig-liushao"})
    add("figure linked translations and events", "figure", {"slug": "fig-guopu"})
    add("figure missing metadata and translation fallback", "figure", {"slug": "fig-光武帝"})
    add("figure with no links", "figure", {"slug": "fig-yixing"})
    add("techniques full list", "techniques", {})
    add("techniques category", "techniques", {"category": "六大术"})
    add("techniques absent status", "techniques", {"status": "draft"})
    add("technique detail", "technique", {"slug": "liu-ren"})
    add("technique missing", "technique", {"slug": "missing"})
    add("celestial terms full list", "celestial_terms", {})
    add("celestial terms missing status", "celestial_terms", {"status": "draft"})
    add("celestial term detail", "celestial_term", {"slug": "ri-shi"})
    add("celestial term missing", "celestial_term", {})
    add("dynasties full ordered list", "dynasties", {})
    add("dynasties status filter", "dynasties", {"status": "draft"})
    add("dynasty detail", "dynasty", {"slug": "dyn-唐"})
    add("dynasty missing", "dynasty", {"slug": "missing"})
    add("story default page", "stories", {"limit": 2})
    add("story channel and dynasty", "stories", {"channelSlug": "stories", "dynasty": "西周", "limit": 2, "offset": 1})
    add("story text and alternatives", "stories", {"search_text": "彗星", "q_any": ["祷病"], "limit": 3})
    add("story automatic traditional variant", "stories", {"q": "國", "limit": 3})
    add("story automatic phrase conversion", "stories", {"q": "戰國", "limit": 3})
    add("story SQL wildcard", "stories", {"q": "_", "limit": 2})
    add("story figure filter", "stories", {"figureSlug": "fig-guopu"})
    add("story technique filter", "stories", {"technique_slug": "liu-ren"})
    add("story unmatched channel", "stories", {"channel_slug": "not-a-channel"})
    add("story detail sources and full body", "story", {"slug": "shiji-cq-001"})
    add("story missing", "story", {"slug": "missing"})
    add("channels published", "channels", {})
    add("channels all camel alias", "channels", {"onlyPublished": False})
    add("daily story", "daily", {"dateKey": "2026-05-27"})
    add("daily figure with related events", "daily", {"date_key": "2026-05-28"})
    add("daily celestial term", "daily", {"date_key": "2026-05-29"})
    add("daily technique", "daily", {"date_key": "2026-05-30"})
    add("daily missing date uses latest", "daily", {"date_key": "1900-01-01"})
    add("daily latest unknown kind", "daily", {})

    # The full real database currently has no story tags, technique links, or
    # hidden channels. Exercise the unmodified Python queries against a small
    # separate SQL fixture to cover those relational cases too.
    real_cases = cases
    cases = []
    synthetic_path = REPO / "rust/horosa-core/tests/data/xuanshi-editorial-synthetic.sql"
    synthetic = sqlite3.connect(":memory:")
    synthetic.row_factory = sqlite3.Row
    synthetic.executescript(synthetic_path.read_text(encoding="utf-8"))
    real_connection = service.xs_editorial.db.editorial_conn
    service.xs_editorial.db.editorial_conn = lambda: synthetic
    try:
        add("synthetic published channels exclude hidden", "channels", {})
        add("synthetic all channels and published counts", "channels", {"onlyPublished": False})
        add("synthetic stories order", "stories", {})
        add("synthetic story multiple filters and hidden channel", "stories", {
            "channelSlug": "hidden", "dynasty": "唐", "figureSlug": "fig-a", "techniqueSlug": "tech-a",
        })
        add("synthetic story body search", "stories", {"q": "alpha"})
        add("synthetic story detail tags and ordered sources", "story", {"slug": "beta"})
        add("synthetic technique category and draft", "techniques", {"status": "draft", "category": "core"})
        add("synthetic technique detail ordered links", "technique", {"slug": "tech-a"})
    finally:
        service.xs_editorial.db.editorial_conn = real_connection
        synthetic.close()
    synthetic_cases = cases

    files = [
        "astropy/websrv/webxuanshisrv.py",
        "astropy/astrostudy/xuanshi/editorial.py",
        "astropy/astrostudy/xuanshi/textquery.py",
        "astropy/astrostudy/xuanshi/period.py",
        "astropy/astrostudy/xuanshi/queries.py",
        "astropy/astrostudy/xuanshi/data/editorial.sqlite",
        "astropy/astrostudy/xuanshi/data/public_data.sqlite",
    ]
    out = {
        "meta": {
            "source": "Unmodified reference endpoint and editorial queries against immutable SQLite",
            "query_variants": f"Reference OpenCC {converter_version} automatic variants and explicit q_any",
            "sha256": {p: sha256(reference / p) for p in files},
            "case_count": len(real_cases),
            "synthetic_sql_sha256": sha256(synthetic_path),
            "synthetic_case_count": len(synthetic_cases),
        },
        "cases": real_cases,
        "synthetic_cases": synthetic_cases,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Recorded {len(real_cases)} real-data and {len(synthetic_cases)} synthetic reference cases to {args.output}")


if __name__ == "__main__":
    main()
