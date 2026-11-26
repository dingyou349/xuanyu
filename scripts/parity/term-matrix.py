# -*- coding: utf-8 -*-
"""逐 kind 汇总「节气边界粒度」矩阵（只读 .artifacts/parity/term-raw/*.json）。

用法：python scripts/parity/term-matrix.py
输出：屏幕 markdown 表 + .artifacts/parity/term-matrix.json
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ART = os.path.join(ROOT, ".artifacts", "parity")
RAW = os.path.join(ART, "term-raw")


def gz_year_month(text):
    """'癸卯年乙丑月戊戌日壬子時' -> ('癸卯年乙丑月',)。"""
    if not text:
        return None
    i = text.find("日")
    return text[:i] if i > 0 else text


def deep(node, key, default=None):
    if isinstance(node, dict):
        if key in node:
            return node[key]
        for v in node.values():
            hit = deep(v, key, "__miss__")
            if hit != "__miss__":
                return hit
    elif isinstance(node, list):
        for v in node:
            hit = deep(v, key, "__miss__")
            if hit != "__miss__":
                return hit
    return default


GET = [
    ("qimen", "selected.年+月", lambda r: gz_year_month((r["result"].get("selected") or {}).get("干支"))),
    ("qimen", "selected.節氣", lambda r: (r["result"].get("selected") or {}).get("節氣")),
    ("qimen", "allRaw.刻家奇門.節氣", lambda r: ((r["result"].get("allRaw") or {}).get("刻家奇門") or {}).get("節氣")),
    ("fendjing", "pillars[0].ganzhi(年柱)", lambda r: (r["result"].get("pillars") or [{}])[0].get("ganzhi")),
    ("fendjing", "pillars[1].ganzhi(月柱)", lambda r: (r["result"].get("pillars") or [{}, {}])[1].get("ganzhi")),
    ("fendjing", "yearStem", lambda r: (r["result"].get("fendjing") or {}).get("yearStem")),
    ("shenyishu", "pillars[0].ganzhi(年柱)", lambda r: ((r["result"].get("shenyishu") or {}).get("pillars") or [{}])[0].get("ganzhi")),
    ("shenyishu", "pillars[1].ganzhi(月柱)", lambda r: ((r["result"].get("shenyishu") or {}).get("pillars") or [{}, {}])[1].get("ganzhi")),
    ("taiyi", "ganzhi.year", lambda r: (r["result"].get("ganzhi") or {}).get("year")),
    ("taiyi", "ganzhi.month", lambda r: (r["result"].get("ganzhi") or {}).get("month")),
    ("wangji", "raw.干支[0](年柱)", lambda r: (deep(r["result"], "干支") or [None])[0]),
    ("wangji", "raw.干支[1](月柱)", lambda r: (deep(r["result"], "干支") or [None, None])[1]),
    ("wangji", "solarTerm", lambda r: r["result"].get("solarTerm")),
    ("nanji", "palaceSection", lambda r: deep((r["result"].get("nanji") or {}), "palaceSection")),
    ("nanji", "fourPillars.year", lambda r: (deep((r["result"].get("nanji") or {}), "fourPillars") or {}).get("year")),
    ("jinkou", "ganzhi.year", lambda r: (r["result"].get("ganzhi") or {}).get("year")),
    ("jinkou", "ganzhi.month", lambda r: (r["result"].get("ganzhi") or {}).get("month")),
    ("jinkou", "yuejiang", lambda r: r["result"].get("yuejiang")),
    ("wuzhao", "solarTerm", lambda r: r["result"].get("solarTerm")),
    ("wuzhao", "ganzhi.year", lambda r: (r["result"].get("ganzhi") or {}).get("year")),
    ("bazi", "fourColumns.年柱", lambda r: (r["result"]["bazi"]["fourColumns"]["year"]["stem"]["cell"] + r["result"]["bazi"]["fourColumns"]["year"]["branch"]["cell"])),
    ("bazi", "fourColumns.月柱", lambda r: (r["result"]["bazi"]["fourColumns"]["month"]["stem"]["cell"] + r["result"]["bazi"]["fourColumns"]["month"]["branch"]["cell"])),
    ("bazi", "nongli.jieqiTime", lambda r: r["result"]["bazi"]["nongli"].get("jieqiTime")),
    ("ziwei", "chart.nongli.jieqiTime", lambda r: ((r["result"].get("chart") or {}).get("nongli") or {}).get("jieqiTime")),
    ("liureng-gods", "nongli.jieqiTime", lambda r: ((r["result"].get("liureng") or {}).get("nongli") or {}).get("jieqiTime")),
    ("nongli", "jieqiTime", lambda r: r["result"].get("jieqiTime")),
    ("nongli", "month", lambda r: r["result"].get("month")),
]

VERDICT = {
    "16:26:00": "分钟截断（sxtwl 16:26:53 → 16:26:00）",
    "16:27:00": "Swiss 时刻截断（16:27:08 → 16:27:00 边界）",
    "06:00:00": "取样粗（真边界在 00:00:30 与 06:00 之间，需 finer 采样）",
}


def main():
    idx = json.load(open(os.path.join(ART, "term-index.json"), encoding="utf-8"))
    print("| kind | 判据字段 | 首个非空值 | 首次翻盘时刻 | 翻盘前 → 翻盘后 | 粒度 |")
    print("| --- | --- | --- | --- | --- | --- |")
    out = {}
    for kind, label, get in GET:
        times = sorted(idx[kind]["files"])
        seq = []
        for t in times:
            with open(os.path.join(RAW, idx[kind]["files"][t]["file"]), encoding="utf-8") as f:
                seq.append((t, get(json.load(f))))
        first = next((v for _, v in seq if v), None)
        flip = next(((seq[i - 1], seq[i]) for i in range(1, len(seq)) if seq[i][1] != seq[i - 1][1]), None)
        if flip:
            at = flip[1][0]
            span = "%s → %s" % (flip[0][1], flip[1][1])
            verdict = VERDICT.get(at, "时刻级")
        else:
            at, span, verdict = "—", "（11 个时刻全等）", "与时刻无关：日粒度"
        print("| %s | %s | %s | %s | %s | %s |" % (kind, label, first, at, span, verdict))
        out.setdefault(kind, []).append({"field": label, "first": first, "flipAt": at, "before": flip[0][1] if flip else None,
                                         "after": flip[1][1] if flip else None, "verdict": verdict,
                                         "seq": [[t, v] for t, v in seq]})
    p = os.path.join(ART, "term-matrix.json")
    with open(p, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print()
    print("WROTE", p)


if __name__ == "__main__":
    main()
