import sys
import os
import sqlite3
import json
import shutil
from collections import Counter, defaultdict

sys.stdout.reconfigure(encoding='utf-8')

XINGQUE_DIR = r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy\xuanshi"
DATA_DIR = os.path.join(XINGQUE_DIR, "data")
PUBLIC_DB = os.path.join(DATA_DIR, "public_data.sqlite")
EDITORIAL_DB = os.path.join(DATA_DIR, "editorial.sqlite")
CHINA_GEO = os.path.join(DATA_DIR, "china.geo.json")

DEST_DIR = r"c:\Users\mi\Desktop\Horosa\horosa-mobile\web\public\data\xuanshi"
os.makedirs(DEST_DIR, exist_ok=True)

print("Opening databases...")
conn_pub = sqlite3.connect(PUBLIC_DB)
conn_pub.row_factory = sqlite3.Row
conn_edit = sqlite3.connect(EDITORIAL_DB)
conn_edit.row_factory = sqlite3.Row

# 1. Copy china.geo.json
if os.path.exists(CHINA_GEO):
    shutil.copy2(CHINA_GEO, os.path.join(DEST_DIR, "china.geo.json"))
    print("1. Copied china.geo.json")
else:
    print("Warning: china.geo.json not found")

# 2. Extract map_points
rows = conn_pub.execute("SELECT * FROM map_point ORDER BY count DESC").fetchall()
map_points = []
for r in rows:
    d = dict(r)
    d["ancient_names"] = json.loads(d.get("ancient_names_json") or "[]")
    d["by_period"] = json.loads(d.get("by_period_json") or "{}")
    d["by_history"] = json.loads(d.get("by_history_json") or "{}")
    map_points.append(d)

with open(os.path.join(DEST_DIR, "map_points.json"), "w", encoding="utf-8") as f:
    json.dump({"points": map_points, "total": len(map_points)}, f, ensure_ascii=False, indent=2)
print(f"2. Extracted {len(map_points)} map points -> map_points.json")

# 3. Extract persons_graph
# First try figure_cooccurrence_graph from editorial.sqlite
rows_co = conn_edit.execute("""
    WITH fe AS (
        SELECT DISTINCT fl.link_ref AS ref, f.name AS name
        FROM figure_link fl JOIN figure f ON fl.figure_id = f.id
        WHERE fl.link_kind = 'event' AND f.name IS NOT NULL AND f.name <> ''
    )
    SELECT a.name AS n1, b.name AS n2, COUNT(*) AS w
    FROM fe a JOIN fe b ON a.ref = b.ref AND a.name < b.name
    GROUP BY a.name, b.name
    HAVING w >= 2
    ORDER BY w DESC
""").fetchall()

deg = {}
for r in rows_co:
    deg[r["n1"]] = deg.get(r["n1"], 0) + r["w"]
    deg[r["n2"]] = deg.get(r["n2"], 0) + r["w"]

top_nodes = set(sorted(deg.keys(), key=lambda n: -deg[n])[:120])
edges = [
    {"source": r["n1"], "target": r["n2"], "weight": r["w"]}
    for r in rows_co if r["n1"] in top_nodes and r["n2"] in top_nodes
]
used_nodes = set()
for e in edges:
    used_nodes.add(e["source"])
    used_nodes.add(e["target"])

nodes = [{"id": n, "weight": deg[n]} for n in sorted(used_nodes, key=lambda n: (-deg[n], n))]

# If editorial co-occurrence has nodes, use it; also include public person_node as fallback
if len(nodes) < 10:
    p_nodes = conn_pub.execute("SELECT id, weight FROM person_node ORDER BY weight DESC LIMIT 100").fetchall()
    p_edges = conn_pub.execute("SELECT source, target, weight FROM person_edge WHERE weight >= 2 ORDER BY weight DESC LIMIT 300").fetchall()
    allowed = {r["id"] for r in p_nodes}
    edges = [{"source": r["source"], "target": r["target"], "weight": r["weight"]} for r in p_edges if r["source"] in allowed and r["target"] in allowed]
    used = {e["source"] for e in edges} | {e["target"] for e in edges}
    nodes = [{"id": r["id"], "weight": r["weight"]} for r in p_nodes if r["id"] in used]

with open(os.path.join(DEST_DIR, "persons_graph.json"), "w", encoding="utf-8") as f:
    json.dump({"nodes": nodes, "edges": edges, "count": len(nodes), "edgeCount": len(edges)}, f, ensure_ascii=False, indent=2)
print(f"3. Extracted {len(nodes)} nodes and {len(edges)} edges -> persons_graph.json")

# 4. Extract timeline
# Load period macros from xingque
MACROS = [
    ("先秦", -1046, -221),
    ("秦汉", -221, 220),
    ("魏晋南北朝", 220, 589),
    ("隋唐五代", 581, 960),
    ("宋代", 960, 1279),
    ("辽金元", 916, 1368),
    ("明清", 1368, 1912),
]

ev_rows = conn_pub.execute("SELECT event_id, dynasty, period, techniques FROM xuanxue_event").fetchall()
by_macro = Counter()
by_macro_tech = defaultdict(Counter)
tech_totals = Counter()
classified = 0

def classify_dynasty(dyn, period):
    text = f"{dyn or ''} {period or ''}"
    if any(k in text for k in ["周", "春秋", "战国", "商", "先秦"]): return "先秦"
    if any(k in text for k in ["秦", "西汉", "东汉", "两汉", "新莽"]): return "秦汉"
    if any(k in text for k in ["三国", "魏", "蜀", "吴", "西晋", "东晋", "晋", "南朝", "北朝", "南北朝", "宋", "齐", "梁", "陈", "北魏", "东魏", "西魏", "北齐", "北周"]):
        if not any(k in text for k in ["北宋", "南宋", "宋代", "宋史"]): return "魏晋南北朝"
    if any(k in text for k in ["隋", "唐", "五代", "后梁", "后唐", "后晋", "后汉", "后周", "十国"]): return "隋唐五代"
    if any(k in text for k in ["北宋", "南宋", "宋代", "两宋", "宋"]): return "宋代"
    if any(k in text for k in ["辽", "金", "西夏", "元"]): return "辽金元"
    if any(k in text for k in ["明", "清"]): return "明清"
    return None

for r in ev_rows:
    macro = classify_dynasty(r["dynasty"], r["period"])
    if not macro:
        continue
    classified += 1
    by_macro[macro] += 1
    raw_tech = r["techniques"] or "未分类"
    for term in [t.strip() for t in raw_tech.replace("；", ";").replace("、", ";").replace(",", ";").split(";") if t.strip()][:4]:
        tech_totals[term] += 1
        by_macro_tech[macro][term] += 1

top_techs = [name for name, _ in tech_totals.most_common(12)]
series = []
matrix = []
for sort_order, (macro, start, end) in enumerate(MACROS):
    total = by_macro.get(macro, 0)
    if not total:
        continue
    series.append({
        "macro": macro,
        "sort_order": sort_order,
        "span_start": start,
        "span_end": end,
        "total": total,
    })
    row = {"macro": macro}
    other = total
    for tech in top_techs:
        n = by_macro_tech[macro].get(tech, 0)
        row[tech] = n
        other -= n
    row["其他"] = max(other, 0)
    matrix.append(row)

timeline_data = {
    "total": len(ev_rows),
    "classified": classified,
    "unclassified": len(ev_rows) - classified,
    "series": series,
    "matrix": matrix,
    "top_techs": top_techs,
}

with open(os.path.join(DEST_DIR, "timeline_data.json"), "w", encoding="utf-8") as f:
    json.dump(timeline_data, f, ensure_ascii=False, indent=2)
print(f"4. Extracted timeline data -> timeline_data.json ({classified} classified)")

# 5. Extract decade_omens & celestial heatmap summary
cel_rows = conn_pub.execute("SELECT event_id, year, dynasty, omen, date_phrase FROM celestial_event").fetchall()
decade_counter = defaultdict(Counter)
matrix_counter = defaultdict(Counter)
all_omens = Counter()
all_macros_cel = Counter()

for r in cel_rows:
    omen = r["omen"] or "未分类"
    omen = omen.split("/")[0].split("、")[0].strip()
    if not omen: omen = "其他"
    all_omens[omen] += 1
    
    y = None
    if r["year"]:
        try: y = int(r["year"])
        except: pass
    if y is not None:
        dec = (y // 10) * 10
        if -1000 <= dec <= 2000:
            decade_counter[dec][omen] += 1
            
    dyn = r["dynasty"] or "其他"
    matrix_counter[dyn][omen] += 1
    all_macros_cel[dyn] += 1

top_omens = [o for o, _ in all_omens.most_common(10)]
sorted_decades = sorted(decade_counter.keys())
decade_series = []
for o in top_omens:
    data = [decade_counter[d].get(o, 0) for d in sorted_decades]
    decade_series.append({"omen": o, "name": o, "data": data})

decade_omens_data = {
    "decades": sorted_decades,
    "series": decade_series,
    "top_omens": top_omens,
}

with open(os.path.join(DEST_DIR, "decade_omens.json"), "w", encoding="utf-8") as f:
    json.dump(decade_omens_data, f, ensure_ascii=False, indent=2)
print("5. Extracted decade_omens.json")

# 6. Extract facet options for home facet search
traditions = [
    {"key": "正史", "label": "正史玄学", "count": 1666},
    {"key": "野载", "label": "野载玄学", "count": 6255},
]
dynasty_opts = Counter()
tech_opts = Counter()
history_opts = Counter()
evidence_opts = Counter()

for r in ev_rows:
    if r["dynasty"]: dynasty_opts[r["dynasty"]] += 1
    if r["techniques"]:
        for t in [x.strip() for x in r["techniques"].replace("；", ";").replace("、", ";").split(";") if x.strip()]:
            tech_opts[t] += 1

hist_rows = conn_pub.execute("SELECT history, evidence FROM xuanxue_event").fetchall()
for r in hist_rows:
    if r["history"]: history_opts[r["history"]] += 1
    if r["evidence"]: evidence_opts[r["evidence"]] += 1

facets_data = {
    "traditions": traditions,
    "options": {
        "dynasty": [{"value": k, "count": v} for k, v in dynasty_opts.most_common(30)],
        "technique": [{"value": k, "count": v} for k, v in tech_opts.most_common(30)],
        "history": [{"value": k, "count": v} for k, v in history_opts.most_common(30)],
        "evidence": [{"value": k, "count": v} for k, v in evidence_opts.most_common(10)],
    },
    "totals": {"xuanxue_events": len(ev_rows), "corpus_paragraphs": 0}
}

with open(os.path.join(DEST_DIR, "facets_data.json"), "w", encoding="utf-8") as f:
    json.dump(facets_data, f, ensure_ascii=False, indent=2)
print("6. Extracted facets_data.json")

print("All extractions complete successfully!")
