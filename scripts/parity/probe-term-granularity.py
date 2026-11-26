#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""probe-term-granularity.py —— C2 取证：逐 kind 判定「节气边界粒度」（日 / 分钟截断 / 时刻）。

两段式，便于离线复核（只读，不改仓库任何文件）：
  1) 采集：从仓库金标取每个 kind 的 b13 用例 request 作模板（参数一定合法），只改 params.time，
     对同一物理日 2024-02-04 采样多个时刻，原始响应落 <raw-dir>/<kind>__<time>.json。
  2) 分析：离线扫采集结果，抽取「年柱 / 节气」类字段在每个时刻的取值，输出翻盘表。

前置：legacy 栈已起（scripts/start-local.ps1 -SkipBuild -SkipCoreVerification），API 127.0.0.1:8088。

用法：
  # 采集（约 1 分钟）
  python -X utf8 scripts/parity/probe-term-granularity.py --collect
  # 离线分析（不联网）
  python -X utf8 scripts/parity/probe-term-granularity.py --analyze
"""
import argparse
import copy
import gzip
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GOLD = os.path.join(ROOT, "rust", "server-rs", "tests", "goldens")
ART = os.path.join(ROOT, ".artifacts", "parity")
RAW = os.path.join(ART, "term-raw")

# 采样时刻：跨过 sxtwl 立春(16:26:53) 与 swiss 立春(16:27:08) 两条可能的边界
TIMES = ["00:00:30", "06:00:00", "12:00:00", "16:00:00", "16:25:00",
         "16:26:00", "16:26:53", "16:27:00", "16:27:08", "16:28:00", "23:59:00"]

KINDS = ["qimen", "fendjing", "shenyishu", "taiyi", "wangji", "nanji", "jinkou",
         "wuzhao", "bazi", "ziwei", "liureng-gods", "nongli"]

GANZHI = "甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥"
YEAR_RE = re.compile("([" + GANZHI + "]{2})年")
# 明确的「年柱」字段（优先级从高到低）
YEAR_PATHS = [
    "result.bazi.fourColumns.year.stem.cell",
    "result.ganzhi.year",
    "result.raw.干支[0]",
    "result.fourPillars.year",
]
JIEQI_PATHS = [
    "result.bazi.nongli.jieqiTime",
    "result.chart.nongli.jieqiTime",
    "result.nongli.jieqiTime",
    "result.jieqiTime",
    "result.liureng.nongli.jieqiTime",
    "result.solarTerm",
]


def load_template(kind, want="b13"):
    path = os.path.join(GOLD, kind + ".json.gz")
    if not os.path.exists(path):
        return None
    with gzip.open(path, "rt", encoding="utf-8") as f:
        data = json.load(f)
    for c in data.get("cases", []):
        req = c.get("request") or {}
        name = req.get("name") or c.get("id") or ""
        if name.endswith("-" + want) or c.get("id") == want:
            return copy.deepcopy(req)
    return None


def post(api, kind, name, params, pace=1.05, retries=30):
    """POST /charts/calculate。BFF 有全局限流：429 时按 5 秒退避重试（与 scripts/generate-bff-goldens.py:178-195 同口径）。"""
    body = json.dumps({"kind": kind, "name": name, "params": params}, ensure_ascii=False).encode("utf-8")
    last = (0, "")
    for attempt in range(retries):
        time.sleep(pace)
        req = urllib.request.Request(api + "/api/v1/charts/calculate", data=body,
                                     headers={"Content-Type": "application/json; charset=utf-8"})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return r.status, r.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            text = e.read().decode("utf-8", "replace")
            last = (e.code, text)
            if e.code != 429:
                return e.code, text
            time.sleep(5)
    return last


def get_path(obj, path):
    cur = obj
    for part in path.split("."):
        idx = None
        if part.endswith("]") and "[" in part:
            name, rest = part.split("[", 1)
            idx = int(rest[:-1])
            part = name
        if not isinstance(cur, dict) or part not in cur:
            return None
        cur = cur[part]
        if idx is not None:
            if not isinstance(cur, list) or idx >= len(cur):
                return None
            cur = cur[idx]
    return cur


def collect(api):
    os.makedirs(RAW, exist_ok=True)
    index = {}
    for kind in KINDS:
        tpl = load_template(kind)
        if tpl is None:
            print("%-13s SKIP (no b13 in goldens)" % kind)
            continue
        index[kind] = {"template_zone": tpl["params"].get("zone"), "files": {}}
        for t in TIMES:
            params = copy.deepcopy(tpl["params"])
            params["time"] = t
            status, text = post(api, kind, "probe-%s-%s" % (kind, t.replace(":", "")), params)
            fn = "%s__%s.json" % (kind, t.replace(":", ""))
            with open(os.path.join(RAW, fn), "w", encoding="utf-8") as f:
                f.write(text)
            try:
                body = json.loads(text)
            except Exception:
                body = {}
            index[kind]["files"][t] = {"file": fn, "status": status,
                                       "bytes": len(text.encode("utf-8")),
                                       "fields": {p: get_path(body, p) for p in YEAR_PATHS + JIEQI_PATHS
                                                  if get_path(body, p) is not None}}
        print("%-13s collected %d times" % (kind, len(TIMES)))
    with open(os.path.join(ART, "term-index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
    print("WROTE", os.path.join(ART, "term-index.json"))


def analyze():
    with open(os.path.join(ART, "term-index.json"), encoding="utf-8") as f:
        index = json.load(f)
    out = {}
    for kind, info in index.items():
        series = {}
        for p in YEAR_PATHS + JIEQI_PATHS:
            vals = [info["files"][t]["fields"].get(p) for t in TIMES]
            if any(v is not None for v in vals) and len(set(map(repr, vals))) > 1:
                first = vals[0]
                flip = next((TIMES[i] for i, v in enumerate(vals) if v != first), None)
                series[p] = {"first": first, "flip_at": flip, "values": vals}
        out[kind] = series
        print("== %-13s" % kind)
        for p, s in series.items():
            print("   %-38s flip@%s  first=%r  → last=%r" % (p, s["flip_at"], s["first"], s["values"][-1]))
        if not series:
            print("   (no year/jieqi field varied; statuses=%s)" % [info["files"][t]["status"] for t in TIMES])
    with open(os.path.join(ART, "term-granularity.json"), "w", encoding="utf-8") as f:
        json.dump({"date": "2024-02-04", "times": TIMES, "kinds": out}, f, ensure_ascii=False, indent=1)
    print("WROTE", os.path.join(ART, "term-granularity.json"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:8088")
    ap.add_argument("--collect", action="store_true")
    ap.add_argument("--analyze", action="store_true")
    args = ap.parse_args()
    if not args.collect and not args.analyze:
        args.collect = args.analyze = True
    os.makedirs(ART, exist_ok=True)
    if args.collect:
        collect(args.api)
    if args.analyze:
        analyze()
    return 0


if __name__ == "__main__":
    sys.exit(main())
