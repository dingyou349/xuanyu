import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { calculateChartNative, isTauri } from "../../platform/tauriBridge";
import { fetchFailed, notFetched } from "../degradeCopy";
import {
  buildChartAspectLines,
  buildChartObjectLines,
  buildDiceSnapshotText,
  castDice,
  predictDiceNative,
} from "../../platform/dice/index";
import { msg } from "../../platform/dice/diceCore.js";
import * as AstroText from "../../renderers/astroClassical/astroText.js";
import { buildMeaningTipByCategory } from "../../renderers/astroClassical/astroMeaningData.js";

/**
 * 骰子占（卜·其他 / 骰子）移动端面板。
 *
 * 投掷 = vendored 原版 DiceMain.genParams 抽签段逐字现算（行星 / 星座 / 宫位三元组；随机源可注入，
 * 日常投掷按骰面等概率取系统随机数，旧序列金标见 tests/dice-original-source-parity.test.ts）；
 * 释义 = 原版 AstroMeaningData 真实词条（行星 / 星座 / 宫位）；快照 = 原版 buildDiceSnapshotText 逐字文本。
 *
 * 【两盘取数（双通道）】
 *   · 天象盘 = 该起盘时地的真实星盘：Tauri 走 `calculate_chart(astrology)`（Swiss Ephemeris 真算）；
 *     浏览器走同源 `POST /api/v1/predict/dice` 的本命 `chart`（Rust dice_chart 在计算 chart 前移除
 *     planet/sign/house，故 chart 与掷骰无关）。未投掷时用固定探针三要素通过原版入参校验，
 *     **只消费 chart，探针响应的 diceChart 一律丢弃**。随后按随包的 `buildChartObjectLines` /
 *     `buildChartAspectLines`（原版 DiceMain 同一对函数）组装为原版 dice 盘面结构（宫位 → 星体 → 度/座/分/逆行）。
 *     背景盘面按完整星集绘制（diceCore 的 [Q-145/T-52]：tradition 只决定「掷出的那颗星」的抽取池，
 *     后端 PerChart 不读该键），故取数固定 tradition:0。
 *   · 骰子盘 = 原版 `/predict/dice` 的 `predict.getDiceChart(planet, sign, house)`：把掷出星移到掷出星座、
 *     按宫内位移 delta 重定位四轴与十二宫、只保留与掷出星成相的星并重建整盘。投掷后走本机 Rust
 *     `horosa_western::dice_chart`（浏览器 `POST /api/v1/predict/dice`，Tauri 走同一实现的
 *     `universal_backend_rpc("predict/dice")`），返回真实 `diceChart`；宿主已携带真实 diceChart 时作为回退。
 *   · 缺起盘时刻/时区/经纬度、端点未返回可校验结构 → 显式「未取数」；请求或引擎算失败 → 「取数失败：<后端真实原因>」。绝不本地近似、不画近似盘。
 */
export interface DicePanelProps {
  chart?: any;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lat?: string;
  lon?: string;
  /** 回放旧版随机序列。 */
  random?: () => number;
}

const TEXT = {
  section: { padding: 12, borderRadius: 12, border: "1px solid var(--xq-separator,rgba(128,128,128,.22))", background: "var(--xq-secondary-system-background,rgba(80,80,110,.08))", marginBottom: 10 } as const,
  head: { margin: "0 0 6px", fontSize: 14 } as const,
  note: { fontSize: 12, lineHeight: 1.6, color: "var(--xq-secondary-label,rgba(100,100,110,.95))" } as const,
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 } as const,
  field: { display: "grid", gap: 4, fontSize: 12.5 } as const,
  line: { fontSize: 12.5, lineHeight: 1.7, margin: "2px 0" } as const,
  cell: { padding: "3px 6px", borderTop: "1px dashed rgba(148,163,184,.28)", fontSize: 11.5 } as const,
  table: { width: "100%", borderCollapse: "collapse" as const, fontSize: 11.5 },
};

const TRADITION_OPTIONS = [
  { value: 1, label: "掷星不含三王星（传统七政 + 交点 / 虚点）" },
  { value: 0, label: "掷星含三王星（完整星集）" },
];

/**
 * 浏览器天象盘探针：未投掷时没有用户三元组，但原版 /predict/dice 的入参校验要求
 * planet/sign/house。固定探针只用于通过校验；后端在计算本命 chart 前会移除这三个键，
 * 因此返回的 chart 是该起盘时地的真实本命盘，与探针无关。diceChart 一律丢弃不展示。
 */
const SKY_PROBE = { planet: "Sun", sign: "Aries", house: 0 } as const;

const DATE_RE = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/;
const TIME_RE = /^\d{1,2}:\d{2}(:\d{2})?$/;

function text(v: unknown): string {
  return typeof v === "string" && v.length ? v : "未取数";
}

function valueText(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

function normalizeDate(v?: string): string | null {
  const s = (v || "").trim();
  return DATE_RE.test(s) ? s.replace(/-/g, "/") : null;
}

function normalizeTime(v?: string): string | null {
  const s = (v || "").trim();
  if (!TIME_RE.test(s)) return null;
  return s.length === 5 ? `${s}:00` : s;
}

function asRecord(value: unknown): Record<string, any> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, any>) : null;
}

/**
 * 原生天象盘结果的结构校验：`chart.objects` / 12 宫 / 每个行星的 `house`+`signlon`+`sign` 缺任一即判为未取数。
 * 只有通过校验的返回才允许组装盘面——绝不以残缺结构或近似盘冒充原版骰子盘面。
 */
export function diceSkyChartOf(payload: unknown): { result: any | null; reason: string } {
  const root = asRecord(payload);
  if (!root) return { result: null, reason: "排盘服务未返回结果" };
  const result = asRecord(root.result) || root;
  const chart = result ? asRecord(result.chart) : null;
  if (!chart) return { result: null, reason: "返回结构不含 chart" };
  const objects = Array.isArray(chart.objects) ? (chart.objects as any[]) : null;
  const houses = Array.isArray(chart.houses) ? (chart.houses as any[]) : null;
  if (!objects || !objects.length) return { result: null, reason: "chart.objects 缺失或为空" };
  if (!houses || houses.length !== 12) return { result: null, reason: "chart.houses 不是 12 宫" };
  for (let index = 0; index < houses.length; index += 1) {
    const house = asRecord(houses[index]);
    if (!house || typeof house.id !== "string" || !house.id) return { result: null, reason: `第 ${index + 1} 宫缺 id` };
    if (!Number.isFinite(Number(house.lon))) return { result: null, reason: `第 ${index + 1} 宫缺真实宫始黄经` };
  }
  for (const raw of objects) {
    const object = asRecord(raw);
    if (!object || typeof object.id !== "string" || !object.id) return { result: null, reason: "星体缺 id" };
    if (object.type !== "Planet") continue;
    if (typeof object.house !== "string" || !/^House\d+$/.test(object.house)) {
      return { result: null, reason: `${object.id} 缺宫位（house）` };
    }
    if (!Number.isFinite(Number(object.signlon))) return { result: null, reason: `${object.id} 缺宫内度（signlon）` };
    if (typeof object.sign !== "string" || !object.sign) return { result: null, reason: `${object.id} 缺星座（sign）` };
  }
  return { result, reason: "" };
}

/**
 * `/predict/dice` 响应校验：`diceChart` 与 `chart` 都必须通过真实盘结构校验，
 * 且回显的 planet/sign/house 必须与本地投掷三元组一致。任一不满足即未取数。
 */
export function diceResponseOf(
  payload: unknown,
  cast?: { planet: string; sign: string; house: number } | null,
): { result: any | null; reason: string } {
  const root = asRecord(payload);
  if (!root) return { result: null, reason: "骰子盘暂未返回结果" };
  const diceChart = root.diceChart;
  if (!asRecord(diceChart)) return { result: null, reason: "返回结构不含 diceChart" };
  const checkedDice = diceSkyChartOf(diceChart);
  if (!checkedDice.result) return { result: null, reason: `diceChart 不可用：${checkedDice.reason}` };
  const checkedSky = diceSkyChartOf(root.chart);
  if (!checkedSky.result) return { result: null, reason: `chart 不可用：${checkedSky.reason}` };
  if (cast) {
    if (root.planet !== cast.planet || root.sign !== cast.sign || Number(root.house) !== cast.house) {
      return { result: null, reason: "返回的掷出三元组与本地投掷不一致" };
    }
  }
  return { result: root, reason: "" };
}

/**
 * 线上形状适配（不改任何数值）：Rust `calculate_chart` 把相位表放在 `result.aspects`（与 `chart` 同级），
 * 而随包原版 `buildChartAspectLines`（原版 DiceMain 同源）读的是 `chart.aspects.normalAsp`。
 * 此处只把真实的 `result.aspects` 挂进 `chart.aspects`，让原版函数读到同一份真实相位表——
 * 不重算、不补值；缺 `aspects` 时原样返回（原版函数即产不出相位段）。
 */
export function withChartAspects(result: any): any {
  const root = asRecord(result);
  const chart = root ? asRecord(root.chart) : null;
  if (!root || !chart) return result;
  if (chart.aspects) return result;
  const aspects = asRecord(root.aspects);
  if (!aspects) return result;
  return { ...root, chart: { ...chart, aspects } };
}

/** 把随包 `buildChartObjectLines` / `buildChartAspectLines` 产出的原版行文本渲染为表格（不重算、不改写）。 */
function OriginalLinesTable({ lines, label }: { lines: string[]; label: string }) {
  if (!Array.isArray(lines) || lines.length < 3) return null;
  const cells = lines.map((line) => line.split("|").slice(1, -1).map((c) => c.trim()));
  const head = cells[0] || [];
  const body = cells.slice(2);
  return (
    
      <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto", marginTop: 4 }}} aria-label={label} >
        <thead>
          <tr>{head.map((c, i) => <th key={i} style={{ ...TEXT.cell, opacity: 0.7, textAlign: "left" }}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {body.map((row, i) => (
            <tr key={i}>{row.map((c, j) => <td key={j} style={TEXT.cell}>{c}</td>)}</tr>
          ))}
        </tbody>
      </SharedTable>
    
  );
}

export function DicePanel({ chart, dateStr, timeStr, zone, lat, lon, random }: DicePanelProps) {
  const [questionText, setQuestionText] = useState("");
  const [tradition, setTradition] = useState(1);
  const [latText, setLatText] = useState(valueText(lat));
  const [lonText, setLonText] = useState(valueText(lon));
  const [cast, setCast] = useState<{ planet: string; sign: string; house: number } | null>(null);
  // 天象盘三态：{result,error,pending,source} 显式，缺一即「未取数」。
  // source 记录真实取数通道：Tauri calculate_chart / 浏览器 /predict/dice 的 chart。
  const [sky, setSky] = useState<{
    result: any | null; error: string | null; pending: boolean;
    source: "calculate_chart" | "predict_dice" | null;
  }>({
    result: null, error: null, pending: false, source: null,
  });
  // 骰子盘（原版 /predict/dice 重定位盘）三态：只在投掷后取数。
  const [dice, setDice] = useState<{ result: any | null; error: string | null; pending: boolean }>({
    result: null, error: null, pending: false,
  });

  useEffect(() => { setLatText(valueText(lat)); }, [lat]);
  useEffect(() => { setLonText(valueText(lon)); }, [lon]);

  // 骰子盘真值仅可能来自宿主携带的原版 `/predict/dice` 响应（diceChart）；本机不自造该盘。
  const hostDiceChart = useMemo(() => {
    const host = chart && typeof chart === "object" ? asRecord((chart as any).diceChart) : null;
    if (!host) return null;
    const checked = diceSkyChartOf(host);
    return checked.result;
  }, [chart]);

  const missingInputs = useMemo(() => {
    const missing: string[] = [];
    if (!normalizeDate(dateStr)) missing.push("起盘日期（YYYY-MM-DD）");
    if (!normalizeTime(timeStr)) missing.push("起盘时刻（HH:MM:SS）");
    if (!(zone || "").trim()) missing.push("时区");
    if (!latText.trim()) missing.push("纬度");
    if (!lonText.trim()) missing.push("经度");
    return missing;
  }, [dateStr, timeStr, zone, latText, lonText]);

  useEffect(() => {
    setSky({ result: null, error: null, pending: false, source: null });
    if (missingInputs.length) return undefined;
    // 桌面：进程内 calculate_chart(astrology) 真算。浏览器由下方 /predict/dice 探针 effect 取真实 chart。
    if (!isTauri()) return undefined;
    const date = normalizeDate(dateStr);
    const time = normalizeTime(timeStr);
    if (!date || !time) return undefined;
    let gone = false;
    setSky({ result: null, error: null, pending: true, source: "calculate_chart" });
    const hostHsys = chart && typeof chart === "object" ? (chart as any)?.params?.hsys : undefined;
    calculateChartNative<any>({
      kind: "astrology",
      name: "骰子天象盘",
      params: {
        date,
        time,
        zone: (zone || "").trim(),
        lat: latText.trim(),
        lon: lonText.trim(),
        hsys: typeof hostHsys === "number" ? hostHsys : 0,
        // 背景盘面恒按完整星集（原版 PerChart 不读 tradition；见 diceCore [Q-145/T-52]）
        tradition: 0,
      },
    })
      .then((response) => {
        if (gone) return;
        const checked = diceSkyChartOf(response);
        if (checked.result) setSky({ result: checked.result, error: null, pending: false, source: "calculate_chart" });
        else setSky({ result: null, error: `天象盘返回结构不可用：${checked.reason}（不画近似盘）`, pending: false, source: null });
      })
      .catch((reason) => {
        if (gone) return;
        setSky({ result: null, error: reason instanceof Error ? reason.message : String(reason), pending: false, source: null });
      });
    return () => { gone = true; };
  }, [dateStr, timeStr, zone, latText, lonText, missingInputs.length, chart]);

  // 浏览器：/predict/dice 的 chart 就是该起盘时地的真实本命盘（Rust 在计算前移除
  // planet/sign/house，故 chart 与掷骰无关）。未投掷时没有用户三元组，但原版端点要求
  // 三要素入参；这里只用一个固定探针满足入参校验，**只消费 chart，diceChart 一律丢弃**。
  // 投掷后由下方真实三元组请求同时返回 chart 与 diceChart，这里不再重复取数。
  useEffect(() => {
    if (isTauri()) return undefined;
    if (cast) {
      // 真实投掷后的 /predict/dice 响应是两盘唯一真值来源，避免重复请求。
      setSky({ result: null, error: null, pending: false, source: null });
      return undefined;
    }
    setSky({ result: null, error: null, pending: false, source: null });
    if (missingInputs.length) return undefined;
    const date = normalizeDate(dateStr);
    const time = normalizeTime(timeStr);
    if (!date || !time) return undefined;
    let gone = false;
    setSky({ result: null, error: null, pending: true, source: "predict_dice" });
    const hostHsys = chart && typeof chart === "object" ? (chart as any)?.params?.hsys : undefined;
    const hostZodiacal = chart && typeof chart === "object" ? (chart as any)?.params?.zodiacal : undefined;
    const zodiacal = hostZodiacal === "Sidereal" || Number(hostZodiacal) === 1 ? 1 : 0;
    predictDiceNative<any>({
      date,
      time,
      zone: (zone || "").trim(),
      lat: latText.trim(),
      lon: lonText.trim(),
      hsys: typeof hostHsys === "number" ? hostHsys : 0,
      zodiacal,
      planet: SKY_PROBE.planet,
      sign: SKY_PROBE.sign,
      house: SKY_PROBE.house,
      tradition: 0,
      ad: 1,
    })
      .then((response) => {
        if (gone) return;
        const checked = diceSkyChartOf(response?.chart);
        if (checked.result) setSky({ result: checked.result, error: null, pending: false, source: "predict_dice" });
        else setSky({ result: null, error: `/predict/dice 返回的本命 chart 不可用：${checked.reason}（不画近似盘）`, pending: false, source: null });
      })
      .catch((reason) => {
        if (gone) return;
        setSky({ result: null, error: reason instanceof Error ? reason.message : String(reason), pending: false, source: null });
      });
    return () => { gone = true; };
  }, [cast, dateStr, timeStr, zone, latText, lonText, missingInputs.length, chart]);

  // 投掷后取原版 /predict/dice 重定位盘。浏览器走同源 HTTP，Tauri 走进程内同实现端点。
  useEffect(() => {
    setDice({ result: null, error: null, pending: false });
    if (!cast) return undefined;
    if (missingInputs.length) return undefined;
    const date = normalizeDate(dateStr);
    const time = normalizeTime(timeStr);
    if (!date || !time) return undefined;
    let gone = false;
    setDice({ result: null, error: null, pending: true });
    const hostHsys = chart && typeof chart === "object" ? (chart as any)?.params?.hsys : undefined;
    const hostZodiacal = chart && typeof chart === "object" ? (chart as any)?.params?.zodiacal : undefined;
    const zodiacal = hostZodiacal === "Sidereal" || Number(hostZodiacal) === 1 ? 1 : 0;
    predictDiceNative<any>({
      date,
      time,
      zone: (zone || "").trim(),
      lat: latText.trim(),
      lon: lonText.trim(),
      hsys: typeof hostHsys === "number" ? hostHsys : 0,
      zodiacal,
      planet: cast.planet,
      sign: cast.sign,
      house: cast.house,
      tradition,
      ad: 1,
    })
      .then((response) => {
        if (gone) return;
        const checked = diceResponseOf(response, cast);
        if (checked.result) setDice({ result: checked.result, error: null, pending: false });
        else setDice({ result: null, error: `/predict/dice 返回结构不可用：${checked.reason}（不画近似盘）`, pending: false });
      })
      .catch((reason) => {
        if (gone) return;
        setDice({ result: null, error: reason instanceof Error ? reason.message : String(reason), pending: false });
      });
    return () => { gone = true; };
  }, [cast, dateStr, timeStr, zone, latText, lonText, missingInputs.length, chart, tradition]);

  const roll = () => {
    try { setCast(castDice(tradition, random)); }
    catch (cause) { setDice(prev => ({ ...prev, pending: false, error: cause instanceof Error ? cause.message : String(cause) })); }
  };

  const params = useMemo(() => ({
    date: text(dateStr), time: text(timeStr), zone: text(zone),
    lon: lonText.trim() === "" ? "未取数" : lonText.trim(),
    lat: latText.trim() === "" ? "未取数" : latText.trim(),
    tradition,
  }), [dateStr, timeStr, zone, latText, lonText, tradition]);

  // 投掷后 /predict/dice 同时返回真实本命盘，可作为非原生环境的天象盘真值。
  const endpointSkyChart = useMemo(
    () => (dice.result ? diceSkyChartOf(dice.result.chart).result : null),
    [dice.result],
  );
  const skyChart = sky.result || endpointSkyChart;
  const skyPanelChart = useMemo(() => (skyChart ? withChartAspects(skyChart) : null), [skyChart]);
  const skyObjectLines = useMemo(() => (skyPanelChart ? buildChartObjectLines(skyPanelChart) : []), [skyPanelChart]);
  const skyAspectLines = useMemo(() => (skyPanelChart ? buildChartAspectLines(skyPanelChart) : []), [skyPanelChart]);

  const fetchedDiceChart = useMemo(
    () => (dice.result ? diceSkyChartOf(dice.result.diceChart).result : null),
    [dice.result],
  );
  const diceChart = fetchedDiceChart || hostDiceChart;
  const dicePanelChart = useMemo(() => (diceChart ? withChartAspects(diceChart) : null), [diceChart]);
  const diceObjectLines = useMemo(() => (dicePanelChart ? buildChartObjectLines(dicePanelChart) : []), [dicePanelChart]);
  const diceAspectLines = useMemo(() => (dicePanelChart ? buildChartAspectLines(dicePanelChart) : []), [dicePanelChart]);

  // 天象盘来源标注：Tauri = calculate_chart；浏览器/回退 = /predict/dice 的本命 chart。
  const skySourceLabel = sky.result
    ? (sky.source === "calculate_chart" ? "本次起盘星盘" : "骰子盘附带的本命盘")
    : "骰子盘附带的本命盘";

  const skyStatus = useMemo(() => {
    if (skyChart) return "";
    if (sky.error) {
      // 结构不可用 = 端点没给出可校验数据 →「未取数」；请求/引擎失败 →「取数失败：<后端原文>」。
      return /返回结构不可用|本命 chart 不可用/.test(sky.error)
        ? notFetched(`天象盘——${sky.error}`)
        : fetchFailed(`天象盘——${sky.error}`);
    }
    if (missingInputs.length) return `未取数：缺 ${missingInputs.join("、")}（不臆造起盘时地）`;
    if (sky.pending || (!isTauri() && cast && dice.pending)) {
      return "天象盘取数中…";
    }
    if (!isTauri() && cast && dice.error) {
      return fetchFailed(`骰子盘：${dice.error}`);
    }
    if (!isTauri()) return "未取数：暂未取到可用的本命盘";
    return "未取数：盘面数据不完整";
  }, [skyChart, sky.error, sky.pending, missingInputs, cast, dice.error, dice.pending]);

  const diceStatus = useMemo(() => {
    if (dice.error) return fetchFailed(dice.error);
    if (!cast) return "未投掷：投掷后生成骰子盘";
    if (missingInputs.length) return `未取数：缺 ${missingInputs.join("、")}（不臆造起盘时地）`;
    if (dice.pending) return "取数中…";
    if (!diceChart) return notFetched("暂未取到骰子盘");
    return "来源：骰子盘按本次投掷实算";
  }, [dice.error, dice.pending, diceChart, cast, missingInputs]);

  useEffect(() => {
    if (!cast) return undefined;
    // 持久化模块快照（原版 DiceMain.saveModuleAISnapshotLazy('otherbu', …)）。
    // 骰子投掷为随机结果、不可复算 —— 故只保存**当次真实结果**的正文，并在 meta 标记不可复算。
    const skySource = skySourceLabel;
    const diceSource = dicePanelChart
      ? "[骰子盘] 来源：本次投掷实算。"
      : hostDiceChart
        ? "[骰子盘] 来源：本次投掷结果。"
        : `骰子盘未取数：${diceStatus}`;
    const moduleText = [
      buildDiceSnapshotText(
        params,
        { planet: cast.planet, sign: cast.sign, house: cast.house, diceChart: dicePanelChart || null, chart: skyPanelChart || null },
        questionText,
      ),
      "",
      diceSource,
      skyChart
        ? `[天象盘] 来源：${skySource}（真实星历真算），起盘 ${params.date} ${params.time} 时区 ${params.zone}。`
        : `天象盘未取数：${skyStatus}`,
      "[不可复算] 本快照保存当次真实掷出的行星、星座和宫位。",
    ].join("\n");
    saveMiscSnapshot("otherbu", moduleText, {
      tab: "cast",
      planet: cast.planet,
      sign: cast.sign,
      house: cast.house,
      reproducible: false,
      builder: "buildDiceSnapshotText",
    });
    return registerAiSnapshot("dice.cast", () => {
      // 正文 = 原版 buildDiceSnapshotText 逐字现算（两盘有真值即写入其宫位/星体/相位段）
      const core = buildDiceSnapshotText(
        params,
        { planet: cast.planet, sign: cast.sign, house: cast.house, diceChart: dicePanelChart || null, chart: skyPanelChart || null },
        questionText,
      );
      const lines = [core, ""];
      lines.push(diceSource);
      if (skyChart) {
        lines.push(`[天象盘] 来源：${skySource}（真实星历真算），起盘 ${params.date} ${params.time} 时区 ${params.zone}。`);
      } else {
        lines.push(`天象盘未取数：${skyStatus}`);
      }
      return { id: "dice.cast", title: "骰子占·投掷", text: lines.join("\n") };
    });
  }, [cast, params, questionText, skyChart, skyPanelChart, skyStatus, skySourceLabel, dicePanelChart, diceStatus, hostDiceChart]);

  const meaning = useMemo(() => {
    if (!cast) return null;
    return {
      planet: buildMeaningTipByCategory("planet", cast.planet),
      sign: buildMeaningTipByCategory("sign", cast.sign),
      house: buildMeaningTipByCategory("house", "House" + (cast.house + 1)),
    };
  }, [cast]);

  const poolLabel = tradition ? "掷星不含三王星（传统七政 + 交点 / 虚点）" : "掷星含三王星（完整星集）";

  return (
    <main className="horosa-kinastro-board" aria-label="骰子占面板" style={{ padding: 14, display: "grid", gap: 0, alignContent: "start" }}>
      <section style={TEXT.section} aria-label="起盘信息">
        <h2 style={TEXT.head}>骰子占（卜·其他 · 骰子）</h2>
        <p style={TEXT.note}>
          投掷给出行星 / 星座 / 宫位三元组，释义取释义表中的真实词条。
          天象盘按该起盘时地实时计算，骰子盘按本次投掷生成。
          缺起盘时地或取数失败时显示「未取数」，绝不以近似盘冒充。
        </p>
        <p style={TEXT.line} aria-label="起盘信息摘要">
          日期：{text(dateStr)}　时刻：{text(timeStr)}　时区：{text(zone)}　经纬度：{lonText.trim() === "" ? "未取数" : lonText} / {latText.trim() === "" ? "未取数" : latText}
        </p>
        <p style={TEXT.line}>掷星星池：{poolLabel}（背景盘面仍按完整星集绘制）</p>
        <div style={TEXT.grid}>
          <label style={TEXT.field}>所问之事
            <ShadcnInput unstyled aria-label="所问之事" value={questionText} placeholder="用一句话写下所问之事" onChange={(e) => setQuestionText(e.target.value)} />
          </label>
          <label style={TEXT.field}>掷星星池
            <ShadcnNativeSelect unstyled aria-label="掷星星池" value={String(tradition)} onChange={(e) => setTradition(Number(e.target.value))}>
              {TRADITION_OPTIONS.map((o) => <option key={o.value} value={String(o.value)}>{o.label}</option>)}
            </ShadcnNativeSelect>
          </label>
          <label style={TEXT.field}>纬度（如 31n14）
            <ShadcnInput unstyled aria-label="纬度" value={latText} placeholder="未取数" onChange={(e) => setLatText(e.target.value)} />
          </label>
          <label style={TEXT.field}>经度（如 121e28）
            <ShadcnInput unstyled aria-label="经度" value={lonText} placeholder="未取数" onChange={(e) => setLonText(e.target.value)} />
          </label>
        </div>
        <ShadcnButton unstyled type="button" aria-label="投掷六面骰" onClick={roll} style={{ marginTop: 8 }}>投掷（见证奇迹）</ShadcnButton>
      </section>

      <section style={TEXT.section} aria-label="骰子盘与天象盘">
        <h3 style={TEXT.head}>骰子盘 / 天象盘</h3>

        <div aria-label="天象盘" style={{ marginTop: 4 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>天象盘（该起盘时地的真实星盘）</div>
          {skyChart ? (
            <>
              <p style={{ ...TEXT.note, margin: "2px 0 0" }}>
                来源：{skySourceLabel} · 宫制 {String(skyChart?.chart?.hsys ?? "未取数")}
                {sky.source === "predict_dice" ? " · 探针三要素仅过入参校验，本命盘与掷骰无关" : ""}

              </p>
              <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 6 }}>宫位与星体</div>
              <OriginalLinesTable lines={skyObjectLines} label="天象盘宫位与星体" />
              {skyAspectLines.length ? (
                <>
                  <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 6 }}>相位</div>
                  <OriginalLinesTable lines={skyAspectLines} label="天象盘相位" />
                </>
              ) : null}
            </>
          ) : (
            <p style={TEXT.note} role={sky.error ? "alert" : "status"} aria-label="天象盘未取数">{skyStatus}</p>
          )}
        </div>

        <div aria-label="骰子盘" style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>骰子盘（掷出星/座/宫重定位盘）</div>
          {diceChart ? (
            <>
              <p style={{ ...TEXT.note, margin: "2px 0 0" }}>
                来源：{dice.result
                  ? "骰子盘按本次投掷实算"
                  : "本次投掷结果"}
              </p>
              <OriginalLinesTable lines={diceObjectLines} label="骰子盘宫位与星体" />
              {diceAspectLines.length ? <OriginalLinesTable lines={diceAspectLines} label="骰子盘相位" /> : null}
            </>
          ) : (
            <p style={TEXT.note} role={dice.error ? "alert" : "status"} aria-label="骰子盘未取数">
              {diceStatus}
              {cast ? `（本掷：${AstroText.AstroMsgCN[cast.planet] || cast.planet} · ${AstroText.AstroMsgCN[cast.sign] || cast.sign} · House${cast.house + 1}）` : ""}
            </p>
          )}
        </div>
      </section>

      {cast ? (
        <section style={TEXT.section} aria-label="骰子结果" data-planet-id={cast.planet} data-sign-id={cast.sign} data-house-index={String(cast.house)}>
          <h3 style={TEXT.head}>骰子结果（{questionText.trim() || "未填写问句"}）</h3>
          <p style={{ ...TEXT.line, fontSize: 16 }}>
            <span style={{ fontFamily: "HorosaAstro, serif" }}>{AstroText.AstroMsg[cast.planet]}</span>{" "}
            {AstroText.AstroMsgCN[cast.planet] || cast.planet}
            {"　"}
            <span style={{ fontFamily: "HorosaAstro, serif" }}>{AstroText.AstroMsg[cast.sign]}</span>{" "}
            {AstroText.AstroMsgCN[cast.sign] || cast.sign}
            {"　"}
            {AstroText.AstroMsg["House" + (cast.house + 1)]}
          </p>
          <p style={TEXT.note}>宫位键：House{cast.house + 1}；符号沿用盘面统一口径。</p>
          <div aria-label="骰子结果释义">
            {[["行星", meaning?.planet], ["星座", meaning?.sign], ["宫位", meaning?.house]].map(([label, tip]: any) => (
              <p key={label} style={TEXT.line}>
                <b>{label}</b>
                {tip ? ` · ${tip.title}：${(tip.tips || []).join("；")}` : "：未取数（释义表无该词条）"}
              </p>
            ))}
          </div>
          <p style={TEXT.note}>掷出星符号：{msg(cast.planet)}；星座符号：{msg(cast.sign)}；宫位：{msg("House" + (cast.house + 1))}</p>
        </section>
      ) : (
        <section style={TEXT.section} role="status" aria-label="骰子未投掷">
          <h3 style={TEXT.head}>未投掷</h3>
          <p style={TEXT.note}>点击「投掷」由抽签段现场掷出（行星 / 星座 / 宫位三元组）；未投掷前不注册任何结果与 AI 快照。</p>
        </section>
      )}
    </main>
  );
}

export default DicePanel;
