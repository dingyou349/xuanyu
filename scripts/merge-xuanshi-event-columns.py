# 从原版 public_data.sqlite 合并玄学史事件的六列到随包 JSON。
#
# 背景：scripts/build_xuanshi_data.py 的事件导出只 SELECT 了部分列，漏掉
# corpus / genre / version_risk / reliability_note / cross_ref / paragraph_no。
# 前端 XuanShiEvents 早已实现「史源」「版本风险与异文」「互见」三块展示，却永远无数据。
#
# 本脚本按 event_id 合并补齐（不覆盖既有扩展字段 modern_text/reading/dianjing/mifa），
# 同时同步 xuanshi_core.json 的 featured_events。可重复运行（幂等）。
import json
import os
import sqlite3

WORKSPACE = os.path.join(
    os.environ.get("USERPROFILE", ""), "Desktop", "Horosa",
    "Horosa-Web-App-comprehensively-improved-Windows", "local", "workspace",
    "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c", "astropy",
    "astrostudy", "xuanshi", "data", "public_data.sqlite",
)
DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "web", "public", "data", "xuanshi")
COLUMNS = ["corpus", "genre", "version_risk", "reliability_note", "cross_ref", "paragraph_no"]


def main():
    if not os.path.exists(WORKSPACE):
        raise SystemExit("未找到原版 public_data.sqlite（参考树缺失时无法运行）")
    conn = sqlite3.connect(WORKSPACE)
    conn.row_factory = sqlite3.Row
    rows = conn.execute(
        "SELECT event_id, " + ", ".join(COLUMNS) + " FROM xuanxue_event"
    ).fetchall()
    extra = {r["event_id"]: {c: r[c] for c in COLUMNS} for r in rows}
    conn.close()
    print(f"原库事件 {len(extra)} 条，六列已读")

    events_path = os.path.join(DATA_DIR, "all_events.json")
    events = json.load(open(events_path, encoding="utf-8"))
    missing = 0
    for ev in events:
        cols = extra.get(ev.get("event_id"))
        if not cols:
            missing += 1
            continue
        for c in COLUMNS:
            # 仅补缺失/空的列，不覆盖既有值
            if c not in ev or ev[c] in (None, ""):
                ev[c] = cols[c]
    json.dump(events, open(events_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"all_events.json 合并完成：{len(events)} 条（{missing} 条在原库无对应）")

    core_path = os.path.join(DATA_DIR, "xuanshi_core.json")
    core = json.load(open(core_path, encoding="utf-8"))
    featured = core.get("featured_events") or []
    for ev in featured:
        cols = extra.get(ev.get("event_id"))
        if not cols:
            continue
        for c in COLUMNS:
            if c not in ev or ev[c] in (None, ""):
                ev[c] = cols[c]
    json.dump(core, open(core_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"xuanshi_core.json featured_events 合并完成：{len(featured)} 条")


if __name__ == "__main__":
    main()
