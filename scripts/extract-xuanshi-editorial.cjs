// 从原版 editorial.sqlite 抽取玄学史「编辑层」真实数据（频道 + 九项统计）。
//
// 出处：原版服务 astropy/websrv/webxuanshisrv.py → astrostudy/xuanshi/editorial.py：
//   · editorial_stats() 的九条 COUNT(*)（见 QUERIES）
//   · list_channels() 的 `SELECT c.*, (SELECT COUNT(*) FROM story …) AS story_count … ORDER BY sort_order, id`
// 此前移动端把频道手写成 3 个（原库 6 个）、九项统计写成无出处的内联常量；
// 本脚本按同一条 SQL 抽取为随包资产，并把源库 sha256 与 SQL 原文写进资产出处，便于复核。
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");

const dbs = [
  path.join(process.env.USERPROFILE || "", "Desktop", "Horosa",
    "Horosa-Web-App-comprehensively-improved-Windows", "local", "workspace",
    "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c", "astropy",
    "astrostudy", "xuanshi", "data", "editorial.sqlite"),
];
const source = dbs.find((p) => fs.existsSync(p));
if (!source) {
  console.error("未找到原版 editorial.sqlite（参考树缺失时本脚本无法运行）");
  process.exit(1);
}

const QUERIES = {
  channels: "SELECT COUNT(*) AS n FROM channel WHERE is_published=1",
  stories_published: "SELECT COUNT(*) AS n FROM story WHERE status='published'",
  figures_published: "SELECT COUNT(*) AS n FROM figure WHERE status='published'",
  figures_total: "SELECT COUNT(*) AS n FROM figure WHERE status IN ('published','auto')",
  techniques_published: "SELECT COUNT(*) AS n FROM technique WHERE status='published'",
  celestial_terms: "SELECT COUNT(*) AS n FROM celestial_term WHERE status='published'",
  dynasty_terms: "SELECT COUNT(*) AS n FROM dynasty_term WHERE status='published'",
  translations_published: "SELECT COUNT(*) AS n FROM translation WHERE status IN ('published','published-partial')",
  daily_picks: "SELECT COUNT(*) AS n FROM daily_pick",
};
const CHANNELS_SQL = `SELECT c.*,
  (SELECT COUNT(*) FROM story s WHERE s.channel_id=c.id AND s.status='published') AS story_count
FROM channel c WHERE c.is_published=1 ORDER BY c.sort_order, c.id`;

function main() {
  const db = new DatabaseSync(source, { readOnly: true });
  const stats = {};
  for (const [key, sql] of Object.entries(QUERIES)) {
    stats[key] = Number(db.prepare(sql).get().n);
  }
  const channels = db.prepare(CHANNELS_SQL).all().map((row) => {
    const out = {};
    for (const [k, v] of Object.entries(row)) {
      if (k === "created_at" || k === "updated_at" || k === "description") continue; // 展示不用的列不进随包资产
      out[k] = typeof v === "bigint" ? Number(v) : v;
    }
    return out;
  });
  db.close();

  const provenance = {
    source: "astropy/astrostudy/xuanshi/data/editorial.sqlite",
    sourceSha256: crypto.createHash("sha256").update(fs.readFileSync(source)).digest("hex"),
    queries: { ...QUERIES, list_channels: CHANNELS_SQL },
    extractedBy: "scripts/extract-xuanshi-editorial.cjs（node:sqlite 只读）",
  };

  const outRoot = path.join(__dirname, "..", "web", "public", "data", "xuanshi");
  fs.writeFileSync(path.join(outRoot, "editorial_channels.json"),
    JSON.stringify({ channels, provenance }, null, 1) + "\n", "utf8");
  fs.writeFileSync(path.join(outRoot, "editorial_stats.json"),
    JSON.stringify({ stats, provenance }, null, 2) + "\n", "utf8");
  console.log(`xuanshi editorial -> ${outRoot}: ${channels.length} channels, stats=${JSON.stringify(stats)}`);
}

main();
