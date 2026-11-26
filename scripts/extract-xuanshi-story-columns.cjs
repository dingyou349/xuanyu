// 从原版 editorial.sqlite 合并「故事」编辑层列到随包 xuanshi_core.json 的 stories[]。
//
// 背景：scripts/build_xuanshi_data.py 的故事导出只 SELECT 了部分列 —— 缺
//   · status / difficulty / published_at / updated_at（list_stories 的 s.* 实体列）
//   · 频道 JOIN（channel_slug / channel_name ——「专题档案·频道」永远无数据）
//   · sources（get_story 的 story_source 行 ——「专题档案·出处」永远无数据）
// 且 stories 端点因此无法按 status 过滤：原库 50 篇里 20 篇 draft 混入已发布列表（原版恒 30 篇）。
//
// 口径：与 astropy/astrostudy/xuanshi/editorial.py 一致 ——
//   · list_stories：SELECT s.*, c.slug AS channel_slug, c.name AS channel_name … LEFT JOIN channel
//   · get_story：sources = story_source WHERE story_id=? ORDER BY sort_order, id
// 只补列、不覆盖既有值；可重复运行（幂等）；保持文件既有格式（CRLF、indent=2、无尾换行、ensure_ascii=false 等价）。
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

const STORY_SQL = `SELECT s.slug, s.status, s.difficulty, s.published_at, s.updated_at,
  c.slug AS channel_slug, c.name AS channel_name
FROM story s LEFT JOIN channel c ON c.id=s.channel_id`;
const SOURCES_SQL = `SELECT story_id, source_kind, source_ref, citation_label, quote_excerpt, sort_order
FROM story_source ORDER BY story_id, sort_order, id`;

function main() {
  const db = new DatabaseSync(source, { readOnly: true });
  const stories = db.prepare(STORY_SQL).all();
  const bySlug = new Map(stories.map((s) => [s.slug, s]));
  const idBySlug = new Map(
    db.prepare("SELECT id, slug FROM story").all().map((r) => [r.slug, r.id]),
  );
  const sourcesById = new Map();
  for (const src of db.prepare(SOURCES_SQL).all()) {
    if (!sourcesById.has(src.story_id)) sourcesById.set(src.story_id, []);
    sourcesById.get(src.story_id).push({
      source_kind: src.source_kind,
      source_ref: src.source_ref,
      citation_label: src.citation_label,
      quote_excerpt: src.quote_excerpt,
      sort_order: src.sort_order,
    });
  }
  db.close();

  const corePath = path.join(__dirname, "..", "web", "public", "data", "xuanshi", "xuanshi_core.json");
  const raw = fs.readFileSync(corePath, "utf8");
  const core = JSON.parse(raw);
  const list = core.stories || [];
  let enriched = 0;
  let missing = 0;
  for (const story of list) {
    const row = bySlug.get(story.slug);
    if (!row) {
      missing += 1;
      continue;
    }
    for (const [k, v] of Object.entries({
      status: row.status,
      difficulty: row.difficulty,
      published_at: row.published_at,
      updated_at: row.updated_at,
      channel_slug: row.channel_slug,
      channel_name: row.channel_name,
    })) {
      // 只补缺失/空列，不覆盖既有值（与 merge-xuanshi-event-columns.py 同口径）
      if (!(k in story) || story[k] === null || story[k] === "") story[k] = v;
    }
    const sid = idBySlug.get(story.slug);
    story.sources = sid != null ? sourcesById.get(sid) || [] : [];
    enriched += 1;
  }

  const out = JSON.stringify(core, null, 2).split("\n").join("\r\n");
  fs.writeFileSync(corePath, out, "utf8");
  const provenance = {
    source: "astropy/astrostudy/xuanshi/data/editorial.sqlite",
    sourceSha256: crypto.createHash("sha256").update(fs.readFileSync(source)).digest("hex"),
    queries: { list_stories: STORY_SQL, sources: SOURCES_SQL },
    extractedBy: "scripts/extract-xuanshi-story-columns.cjs（node:sqlite 只读，幂等只补列）",
  };
  console.log(
    `xuanshi story columns -> xuanshi_core.json: enriched=${enriched}, missing=${missing}; provenance=${JSON.stringify(provenance).slice(0, 80)}…`,
  );
}

main();
