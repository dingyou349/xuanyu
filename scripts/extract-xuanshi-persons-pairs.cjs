// 从原版 editorial.sqlite 抽取「人物共现对」全量（w >= 1），并把顶图切片写为离线兜底。
//
// 出处：原版服务 astropy/websrv/webxuanshisrv.py → astrostudy/xuanshi/editorial.py：
//   persons_graph 端点实际调用 `figure_cooccurrence_graph(limit_nodes=top_n, min_weight=min_weight)`：
//   · 共现对 SQL（下方 COOCCURRENCE_SQL，仅 w 门槛不同，ORDER BY w DESC）
//   · deg[名] = 该名在「通过门槛的边」上的权重之和；top = 按 deg 降序取前 limit_nodes（稳定排序）
//   · edges = 两端都在 top 的边（保持 w DESC 顺序）
//   · nodes = 仅出现在边里的节点，按 (-deg, 名) 排序
// 此前随包 persons_graph.json 是「w>=2、按 deg 截断 120」的一次性切图，端上再切片 ——
// 与后端逐级数字不一致（默认 3/100 时缺 26 条边、含 38 个孤立节点）。现改抽全量对，
// 端上按同一算法逐级计算；本脚本同时把「默认参数 (min_weight=3, top_n=100)」的结果写为
// src/assets/persons_graph.json 兜底（fetch 失败时的降级路径，见 dataService.getPersonsGraph 注释）。
//
// 口径说明：ORDER BY w DESC 的并列行序由 SQLite 决定；本脚本与 Python 端跑同一 SQL、同一源库，
// 保持行序原样落盘（端上只做过滤，不重排），保证插入序（deg 并列时的先后）与后端一致。
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");

const source = path.join(
  process.env.USERPROFILE || "",
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
  "astropy",
  "astrostudy",
  "xuanshi",
  "data",
  "editorial.sqlite",
);
if (!fs.existsSync(source)) {
  console.error("未找到原版 editorial.sqlite（参考树缺失时本脚本无法运行）");
  process.exit(1);
}

// 与 editorial.py figure_cooccurrence_graph 的 SQL 逐字一致（仅 w 门槛固定为 1，全量抽取）。
const COOCCURRENCE_SQL = `WITH fe AS (
    SELECT DISTINCT fl.link_ref AS ref, f.name AS name
    FROM figure_link fl JOIN figure f ON fl.figure_id = f.id
    WHERE fl.link_kind = 'event' AND f.name IS NOT NULL AND f.name <> ''
)
SELECT a.name AS n1, b.name AS n2, COUNT(*) AS w
FROM fe a JOIN fe b ON a.ref = b.ref AND a.name < b.name
GROUP BY a.name, b.name
HAVING w >= 1
ORDER BY w DESC`;

/** 端上实算（与 editorial.figure_cooccurrence_graph 逐行对应），仅用于生成兜底切片。 */
function computeGraph(pairs, minWeight, topN) {
  const rows = pairs.filter((p) => p.weight >= minWeight);
  const deg = new Map();
  const order = [];
  for (const r of rows) {
    if (!deg.has(r.source)) order.push(r.source);
    if (!deg.has(r.target)) order.push(r.target);
    deg.set(r.source, (deg.get(r.source) || 0) + r.weight);
    deg.set(r.target, (deg.get(r.target) || 0) + r.weight);
  }
  const top = new Set(
    order
      .slice()
      .sort((a, b) => deg.get(b) - deg.get(a))
      .slice(0, topN),
  );
  const edges = rows.filter((r) => top.has(r.source) && top.has(r.target));
  const used = new Set();
  for (const e of edges) {
    used.add(e.source);
    used.add(e.target);
  }
  const nodes = [...used]
    .sort((a, b) => deg.get(b) - deg.get(a) || (a < b ? -1 : a > b ? 1 : 0))
    .map((id) => ({ id, weight: deg.get(id) }));
  return { nodes, edges, count: nodes.length, edgeCount: edges.length };
}

function main() {
  const db = new DatabaseSync(source, { readOnly: true });
  const rows = db.prepare(COOCCURRENCE_SQL).all();
  db.close();
  const pairs = rows.map((r) => ({ source: r.n1, target: r.n2, weight: Number(r.w) }));

  const provenance = {
    source: "astropy/astrostudy/xuanshi/data/editorial.sqlite",
    sourceSha256: crypto.createHash("sha256").update(fs.readFileSync(source)).digest("hex"),
    query: COOCCURRENCE_SQL,
    consumedBy: "web/src/xuanshi/dataService.ts getPersonsGraph（复刻 editorial.figure_cooccurrence_graph）",
    extractedBy: "scripts/extract-xuanshi-persons-pairs.cjs（node:sqlite 只读）",
  };

  const dataRoot = path.join(__dirname, "..", "web", "public", "data", "xuanshi");
  fs.writeFileSync(
    path.join(dataRoot, "persons_pairs.json"),
    JSON.stringify({ pairs, provenance }, null, 2) + "\n",
    "utf8",
  );

  // 兜底切片 = 组件默认参数(3,100)的同一算法结果；fetch 失败时的降级路径用它。
  const fallback = computeGraph(pairs, 3, 100);
  const assetsRoot = path.join(__dirname, "..", "web", "src", "assets");
  fs.writeFileSync(
    path.join(assetsRoot, "persons_graph.json"),
    JSON.stringify(fallback, null, 2) + "\n",
    "utf8",
  );

  console.log(
    `xuanshi persons pairs -> ${dataRoot}: pairs=${pairs.length}; fallback(3,100) -> nodes=${fallback.count}, edges=${fallback.edgeCount}`,
  );
}

main();
