#!/usr/bin/env node
/**
 * 生成「太乙前端装配」金标（需要本机 Rust 核心在线）。
 *
 * 为什么单独录这份金标：`palace16` / `marks` / `branch12` 是**前端装配结果**
 * （`platform/taiyi/TaiYiCore.js` 的 buildPalaceMarks），金标套件比的是后端响应，
 * 覆盖不到前端装配。曾因此漏掉一个真实缺陷：marks 清单漏登记「定大/定参」，
 * 导致十六宫的卯、午两宫缺神，而金标全绿。
 *
 * 用法：
 *   node scripts/audit/gen-taiyi-assembly-golden.mjs            # 需要 8090 在跑
 *   node scripts/audit/gen-taiyi-assembly-golden.mjs --api http://127.0.0.1:8090
 *
 * 产出：web/tests/fixtures/taiyi-assembly-golden.json
 * 消费：web/tests/taiyi-source-contracts-unit.test.ts（离线比对本地引擎）
 */
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const argv = process.argv.slice(2);
const apiArg = argv.indexOf("--api");
const API = (apiArg >= 0 ? argv[apiArg + 1] : null) || "http://127.0.0.1:8090";
const OUT = path.resolve("web/tests/fixtures/taiyi-assembly-golden.json");

/**
 * 覆盖不同配置：日期/时刻、性别、积年法(tn)。
 *
 * ⚠️ 本文件录的是**本地逐字移植引擎**的装配结果，用于刻画「离线降级路径」。
 * 它是降级兜底、不是一致性真值：实测本地引擎与后端在 style=4（分计）/ style=5（命法）
 * 下装配结果不同（见 `tests/taiyi-source-contracts-unit.test.ts` 的已知差异台账）。
 * 「所有选项下两端一致」的机器保证由 `gen-taiyi-options-sweep.mjs` +
 * `tests/taiyi-options-sweep-parity.test.ts` 承担 —— 那份直接对**参考端后端**与
 * **本端 Rust 后端**逐项比对，不经过本地引擎。
 *
 * 故此处只录默认计类（style=3）与默认/邻档积年法，范围刻意收窄：把已知会分歧的
 * style 也录进来、再靠归一化「修好」，等于用放宽比较器掩盖真实差异。
 */
const CASES = [
  { id: "b01", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male" } },
  { id: "b02", params: { date: "2003-11-28", time: "16:30:00", zone: "+08:00", latitude: 28.66, longitude: 121.43, gender: "female" } },
  { id: "b03", params: { date: "2026-10-27", time: "01:34:22", zone: "+08:00", latitude: 30.0, longitude: 120.0, gender: "male" } },
  { id: "b04", params: { date: "1985-06-15", time: "08:05:00", zone: "+09:00", latitude: 35.68, longitude: 139.69, gender: "female" } },
  { id: "b05", params: { date: "1999-12-31", time: "23:50:00", zone: "+08:00", latitude: 23.13, longitude: 113.26, gender: "male", options: { tn: 1 } } },
  { id: "b06", params: { date: "1970-03-03", time: "06:00:00", zone: "-05:00", latitude: 40.71, longitude: -74.0, gender: "female", options: { tn: 2 } } },
];

async function fetchCase(c) {
  const res = await fetch(`${API}/api/v1/charts/calculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "taiyi", name: c.id, params: c.params }),
  });
  if (!res.ok) throw new Error(`${c.id}: HTTP ${res.status}`);
  const data = await res.json();
  const r = data?.result ?? data;
  const p16 = Array.isArray(r?.palace16) ? r.palace16 : null;
  if (!p16) throw new Error(`${c.id}: 后端未返回 palace16（核心是否在线？）`);
  return {
    id: c.id,
    params: c.params,
    palace16: p16.map((x) => ({ palace: x.palace, items: x.items ?? [] })),
    branch12: (r?.branch12 ?? []).map((x) => ({ branch: x.branch, items: x.items ?? [] })),
    // marks 只比对「标签→宫」映射，顺序无关
    marks: Object.fromEntries(
      Object.entries(
        (r?.palaceMarks ?? r?.marks ?? []).reduce((acc, m) => {
          if (m?.label) acc[m.label] = m.palace ?? "";
          return acc;
        }, {}),
      ).sort(([a], [b]) => String(a).localeCompare(String(b), "zh")),
    ),
  };
}

async function main() {
  const cases = [];
  for (const c of CASES) {
    cases.push(await fetchCase(c));
    console.log(`[gen] ${c.id} palace16=${cases[cases.length - 1].palace16.length}`);
  }
  const payload = {
    schema: 1,
    generatedAt: new Date().toISOString(),
    source: `${API}/api/v1/charts/calculate (kind=taiyi)`,
    note: "太乙前端装配金标：palace16/marks/branch12。由后端核心录制，离线比对本地 TS 引擎。",
    cases,
  };
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`written ${OUT}（${cases.length} 例）`);
}

main().catch((e) => {
  console.error("生成失败：", e.message);
  process.exit(1);
});
