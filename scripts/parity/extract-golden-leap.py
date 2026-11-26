# -*- coding: utf-8 -*-
"""从已提交金标里抽 b17/b18（闰月）真值字段，供 C3 闰月规格引用。

只读：gzip 打开 rust/server-rs/tests/goldens/<kind>.json.gz，绝不写回。
用法：python scripts/parity/extract-golden-leap.py
"""
import gzip
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GOLD = os.path.join(ROOT, "rust", "server-rs", "tests", "goldens")


def load(kind):
    with gzip.open(os.path.join(GOLD, kind + ".json.gz"), "rt", encoding="utf-8") as f:
        return json.load(f)


def case(kind, cid):
    for c in load(kind)["cases"]:
        if c["id"] == cid:
            return c
    raise SystemExit("missing case %s/%s" % (kind, cid))


out = {}

# 1) nongli：month / leap / moonJdn / moonTime / monthInt
for cid in ("b17", "b18", "b01", "b05"):
    c = case("nongli", cid)
    r = c["response"]["result"]
    out["nongli:" + cid] = {k: r.get(k) for k in ("date", "month", "monthInt", "day", "dayInt", "leap", "moonJdn", "moonTime")}

# 2) calendar：跨越闰月首日后的 days[] 里 month/leap 长什么样（取闰月首日及其后一天）
for cid, idxs in (("b17", (20, 21, 22)), ("b18", (21, 22, 23))):
    c = case("calendar", cid)
    days = c["response"]["result"]["days"]
    out["calendar:" + cid] = [{k: d.get(k) for k in ("date", "month", "monthInt", "leap", "day", "dayInt", "jieqi")} for i, d in enumerate(days) if i in idxs]

# 3) wuzhao：lunarDate 原样
for cid in ("b17", "b18"):
    out["wuzhao:" + cid] = case("wuzhao", cid)["response"]["result"].get("lunarDate")

# 4) taiyi：lunarText + raw.農曆
for cid in ("b17", "b18"):
    r = case("taiyi", cid)["response"]["result"]
    out["taiyi:" + cid] = {"lunarText": r.get("lunarText"), "raw農曆": (r.get("raw") or {}).get("農曆")}

# 5) ziwei：patterns 名称/条件 + 天马/旬空/截空/副旬空 所在宫支
z = case("ziwei", "b17")["response"]["result"]
pats = []
for p in z.get("patterns") or []:
    pats.append({"name": p.get("name"), "duanyi": (p.get("duanyi") or "")[:24], "conditions": p.get("conditions")})
palace_of = {}
for pal in z.get("palaces") or []:
    branch = pal.get("branch")
    for s in pal.get("stars") or []:
        name = s if isinstance(s, str) else (s.get("name") if isinstance(s, dict) else None)
        if name in ("天马", "旬空", "副旬空", "截空", "地空", "地劫"):
            palace_of.setdefault(name, []).append(branch)
out["ziwei:b17"] = {"patterns": pats, "palace_of": palace_of, "palace_keys": sorted((z.get("palaces") or [{}])[0].keys())[:14]}

print(json.dumps(out, ensure_ascii=False, indent=1))
