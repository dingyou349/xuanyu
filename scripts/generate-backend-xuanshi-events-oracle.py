"""Record original XuanShi service responses against its shipped read-only databases.

Usage: <python-with-reference-dependencies> script.py <reference-astropy-root> <output-json>
The original service methods and query code run unmodified. Only the connection opener is
adapted to a Windows-safe URI and an in-memory SQLite temp store; neither database is written.
"""
import hashlib
import json
import sqlite3
import sys
from pathlib import Path


CASES = [
    ("events_first", "events", {"page_size": 2}),
    ("events_page", "events", {"page": 3, "pageSize": 3, "tradition": "野载"}),
    ("events_multifacet", "events", {"tradition": "正史", "dynasties": ["唐", "宋"], "techniques": "占星;相术", "evidence": "高", "page_size": 3}),
    ("events_simplified", "events", {"q": "历法", "page_size": 2}),
    ("events_traditional", "events", {"q": "曆法", "page_size": 2}),
    ("events_alternatives", "events", {"q": "无此词", "q_any": ["張衡", "张衡", "張衡"], "page_size": 2}),
    ("events_plural_overrides", "events", {"tradition": "正史", "dynasty": "宋", "dynasties": ["唐", "辽金"], "technique": "无此术数", "techniques": ["相术"], "page_size": 2}),
    ("events_ignore_query_alias", "events", {"query": "此词不存在于玄史数据库", "page_size": 1}),
    ("events_empty_page", "events", {"page": 99999, "page_size": 2}),
    ("events_no_match", "events", {"q": "此词不存在于玄史数据库", "page": -3, "page_size": -1}),
    ("event_related", "event", {"event_id": "SHIJI-CQ-001"}),
    ("event_alias", "event", {"id": "SANGUO-002"}),
    ("event_paragraph_after_name", "event", {"id": "YOUYANGQIANJI-001"}),
    ("event_missing", "event", {"id": "not-an-event"}),
    ("map_all", "map", {}),
    ("map_bucket", "map", {"period": "西汉"}),
    ("map_tang", "map", {"period": "唐"}),
    ("map_song", "map", {"period": "北宋"}),
    ("map_no_match", "map", {"period": "不存在"}),
    ("graph_default", "persons_graph", {}),
    ("graph_custom", "persons_graph", {"topN": 12, "minWeight": 4}),
    ("timeline", "timeline", {}),
    ("timeline_drilldown", "timeline", {"macro": "唐", "limit": 3}),
    ("timeline_unknown", "timeline", {"macro": "不存在"}),
    ("facets_default", "facets", {}),
    ("facets_filtered", "facets", {"tradition": "野载", "q": "梦", "dynasty": ["志怪笔记"], "evidence": "中"}),
    ("events_meta", "events_meta", {}),
    ("events_meta_yezai", "events_meta", {"tradition": "野载"}),
]


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    root, out = map(Path, sys.argv[1:])
    sys.path.insert(0, str(root.resolve()))
    from astrostudy.xuanshi import db, textquery
    from websrv import webxuanshisrv as service

    if any(fn is None for fn in textquery._converters()):
        raise RuntimeError("Reference OpenCC/zhconv is required for script-variant cases")

    def open_readonly(path):
        conn = sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro&immutable=1", uri=True, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA temp_store=MEMORY")
        return conn

    db._open_readonly = open_readonly
    service.enable_crossdomain = lambda: False
    results = []
    for name, action, payload in CASES:
        service._params = lambda payload=payload: payload
        result = json.loads(getattr(service.XuanShiSrv(), action)())
        if isinstance(result, dict) and "err" in result:
            raise RuntimeError(f"{name}: {result['err']}")
        results.append({"name": name, "action": action, "payload": payload, "expected": result})
        print(name, flush=True)

    source_files = ["astrostudy/xuanshi/queries.py", "astrostudy/xuanshi/period.py", "astrostudy/xuanshi/textquery.py", "astrostudy/xuanshi/editorial.py", "websrv/webxuanshisrv.py", "astrostudy/xuanshi/data/public_data.sqlite", "astrostudy/xuanshi/data/editorial.sqlite"]
    record = {"sources": {path: digest(root / path) for path in source_files}, "cases": results}
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Recorded {len(results)} cases to {out}")


if __name__ == "__main__":
    main()
