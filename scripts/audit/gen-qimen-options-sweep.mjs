#!/usr/bin/env node
/**
 * 奇门「选项扫描」金标生成器 —— 把「后端可走的选项组合下两端一致」变成机器保证。
 *
 * 为什么需要它：奇门是**混合链路**（参考端 `DunJiaCalc.js::isQimenLocalRoute`）：
 *   · 时家(3)/综合(5) + 转盘 + 全缺省口径 → 走后端（参考端称之为「转盘字节护栏」）；
 *   · 年/月/日/刻/金函家、飞盘/混合、阴盘报数、七组本地专有口径任一非缺省 → 走本地引擎。
 * 所以「两端一致」分两半验证：
 *   ① 后端这半边：本文件（参考端 kinqimen 服务 19089 vs 本端 Rust 8090 逐字段比对）；
 *   ② 本地那半边：`DunJiaCalc.js` 与参考端逐函数比对（107 个函数逐字一致，
 *      见 docs/verification/2026-10-27-qimen-reference-parity.md）。
 *
 * 扫描会**断言两端逐字段相等**，不等就失败、不落盘 —— 不允许把「两端不一致」写成金标。
 *
 * 用法（两个后端都要在跑）：
 *   node scripts/audit/gen-qimen-options-sweep.mjs \
 *     --rust http://127.0.0.1:8090 --reference http://127.0.0.1:19089
 *
 * 产出：web/tests/fixtures/qimen-options-sweep-golden.json
 * 消费：web/tests/qimen-engine-contracts-unit.test.ts
 */

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const RUST = arg("rust", "http://127.0.0.1:8090");
const REFERENCE = arg("reference", "http://127.0.0.1:19089");
const OUT = arg("out", "web/tests/fixtures/qimen-options-sweep-golden.json");

const SITES = [
  { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4 },
  // 23:30 档：after23NewDay / lateZiHourUseNextDay 只有此时刻才影响四柱
  { date: "2003-11-28", time: "23:30:00", zone: "+08:00", latitude: 28.66, longitude: 121.43 },
];

const CASES = [];
for (const [si, site] of SITES.entries()) {
  for (const qimenMode of ["hour", "overall"]) {
    for (const qijuMethod of ["zhirun", "chaibu", "maoshan", "wurun"]) {
      for (const after23NewDay of [1, 0]) {
        for (const lateZiHourUseNextDay of [1, 0]) {
          CASES.push({
            id: `s${si}-${qimenMode}-${qijuMethod}-a${after23NewDay}-l${lateZiHourUseNextDay}`,
            site,
            qimenMode,
            qijuMethod,
            after23NewDay,
            lateZiHourUseNextDay,
          });
        }
      }
    }
  }
}

const splitDateTime = (date, time) => {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi, s] = time.split(":").map(Number);
  return { year: y, month: m, day: d, hour: h, minute: mi, second: s || 0 };
};

/** 参考端后端（kinqimen 服务）：读 year/month/day/hour/minute（+ date/time 供回显）。 */
async function fetchReference(c) {
  const dt = splitDateTime(c.site.date, c.site.time);
  const res = await fetch(`${REFERENCE}/qimen/pan`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({
      ...dt,
      // `dateStr/timeStr` 由参考端**从请求体回显**（data.get("date")/data.get("time")），
      // 故必须一并带上，否则这两项恒为空串、比对必假失败。
      date: c.site.date,
      time: c.site.time,
      dateStr: c.site.date,
      timeStr: c.site.time,
      zone: c.site.zone,
      qimenMode: c.qimenMode,
      qijuMethod: c.qijuMethod,
      // 旧字段 option：qijuMethod 优先，这里只为形状完整（置闰=2，其余=1）
      option: c.qijuMethod === "zhirun" ? 2 : 1,
      school: "转盘",
      realSunTime: "",
      jiedelta: "",
      after23NewDay: c.after23NewDay,
      lateZiHourUseNextDay: c.lateZiHourUseNextDay,
    }),
  });
  if (!res.ok) throw new Error(`${c.id}: 参考端 HTTP ${res.status}`);
  const body = await res.json();
  if (body?.ResultCode !== 0) throw new Error(`${c.id}: 参考端 ResultCode=${body?.ResultCode} ${body?.Result}`);
  return body.Result;
}

/** 本端后端（Rust）：请求体形状必须与前端 buildBackendQimenParams 一致。 */
async function fetchRust(c) {
  const res = await fetch(`${RUST}/api/v1/charts/calculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: "qimen",
      name: c.id,
      params: {
        date: c.site.date,
        time: c.site.time,
        zone: c.site.zone,
        latitude: c.site.latitude,
        longitude: c.site.longitude,
        gender: "male",
        options: {
          qimenMode: c.qimenMode,
          qijuMethod: c.qijuMethod,
          school: "转盘",
          after23NewDay: c.after23NewDay === 1,
          lateZiHourUseNextDay: c.lateZiHourUseNextDay === 1,
        },
      },
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${c.id}: 本端 HTTP ${res.status} ${text.slice(0, 200)}`);
  return JSON.parse(text).result;
}

/** 展平成 键路径 → 值，用于逐字段比对（数组整体比较，避免下标漂移掩盖差异）。 */
const flatten = (obj, prefix = "") =>
  Object.entries(obj ?? {}).flatMap(([k, v]) => {
    if (v && typeof v === "object" && !Array.isArray(v)) return flatten(v, `${prefix}${k}.`);
    if (Array.isArray(v)) return [[`${prefix}${k}`, JSON.stringify(v)]];
    return [[`${prefix}${k}`, v === undefined || v === null ? "" : String(v)]];
  });

const json = (v) => JSON.stringify(v);

async function main() {
  const cases = [];
  const mismatches = [];
  for (const c of CASES) {
    const refPan = await fetchReference(c);
    const rustPan = await fetchRust(c);
    const A = Object.fromEntries(flatten(refPan));
    const B = Object.fromEntries(flatten(rustPan));
    for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
      if (A[key] !== B[key]) mismatches.push({ id: c.id, field: key, reference: A[key], rust: B[key] });
    }
    cases.push({
      id: c.id,
      request: {
        date: c.site.date,
        time: c.site.time,
        zone: c.site.zone,
        latitude: c.site.latitude,
        longitude: c.site.longitude,
        options: {
          qimenMode: c.qimenMode,
          qijuMethod: c.qijuMethod,
          school: "转盘",
          after23NewDay: c.after23NewDay,
          lateZiHourUseNextDay: c.lateZiHourUseNextDay,
        },
      },
      // 只留界面实际显示的 `selected`（九宫/干支/值符值使/三盘…）——
      // 比对本身在生成时已逐字段做过（含 raw/allRaw），金标只需够离线复现展示层。
      reference: { mode: refPan.mode, modeLabel: refPan.modeLabel, qijuMethod: refPan.qijuMethod, school: refPan.school, selected: refPan.selected },
      rust: { mode: rustPan.mode, modeLabel: rustPan.modeLabel, qijuMethod: rustPan.qijuMethod, school: rustPan.school, selected: rustPan.selected },
    });
    process.stdout.write(`[sweep] ${c.id} mode=${refPan.mode}\n`);
  }

  if (mismatches.length) {
    console.error(`\n❌ 两端结果不一致 ${mismatches.length} 处，**不落盘**：`);
    for (const m of mismatches.slice(0, 15)) {
      console.error(`  ${m.id} · ${m.field}`);
      console.error(`    参考端 = ${json(m.reference).slice(0, 300)}`);
      console.error(`    本端   = ${json(m.rust).slice(0, 300)}`);
    }
    process.exit(1);
  }

  const payload = {
    schema: 1,
    generatedAt: new Date().toISOString(),
    verifiedEqual: true,
    sources: {
      reference: `${REFERENCE}/qimen/pan`,
      rust: `${RUST}/api/v1/charts/calculate (kind=qimen)`,
    },
    note:
      "奇门后端选项扫描金标：时家/综合 × 置闰/拆补/茅山/无闰 × 日界两开关 × 两个时刻。生成时已断言两端逐字段相等；不一致则本脚本失败且不落盘。",
    cases,
  };
  const { writeFile, mkdir } = await import("node:fs/promises");
  const path = await import("node:path");
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`\n✅ 两端在 ${cases.length} 个选项组合下逐字段一致；written ${OUT}`);
}

main().catch((e) => {
  console.error("生成失败：", e.message);
  process.exit(1);
});
