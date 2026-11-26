import sqlite3
import os
import sys

sys.stdout.reconfigure(encoding='utf-8')

d = r'.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/astropy/astrostudy/xuanshi/data'

def inspect_db(name):
    print(f'========== {name} ==========')
    conn = sqlite3.connect(os.path.join(d, name))
    cur = conn.cursor()
    cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
    tables = [r[0] for r in cur.fetchall()]
    for t in tables:
        cur.execute(f"PRAGMA table_info({t})")
        cols = [c[1] for c in cur.fetchall()]
        print(f"\nTable {t} ({len(cols)} cols): {', '.join(cols)}")
        cur.execute(f"SELECT * FROM {t} LIMIT 1")
        sample = cur.fetchone()
        if sample:
            sample_dict = {cols[i]: str(sample[i])[:40] for i in range(len(cols))}
            print(f"  Sample: {sample_dict}")

inspect_db('editorial.sqlite')
inspect_db('public_data.sqlite')
