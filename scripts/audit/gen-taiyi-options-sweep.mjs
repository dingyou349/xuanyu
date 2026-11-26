#!/usr/bin/env node
/**
 * 太乙「选项扫描」金标生成器 —— 把「所有选项下都完全一致」变成机器保证。
 *
 * 与 `gen-taiyi-assembly-golden.mjs` 的区别（两份金标各管一段）：
 * - `taiyi-assembly-golden.json`：本地逐字移植引擎的装配结果，用于**离线降级路径**的诊断；
 * - 本文件：**参考端后端**（Python kintaiyi，19089）与**本端后端**（Rust，8090）在
 *   **整个选项空间**上的逐项比对 —— 参考端太乙页正是拿后端盘显示的
 *   （`TaiYiCalc.js::fetchTaiyiPan` → `normalizeBackendPan` → `palace16`），
 *   所以这条比对就是「两端算出来的结果一致」的直接证据。
 *
 * 关键：扫描会**断言两端逐字节相等**，不等就直接失败、不落盘 —— 不允许把
 * 「两端不一致」写成金标存下来（那等于把偏差固化成期望值）。
 *
 * 用法（两个后端都要在跑）：
 *   node scripts/audit/gen-taiyi-options-sweep.mjs \
 *     --rust http://127.0.0.1:8090 --reference http://127.0.0.1:19089
 *
 * 产出：web/tests/fixtures/taiyi-options-sweep-golden.json
 * 消费：web/tests/taiyi-options-sweep-parity.test.ts
 */

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const RUST = arg("rust", "http://127.0.0.1:8090");
const REFERENCE = arg("reference", "http://127.0.0.1:19089");
const OUT = arg("out", "web/tests/fixtures/taiyi-options-sweep-golden.json");

// ── 扫描空间 ──────────────────────────────────────────────────────────────
// 计类 0..4 × 积年法 0..3（style=5 是命法，单独按性别扫）；
// 两个时刻覆盖日界（12:00 常规 / 23:30 晚子时，换日开关只在此时刻生效）；
// 两个日期避免「单日巧合」。
const SITES = [
  { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4 },
  { date: "2003-11-28", time: "23:30:00", zone: "+08:00", latitude: 28.66, longitude: 121.43 },
];

const CASES = [];
for (const [si, site] of SITES.entries()) {
  for (const style of [0, 1, 2, 3, 4]) {
    for (const tn of [0, 1, 2, 3]) {
      CASES.push({ id: `s${si}-style${style}-tn${tn}-m`, site, style, tn, sex: 1 });
    }
  }
  // 命法（style=5）：性别影响命局顺逆，男女各扫一遍
  for (const sex of [1, 0]) {
    CASES.push({ id: `s${si}-life-${sex === 1 ? "m" : "f"}`, site, style: 5, tn: 0, sex });
  }
}

// ── 两端请求 ──────────────────────────────────────────────────────────────
const splitDateTime = (date, time) => {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return { year: y, month: m, day: d, hour: h, minute: mi };
};

/** 参考端后端（Python kintaiyi）—— 它读的是 year/month/day/hour/minute，不是 date/time。 */
async function fetchReference(c) {
  const dt = splitDateTime(c.site.date, c.site.time);
  const res = await fetch(`${REFERENCE}/taiyi/pan`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({
      ...dt,
      // 参考端 `_normalize_result` 的 dateStr/timeStr/realSunTime/jiedelta 是**从请求体回显**的
      // （`data.get("date")` 等），故必须一并带上，否则这两项恒为空串、比对必假失败。
      date: c.site.date,
      time: c.site.time,
      ad: 1,
      zone: c.site.zone,
      lon: c.site.longitude,
      lat: c.site.latitude,
      gpsLat: c.site.latitude,
      gpsLon: c.site.longitude,
      gender: c.sex === 1 ? "male" : "female",
      after23NewDay: 1,
      lateZiHourUseNextDay: 1,
      style: c.style,
      tn: c.tn,
      sex: c.sex === 1 ? "男" : "女",
      timeBasis: "direct",
      enableGameTheory: false,
      realSunTime: "",
      jiedelta: "",
    }),
  });
  if (!res.ok) throw new Error(`${c.id}: 参考端 HTTP ${res.status}`);
  const body = await res.json();
  if (body?.ResultCode !== 0) throw new Error(`${c.id}: 参考端 ResultCode=${body?.ResultCode} ${body?.Result}`);
  return body.Result;
}

/** 本端后端（Rust）：请求体形状必须与前端 buildTaiyiBackendRequest 一致。 */
async function fetchRust(c) {
  const res = await fetch(`${RUST}/api/v1/charts/calculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: "taiyi",
      name: c.id,
      params: {
        date: c.site.date,
        time: c.site.time,
        zone: c.site.zone,
        latitude: c.site.latitude,
        longitude: c.site.longitude,
        gender: c.sex === 1 ? "male" : "female",
        options: { style: c.style, tn: c.tn },
      },
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${c.id}: 本端 HTTP ${res.status} ${text.slice(0, 200)}`);
  return JSON.parse(text).result;
}

// ── 归一化：只比「算出来的结果」，不比序列化形状 ───────────────────────────
const palaceMap = (rows) =>
  (rows ?? [])
    .map((row) => ({ palace: row.palace, items: [...(row.items ?? [])].filter(Boolean) }))
    .sort((a, b) => String(a.palace).localeCompare(String(b.palace), "zh"));

const marksMap = (rows) =>
  Object.fromEntries(
    Object.entries(
      (rows ?? []).reduce((acc, m) => {
        if (m?.label) acc[m.label] = m.palace ?? "";
        return acc;
      }, {}),
    ).sort(([a], [b]) => String(a).localeCompare(String(b), "zh")),
  );

const json = (value) => JSON.stringify(value);

/** 会被后端直接透传、不参与「结果」判定的字段。 */
const IGNORED_TOP = new Set(["generatedAt", "calculatedAt", "coreVersion", "source", "requestId"]);

/** 结果一致性判定用的字段（两端都该有）。 */
function resultFingerprint(pan) {
  const flat = (obj, prefix = "") =>
    Object.entries(obj ?? {}).flatMap(([k, v]) => {
      if (IGNORED_TOP.has(k)) return [];
      if (v && typeof v === "object" && !Array.isArray(v)) return flat(v, `${prefix}${k}.`);
      if (Array.isArray(v)) return [[`${prefix}${k}`, json(v)]];
      return [[`${prefix}${k}`, v === undefined || v === null ? "" : String(v)]];
    });
  const out = {};
  for (const [k, v] of flat(pan)) {
    if (/^(palace16|palaceMarks|branch12|sections|snapshot|raw)/.test(k)) continue;
    out[k] = v;
  }
  return out;
}

async function main() {
  const cases = [];
  const mismatches = [];
  for (const c of CASES) {
    const refPan = await fetchReference(c);
    const rustPan = await fetchRust(c);

    const refPalace = palaceMap(refPan.palace16);
    const rustPalace = palaceMap(rustPan.palace16);
    const refMarks = marksMap(refPan.palaceMarks ?? refPan.marks);
    const rustMarks = marksMap(rustPan.palaceMarks ?? rustPan.marks);

    if (json(refPalace) !== json(rustPalace)) {
      mismatches.push({ id: c.id, field: "palace16", reference: refPalace, rust: rustPalace });
    }
    if (json(refMarks) !== json(rustMarks)) {
      mismatches.push({ id: c.id, field: "palaceMarks", reference: refMarks, rust: rustMarks });
    }
    const refFp = resultFingerprint(refPan);
    const rustFp = resultFingerprint(rustPan);
    for (const key of new Set([...Object.keys(refFp), ...Object.keys(rustFp)])) {
      if (refFp[key] !== rustFp[key]) {
        mismatches.push({ id: c.id, field: key, reference: refFp[key], rust: rustFp[key] });
      }
    }

    cases.push({
      id: c.id,
      request: {
        date: c.site.date,
        time: c.site.time,
        zone: c.site.zone,
        latitude: c.site.latitude,
        longitude: c.site.longitude,
        options: { style: c.style, tn: c.tn },
        sex: c.sex,
      },
      // 金标里同时留两端原值：离线用例可断言两者相等（防止有人只改一侧）。
      reference: { palace16: refPalace, palaceMarks: refMarks, kook: refPan.kook ?? null },
      rust: { palace16: rustPalace, palaceMarks: rustMarks, kook: rustPan.kook ?? null },
    });
    process.stdout.write(`[sweep] ${c.id} palace16=${refPalace.length}\n`);
  }

  if (mismatches.length) {
    console.error(`\n❌ 两端结果不一致 ${mismatches.length} 处，**不落盘**：`);
    for (const m of mismatches.slice(0, 12)) {
      console.error(`  ${m.id} · ${m.field}`);
      console.error(`    参考端 = ${json(m.reference).slice(0, 400)}`);
      console.error(`    本端   = ${json(m.rust).slice(0, 400)}`);
    }
    process.exit(1);
  }

  const payload = {
    schema: 1,
    generatedAt: new Date().toISOString(),
    verifiedEqual: true,
    sources: {
      reference: `${REFERENCE}/taiyi/pan`,
      rust: `${RUST}/api/v1/charts/calculate (kind=taiyi)`,
    },
    note:
      "太乙选项扫描金标：style 0..4 × tn 0..3 × 命法性别，两个时刻。生成时已断言两端 palace16/palaceMarks/标量字段逐项相等；不一致则本脚本失败且不落盘。",
    cases,
  };
  const { writeFile, mkdir } = await import("node:fs/promises");
  const path = await import("node:path");
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`\n✅ 两端在 ${cases.length} 个选项组合下逐项一致；written ${OUT}`);
}

main().catch((e) => {
  console.error("生成失败：", e.message);
  process.exit(1);
});
