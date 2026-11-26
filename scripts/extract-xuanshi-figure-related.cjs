// 从原版 editorial.sqlite + public_data.sqlite 抽取「人物列传 → 相关玄学事件」全量。
//
// 出处：原版服务 astropy/websrv/webxuanshisrv.py figure 端点 → astrostudy/xuanshi/editorial.py：
//   · get_figure(slug)：figure 行 + figure_link（图鉴全量引用）+ figure_related_events
//   · figure_related_events(figure_id, limit=60)：
//       figure_link WHERE figure_id=? AND link_kind='event' ORDER BY sort_order LIMIT 60
//       → translation(source_kind='event_card') 注入 original_text / modern_text（不筛 status）
//       → public_data.xuanxue_event 补 title/history/volume_no(→volume)/citation/period/region/
//         evidence/techniques/operators/targets（后三者与原文/白话缺省 ''；其余缺省 null）
//     注意后端键名是 volume（原版卡片读 e.volume_no || e.volume）、title 回退链 meta.title → 链接 note → 「未命名事件」。
// 此前随包 figures_full.json 只导出名录行，详情页「相关玄学事件」恒空 —— 本脚本把该纵深抽为独立资产
// （web/public/data/xuanshi/figure_related_events.json），端上 getFigureDetail 合并进 related_events。
// 资产结构：events 按 event_id 去重（同一事件被多个 figure_link 引用，直接展开会约 15MB，去重后 ~5MB），
// related 为 slug → [event_id]（顺序即后端 LIMIT 60 的输出顺序）。
//
// 幂等：同一源库重复运行输出逐字节一致（查询全部 ORDER BY 固定、生成顺序固定）。
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");

const base = path.join(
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
);
const edPath = path.join(base, "editorial.sqlite");
const pubPath = path.join(base, "public_data.sqlite");
if (!fs.existsSync(edPath) || !fs.existsSync(pubPath)) {
  console.error("未找到原版 editorial.sqlite / public_data.sqlite（参考树缺失时本脚本无法运行）");
  process.exit(1);
}

const META_SQL = `SELECT event_id, title, history, volume_no, citation, period, region, evidence,
  techniques, operators, targets, original_text FROM xuanxue_event WHERE event_id IN (`;

function main() {
  const edb = new DatabaseSync(edPath, { readOnly: true });
  const pdb = new DatabaseSync(pubPath, { readOnly: true });

  const figures = edb.prepare("SELECT id, slug FROM figure ORDER BY id").all();
  const linkStmt = edb.prepare(
    "SELECT link_ref, note FROM figure_link WHERE figure_id=? AND link_kind='event' ORDER BY sort_order LIMIT 60",
  );

  const perFigure = [];
  const refSet = new Set();
  for (const f of figures) {
    if (!f.slug) continue;
    const links = linkStmt.all(f.id);
    if (!links.length) continue;
    perFigure.push([f.slug, links]);
    for (const l of links) refSet.add(l.link_ref);
  }
  const refs = [...refSet];

  const transMap = new Map();
  const metaMap = new Map();
  const CHUNK = 400;
  for (let i = 0; i < refs.length; i += CHUNK) {
    const chunk = refs.slice(i, i + CHUNK);
    const ph = chunk.map(() => "?").join(",");
    for (const t of edb
      .prepare(
        `SELECT source_ref, original_text, modern_text, status FROM translation WHERE source_kind='event_card' AND source_ref IN (${ph})`,
      )
      .all(...chunk)) {
      transMap.set(t.source_ref, t);
    }
    for (const m of pdb.prepare(`${META_SQL}${ph})`).all(...chunk)) {
      metaMap.set(m.event_id, m);
    }
  }

  const events = {};
  const related = {};
  // meta.title 缺失时标题取「该 figure_link 的 note」（原版回退链）——note 因图而异，不能去重，
  // 故 related 里这类项存 [ref, note]，其余存字符串 ref。
  const metaTitleRefs = new Set(refs.filter((r) => (metaMap.get(r) || {}).title));
  for (const ref of refs) {
    const tr = transMap.get(ref);
    const meta = metaMap.get(ref) || {};
    events[ref] = {
      event_id: ref,
      title: meta.title || "未命名事件",
      history: meta.history ?? null,
      volume: meta.volume_no ?? null,
      citation: meta.citation ?? null,
      period: meta.period ?? null,
      region: meta.region ?? null,
      evidence: meta.evidence ?? null,
      techniques: meta.techniques || "",
      operators: meta.operators || "",
      targets: meta.targets || "",
      original_text: ((tr ? tr.original_text : meta.original_text) || ""),
      modern_text: ((tr ? tr.modern_text : "") || ""),
      translation_status: tr ? tr.status : null,
    };
  }
  let total = 0;
  for (const [slug, links] of perFigure) {
    // 有 meta.title 的记录直接存 ref（去重展开）；meta 无 title 的 86 个 ref，其标题来自
    // 该 figure_link 自身的 note（同事件在不同 figure 下 note 可不同）→ 存 [ref, note] 保真。
    related[slug] = links.map((l) => (metaTitleRefs.has(l.link_ref) ? l.link_ref : [l.link_ref, l.note || "未命名事件"]));
    total += links.length;
  }
  edb.close();
  pdb.close();

  const provenance = {
    source: ["astropy/astrostudy/xuanshi/data/editorial.sqlite", "astropy/astrostudy/xuanshi/data/public_data.sqlite"],
    editorialSha256: crypto.createHash("sha256").update(fs.readFileSync(edPath)).digest("hex"),
    publicSha256: crypto.createHash("sha256").update(fs.readFileSync(pubPath)).digest("hex"),
    queries: {
      figure_links: "SELECT link_ref, note FROM figure_link WHERE figure_id=? AND link_kind='event' ORDER BY sort_order LIMIT 60",
      translations: "SELECT source_ref, original_text, modern_text, status FROM translation WHERE source_kind='event_card' AND source_ref IN (…)",
      event_meta: META_SQL + "…)",
    },
    consumedBy: "web/src/xuanshi/dataService.ts getFigureDetail → related_events（按 related 顺序展开 events）",
    extractedBy: "scripts/extract-xuanshi-figure-related.cjs（node:sqlite 只读）",
  };

  const out = path.join(__dirname, "..", "web", "public", "data", "xuanshi", "figure_related_events.json");
  fs.writeFileSync(out, JSON.stringify({ events, related, provenance }, null, 2) + "\n", "utf8");
  console.log(
    `xuanshi figure related -> ${out}: figures=${Object.keys(related).length}, events=${total}, distinct=${Object.keys(events).length}`,
  );
}

main();
