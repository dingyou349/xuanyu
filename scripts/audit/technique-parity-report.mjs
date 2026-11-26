#!/usr/bin/env node
/**
 * 技法比对报告：读 technique-parity-probe.mjs 产出的两端 JSON，
 * 按「同一序位的技法」配对，比对：
 *   1. 控件标签集合（设置面板有哪些项）
 *   2. 每个控件的选项集合（盘式/流派/算法等可选项）
 *   3. 结果指纹里出现的关键结论键
 * 输出 <out>/summary.md 与 <out>/diff.json。
 *
 * 用法: node scripts/audit/technique-parity-report.mjs [--dir .artifacts/technique-parity]
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const argv = process.argv.slice(2);
const dirArg = argv.indexOf("--dir");
const DIR = path.resolve(dirArg >= 0 ? argv[dirArg + 1] : ".artifacts/technique-parity");

/** 两端主技法的同序配对（顺序即 techniqueMenu.ts 与 index.js navigationPages 的声明顺序）。 */
const PAIRS = [
  ["astrochart", "占星"], ["direction", "星运"], ["bazi", "八字"], ["ziwei", "紫微"],
  ["guolao", "七政"], ["indiachart", "印占"], ["auxchart", "辅盘"], ["relativechart", "合盘"],
  ["shusuan", "数算"], ["mingother", "其他(命)"], ["sanshiunited", "三式"], ["liureng", "六壬"],
  ["dunjia", "遁甲"], ["guazhan", "六爻"], ["taiyi", "太乙"], ["jieqichart", "分至"],
  ["fengshui", "风水"], ["tarot", "塔罗"], ["cnyibu", "其他(卜)"], ["aianalysis", "AI分析"],
  ["planetarium", "天文馆"], ["calendar", "黄历"], ["cntradition", "辅助"], ["xuanshi", "玄学史"],
  ["astrochart3D", "3D星盘"], ["astrodata", "数据库"], ["zeri", "择日"],
];

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const setOf = (a) => new Set((a || []).map(norm).filter(Boolean));

/** 从 probe 记录里取「标签 -> 选项集合」。标签可能为空，用序号占位。 */
function dropdownsOf(rec) {
  const m = new Map();
  (rec?.dropdowns || []).forEach((d, i) => {
    const key = norm(d.label) || `(未标注#${i + 1})`;
    const prev = m.get(key) || new Set();
    for (const o of d.options || []) prev.add(norm(o));
    m.set(key, prev);
  });
  return m;
}

const diffSets = (a, b) => ({
  onlyA: [...a].filter((x) => !b.has(x)),
  onlyB: [...b].filter((x) => !a.has(x)),
});

async function main() {
  const refactor = JSON.parse(await readFile(path.join(DIR, "refactor.json"), "utf8"));
  let reference = {};
  try {
    reference = JSON.parse(await readFile(path.join(DIR, "reference.json"), "utf8"));
  } catch { /* 参考端还没跑 */ }

  const rows = [];
  for (const [rid, rlabel] of PAIRS) {
    const A = refactor[rid];
    const B = reference[rlabel];
    const row = { refactorId: rid, referenceLabel: rlabel, refactor: {}, reference: {} };

    if (!A) { row.note = "重构端未采集"; rows.push(row); continue; }
    if (!B) { row.note = "参考端未采集"; row.refactor = { title: norm(A.title), selects: A.selectCount, textLen: A.textLen }; rows.push(row); continue; }

    const dA = dropdownsOf(A), dB = dropdownsOf(B);
    const lA = setOf([...dA.keys()]), lB = setOf([...dB.keys()]);

    const shared = [...lA].filter((k) => lB.has(k));
    const optionDiffs = [];
    for (const k of shared) {
      const d = diffSets(dA.get(k), dB.get(k));
      if (d.onlyA.length || d.onlyB.length) optionDiffs.push({ label: k, ...d });
    }

    row.refactor = {
      title: norm(A.title), selects: A.selectCount, tabs: A.tabs?.length ?? 0,
      dropdownLabels: [...lA], textLen: A.textLen,
      resultKeys: Object.keys(A.resultKeys || {}),
    };
    row.reference = {
      title: norm(B.title), selects: B.selectCount, tabs: B.tabs?.length ?? 0,
      dropdownLabels: [...lB], textLen: B.textLen,
      resultKeys: Object.keys(B.resultKeys || {}),
    };
    row.controlOnlyInRefactor = diffSets(lA, lB).onlyA;
    row.controlOnlyInReference = diffSets(lA, lB).onlyB;
    row.optionDiffs = optionDiffs;
    row.resultKeysOnlyInRefactor = diffSets(setOf(Object.keys(A.resultKeys || {})), setOf(Object.keys(B.resultKeys || {}))).onlyA;
    row.resultKeysOnlyInReference = diffSets(setOf(Object.keys(A.resultKeys || {})), setOf(Object.keys(B.resultKeys || {}))).onlyB;
    rows.push(row);
  }

  await writeFile(path.join(DIR, "diff.json"), JSON.stringify(rows, null, 2));

  const L = [];
  L.push("# 技法比对（参考端 vs 重构端）", "");
  L.push(`生成时间：${new Date().toISOString()}`, "");
  L.push("| 技法 | 重构端控件 | 参考端控件 | 仅重构端有 | 仅参考端有 | 选项差异项 |");
  L.push("| --- | --- | --- | --- | --- | --- |");
  for (const r of rows) {
    if (r.note) { L.push(`| ${r.referenceLabel} | — | — | — | — | ${r.note} |`); continue; }
    L.push(`| ${r.referenceLabel} | ${r.refactor.dropdownLabels.length} | ${r.reference.dropdownLabels.length} | ${r.controlOnlyInRefactor.length} | ${r.controlOnlyInReference.length} | ${r.optionDiffs.length} |`);
  }
  L.push("", "## 明细", "");
  for (const r of rows) {
    if (r.note) continue;
    L.push(`### ${r.referenceLabel}（重构 ${r.refactorId}）`, "");
    L.push(`- 标题：重构「${r.refactor.title}」 / 参考「${r.reference.title}」`);
    L.push(`- 正文长度：重构 ${r.refactor.textLen} / 参考 ${r.reference.textLen}`);
    L.push(`- 页内页签：重构 ${r.refactor.tabs} / 参考 ${r.reference.tabs}`);
    if (r.controlOnlyInRefactor.length) L.push(`- **仅重构端有控件**：${r.controlOnlyInRefactor.join("、")}`);
    if (r.controlOnlyInReference.length) L.push(`- **仅参考端有控件**：${r.controlOnlyInReference.join("、")}`);
    if (r.resultKeysOnlyInReference.length) L.push(`- **仅参考端出现的结果项**：${r.resultKeysOnlyInReference.join("、")}`);
    if (r.resultKeysOnlyInRefactor.length) L.push(`- **仅重构端出现的结果项**：${r.resultKeysOnlyInRefactor.join("、")}`);
    for (const d of r.optionDiffs) {
      L.push(`- 选项差异「${d.label}」：仅重构端 ${d.onlyA.join("、") || "—"}｜仅参考端 ${d.onlyB.join("、") || "—"}`);
    }
    L.push("");
  }
  await writeFile(path.join(DIR, "summary.md"), L.join("\n"));
  console.log(`written ${path.join(DIR, "summary.md")} and diff.json`);
  console.log(`pairs: ${rows.length}, with both sides: ${rows.filter((r) => !r.note).length}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
