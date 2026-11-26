// 诊断脚本：递归比较 astrology 金标与本地输出，输出全部差异路径（含值摘要）。
// 用法：node scripts/ai-oracle/diff-astrology.mjs [caseId] [--limit N]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";

const caseId = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "b01";
const limitArg = process.argv.indexOf("--limit");
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : 400;

const goldPath = path.resolve("rust/server-rs/tests/goldens/astrology.json.gz");
const gold = JSON.parse(gunzipSync(fs.readFileSync(goldPath)).toString("utf8"));
const golden = gold.cases.find((c) => c.id === caseId).response.result;
const oursPath = path.join(os.tmpdir(), `debug_astrology_${caseId}.json`);
const ours = JSON.parse(fs.readFileSync(oursPath, "utf8"));

const diffs = [];
const brief = (v) => {
  if (v === null) return "null";
  if (Array.isArray(v)) return `array[${v.length}]`;
  if (typeof v === "object") return `object{${Object.keys(v).length}}`;
  const text = JSON.stringify(v);
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
};

function walk(g, o, p) {
  if (diffs.length >= limit) return;
  if (Array.isArray(g) || Array.isArray(o)) {
    if (!Array.isArray(g) || !Array.isArray(o)) {
      diffs.push(`${p}: 类型不同 gold=${brief(g)} ours=${brief(o)}`);
      return;
    }
    if (g.length !== o.length) {
      diffs.push(`${p}: 长度 ${o.length} != 金标 ${g.length}`);
    }
    for (let i = 0; i < Math.min(g.length, o.length); i += 1) walk(g[i], o[i], `${p}/${i}`);
    return;
  }
  if (g && o && typeof g === "object" && typeof o === "object") {
    for (const key of Object.keys(g)) {
      if (!(key in o)) {
        diffs.push(`${p}/${key}: 缺失（金标 ${brief(g[key])}）`);
        continue;
      }
      walk(g[key], o[key], `${p}/${key}`);
    }
    for (const key of Object.keys(o)) {
      if (!(key in g)) diffs.push(`${p}/${key}: 多余 ${brief(o[key])}`);
    }
    return;
  }
  if (JSON.stringify(g) !== JSON.stringify(o)) {
    diffs.push(`${p}: ${brief(o)} != 金标 ${brief(g)}`);
  }
}

walk(golden, ours, "");
console.log(`case ${caseId}: ${diffs.length} 处差异`);
for (const line of diffs.slice(0, limit)) console.log(`  ${line}`);
