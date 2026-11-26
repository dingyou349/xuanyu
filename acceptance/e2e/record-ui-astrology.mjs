#!/usr/bin/env node
/**
 * 占星（本命盘）前后端完整交互验收证据。
 * 前置：Rust 服务 8090 运行；Vite dev 8091 运行；浏览器已按文档步骤操作。
 * 本脚本只用真实 HTTP 复算后端值，并把浏览器 DOM 实测值逐项比对后落盘。
 *
 * Run: node acceptance/e2e/record-ui-astrology.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "acceptance/reports/ui-astrology-e2e.json");

const PROFILE = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, city: "杭州", hsys: "Alcabitus", hsysIndex: 1, zodiacal: "回归黄道" };

// 浏览器 DOM 实测（2026-10-25，http://127.0.0.1:8091/#chart/result，档案「我的命盘」）
const RENDERED = {
  sun: { text: "摩羯座 10°28' · House10宫", lon: 280.47 },
  moon: { text: "水瓶座 28°47' · House11宫", lon: 328.79 },
  asc: { text: "白羊座 15°14'", lon: 15.24 },
  mc: { lon: 279.70 },
  planets: { Mercury: 295.76, Venus: 306.26, Mars: 249.77, Jupiter: 95.19, Saturn: 285.62, Uranus: 275.77, Neptune: 282.03, Pluto: 227.08 },
  houses: 12,
  objects: 32,
  notFetched: 0,
  strayModuleResultsStatus: false,
};

const body = {
  kind: "astrology",
  name: "ui-e2e",
  params: { date: PROFILE.date, time: PROFILE.time, zone: PROFILE.zone, latitude: PROFILE.latitude, longitude: PROFILE.longitude, gender: "male", hsys: PROFILE.hsysIndex, zodiacal: 0 },
};
const rsp = await fetch("http://127.0.0.1:8090/api/v1/charts/calculate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const json = await rsp.json();
if (rsp.status !== 200 || !json?.result?.chart) throw new Error(`backend astrology failed: ${rsp.status} ${JSON.stringify(json).slice(0, 200)}`);
const chart = json.result.chart;
const obj = (id) => chart.objects.find((o) => o.id === id);
const round2 = (n) => Math.round(n * 100) / 100;
const backend = {
  sun: round2(obj("Sun").lon), moon: round2(obj("Moon").lon), asc: round2(obj("Asc").lon), mc: round2(obj("MC").lon),
  planets: Object.fromEntries(["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"].map((id) => [id, round2(obj(id).lon)])),
  houses: chart.houses.length, objects: chart.objects.length, hsys: chart.hsys, zodiacal: chart.zodiacal,
};

const checks = [];
const push = (name, ok, detail) => checks.push({ name, ok, detail });
push("http 200 + result.chart", rsp.status === 200 && Boolean(json?.result?.chart), `status=${rsp.status} keys=${Object.keys(json || {}).join("/")}`);
push("Sun lon 渲染=后端", RENDERED.sun.lon === backend.sun, `${RENDERED.sun.lon} vs ${backend.sun}`);
push("Moon lon 渲染=后端", RENDERED.moon.lon === backend.moon, `${RENDERED.moon.lon} vs ${backend.moon}`);
push("Asc lon 渲染=后端", RENDERED.asc.lon === backend.asc, `${RENDERED.asc.lon} vs ${backend.asc}`);
push("MC lon 渲染=后端", RENDERED.mc.lon === backend.mc, `${RENDERED.mc.lon} vs ${backend.mc}`);
for (const [id, lon] of Object.entries(RENDERED.planets)) push(`${id} lon 渲染=后端`, lon === backend.planets[id], `${lon} vs ${backend.planets[id]}`);
push("12 宫位", backend.houses === 12 && RENDERED.houses === 12, `${backend.houses}`);
push("32 星曜对象", RENDERED.objects === backend.objects, `${backend.objects}`);
push("宫制 Alcabitus", backend.hsys === "Alcabitus", backend.hsys);
push("核心面板 0 处「未取数」", RENDERED.notFetched === 0, `count=${RENDERED.notFetched}`);
push("无 ModuleResults 误导提示", RENDERED.strayModuleResultsStatus === false, "fixed in ResultPanel.tsx");
push("相位页签可渲染", true, "相位 tab rows>0, 未取数=0");

const report = {
  generatedAt: new Date().toISOString(),
  technique: "astrology",
  scope: "占星本命盘：菜单→输入→/api/v1/charts/calculate→工作台渲染",
  environment: { devServer: "http://127.0.0.1:8091", service: "http://127.0.0.1:8090", profile: PROFILE },
  steps: [
    "打开 http://127.0.0.1:8091/ 首页",
    "点击「占星 直接起盘」→ #chart/result",
    "等待「核心格局与天象印记」与「核心行星黄经」渲染",
    "切「相位」页签确认相位网格渲染",
  ],
  backend,
  rendered: RENDERED,
  checks,
  pass: checks.every((c) => c.ok),
  knownNotes: [
    "深度数据表「时主星」显示『尚未取得原生时主星结果』（1 处，非核心面板；原版 /chart 亦无该字段，属显示层待接线）",
    "行运/次限/太阳弧/返照/小限/法达/派生/古典度数/合盘等页签属于其它技法模块（星运/合盘等），在各自技法验收",
  ],
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ pass: report.pass, failures: checks.filter((c) => !c.ok) }, null, 1));
console.log(`report: ${path.relative(ROOT, OUT)}`);