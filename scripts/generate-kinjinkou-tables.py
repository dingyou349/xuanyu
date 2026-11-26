#!/usr/bin/env python3
"""Regenerate rust/kinjinkou/data/tables.json from the vendored utils.db.

Run from repo root:
    python scripts/generate-kinjinkou-tables.py
"""
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = (ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"
      / "project/vendor/kinjinkou/kinjinkou/utils/utils.db")
OUT = ROOT / "rust/kinjinkou/data/tables.json"

TABLES = [
    "[基础表-五行]", "[基础表-十天干]", "[基础表-十二地支]",
    "[基础表-八卦]", "[基础表-六十四卦]", "[基础表-六十甲子]",
]

def main() -> int:
    con = sqlite3.connect(DB)
    cur = con.cursor()
    out = {}
    for t in TABLES:
        cur.execute(f"PRAGMA table_info({t})")
        cols = [r[1] for r in cur.fetchall()]
        cur.execute(f"SELECT * FROM {t}")
        rows = [dict(zip(cols, row)) for row in cur.fetchall()]
        keyname = cols[1]
        out[t.strip("[]")] = {
            "cols": cols,
            "key": keyname,
            "rows": rows,
            "dict": {r[keyname]: r for r in rows},
        }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    print(f"wrote {OUT} ({len(out)} tables)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
