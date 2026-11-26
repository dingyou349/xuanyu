// 从随包 all_events.json（原版 public_data.sqlite 的逐字导出）按 queries.event_facets()
// 口径生成 event_facets.json —— 首页馆藏「索引古籍」与 event_facets 消费方（summary）的真实计数源。
//
// 出处：原版 astropy/astrostudy/xuanshi/queries.py event_facets()（被 global_summary 调为 summary.event_facets）：
//   · 全事件（正史+野载）逐行计 dynasty / history / tradition；techniques 按 ';' 拆分计次；
//   · dynasties / histories / traditions = Counter.most_common()（全部、按次数降序、并列保持先见序）；
//   · techniques = most_common(40)。
//   前端 XuanShiMain.js 首页馆藏「索引古籍」= summary.event_facets.histories.length（真实库 177）。
// 此前随包 facets_data.json 是「正史+野载混轴、各取前 30」的历史遗留选项表，length=30 —— 首页长期错显 30。
// 本资产每个数值都逐字来自 all_events.json（随包真实库导出），脚本与测试重推导比对防漂移。
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

function mostCommon(counter, limit) {
  const entries = [...counter.entries()].sort((a, b) => b[1] - a[1]); // 稳定排序 → 并列保持先见序（Counter.most_common 同）
  return (limit != null ? entries.slice(0, limit) : entries).map(([name, count]) => [name, count]);
}

function main() {
  const dataRoot = path.join(__dirname, "..", "web", "public", "data", "xuanshi");
  const eventsPath = path.join(dataRoot, "all_events.json");
  const events = JSON.parse(fs.readFileSync(eventsPath, "utf8"));

  const byDynasty = new Map();
  const byHistory = new Map();
  const byTech = new Map();
  const byTradition = new Map();
  const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);

  for (const e of events) {
    if (e.dynasty) bump(byDynasty, e.dynasty);
    if (e.history) bump(byHistory, e.history);
    bump(byTradition, e.tradition || "正史");
    for (const raw of `${e.techniques || ""}`.split(";")) {
      const t = raw.trim();
      if (t) bump(byTech, t);
    }
  }

  const facets = {
    dynasties: mostCommon(byDynasty),
    histories: mostCommon(byHistory),
    techniques: mostCommon(byTech, 40),
    traditions: mostCommon(byTradition),
  };
  const provenance = {
    source: "web/public/data/xuanshi/all_events.json（原版 public_data.sqlite.xuanxue_event 逐字导出）",
    sourceSha256: crypto.createHash("sha256").update(fs.readFileSync(eventsPath)).digest("hex"),
    rule: "queries.event_facets() 同口径：全传统；techniques 按 ';' 拆分计次；histories 全量（177）",
    consumedBy: "web/src/xuanshi/xuanshiBackendEngine.ts handleSummary → summary.event_facets",
    extractedBy: "scripts/extract-xuanshi-event-facets.cjs",
  };

  fs.writeFileSync(
    path.join(dataRoot, "event_facets.json"),
    JSON.stringify({ facets, provenance }, null, 2) + "\n",
    "utf8",
  );
  console.log(
    `xuanshi event facets -> event_facets.json: histories=${facets.histories.length}, dynasties=${facets.dynasties.length}, techniques=${facets.techniques.length}`,
  );
}

main();
