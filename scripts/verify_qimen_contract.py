#!/usr/bin/env python
"""对拍 qimen 契约层：fixture vs Rust BFF(8090)，递归逐字段比较。"""
import json, sys, urllib.request

BASE = "http://127.0.0.1:8090/api/v1/charts/calculate"

def call(pai):
    body = {"kind": "qimen", "name": "verify", "params": {
        "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
        "latitude": 30.0, "longitude": 120.0, "gender": "male",
        "paiPanType": pai, "options": {"paiPanType": pai}}}
    req = urllib.request.Request(BASE, data=json.dumps(body).encode(),
                                headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=60))

def diff(exp, got, path, out):
    if isinstance(exp, dict):
        if not isinstance(got, dict):
            out.append((path, "type", type(got).__name__, "dict")); return
        for k, v in exp.items():
            diff(v, got.get(k, "<MISSING>"), f"{path}.{k}", out)
    elif isinstance(exp, list):
        if not isinstance(got, list) or len(got) != len(exp):
            out.append((path, "len", len(got) if isinstance(got, list) else got, len(exp))); return
        for i, v in enumerate(exp):
            diff(v, got[i], f"{path}[{i}]", out)
    else:
        if exp != got:
            out.append((path, "value", got, exp))

def check(fixture, pai):
    fx = json.load(open(fixture, encoding="utf-8"))
    res = call(pai).get("result") or {}
    diffs = []
    for key in ("mode", "selected", "raw", "allRaw"):
        if key not in fx:
            continue
        # 夹具里 raw 为 null 表示该次抓取未记录（原版 webqimensrv 的 raw = selected）；
        # 不作为差异，避免把"未记录"误判为"实现错误"。
        if key == "raw" and fx[key] is None:
            continue
        diff(fx[key], res.get(key), key, diffs)
    print(f"== {fixture} (paiPanType={pai}) => {len(diffs)} diffs")
    for d in diffs[:20]:
        print("  ", d)
    return diffs

if __name__ == "__main__":
    total = 0
    total += len(check("web/tests/fixtures/qimen-core-golden.json", 6))
    total += len(check("web/tests/fixtures/qimen-core-hour.json", 3))
    print("TOTAL_DIFFS", total)
