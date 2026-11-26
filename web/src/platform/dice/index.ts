/**
 * 骰子占（卜·其他 / 骰子）技法 TS 入口。
 *
 * diceCore.js = 原版 components/dice/DiceMain.js 的逐字提取（星池常量、msg/splitDegree、
 * 星体行表、相位段、快照全文、genParams 抽签段）＋ utils/helper.randomNum 逐字副本；
 * 注入随机值时沿用旧抽签映射供金标回放，日常投掷在各骰面等概率取值。
 *
 * 契约（2026-10-21 更新）：掷骰三元组（行星/星座/宫位）与释义全部本地实算；**天象盘**
 * 由面板经本机 `calculate_chart(astrology)` 真算后按原版盘面结构组装；**骰子盘**由本机
 * Rust `horosa_western::dice_chart` 按原版 `getDiceChart` 整盘重定位真算（浏览器
 * `POST /api/v1/predict/dice`，Tauri `universal_backend_rpc("predict/dice")` 同一实现）。
 * 缺输入/取数失败一律显式「未取数」，不以近似盘冒充。`buildDiceCastSnapshot` 仅供
 * 无盘面场景（未投掷/端点不可用）的兜底快照。
 */
export {
  ALL_PLANETS, TRAD_PLANETS, DiceRollCore,
  msg, splitDegree, buildChartObjectLines, buildChartAspectLines, buildDiceSnapshotText,
  randomNum, randomNumWithSource, rollDice,
} from "./diceCore.js";

import { ALL_PLANETS, TRAD_PLANETS, buildDiceSnapshotText, rollDice } from "./diceCore.js";
import { LIST_SIGNS } from "../../renderers/astroClassical/astroConst.js";
import { randomInt } from "../castRandom";
import { invokeUniversalBackendRpc, isTauri } from "../tauriBridge";
import { apiFetch } from "../apiTransport";

export interface DiceCast {
  planet: string;
  sign: string;
  house: number;
}

/** 以系统随机源投掷。可注入旧版随机序列进行回放。 */
export function castDice(tradition: number, random?: () => number): DiceCast {
  if (random) return rollDice({ tradition }, random) as DiceCast;
  const pool = tradition ? TRAD_PLANETS : ALL_PLANETS;
  return { planet: pool[randomInt(pool.length)], sign: LIST_SIGNS[randomInt(12)], house: randomInt(12) };
}

export interface DiceSnapshotParams {
  date: string;
  time: string;
  zone: string;
  lon: string;
  lat: string;
  tradition: number;
}

/**
 * 无盘面场景的兜底快照：逐字用原版 buildDiceSnapshotText（chart/diceChart 传 null），
 * 再补一行如实说明本次未取得哪一盘——不伪造任何盘面数据。
 * 面板在能取到两盘真值时改用随包 buildDiceSnapshotText 直接生成（见 DicePanel）。
 */
export function buildDiceCastSnapshot(params: DiceSnapshotParams, cast: DiceCast, questionText: string): string {
  const core = buildDiceSnapshotText(
    params,
    { planet: cast.planet, sign: cast.sign, house: cast.house, diceChart: null, chart: null },
    questionText,
  );
  return [
    core,
    "（骰子盘未取数：本次未取得 /predict/dice 的 diceChart（端点不可用或缺输入）；本快照只有本地实算的投掷三元组与问句。）",
  ].join("\n");
}

/** 原版 `/predict/dice` 请求体（DiceMain.genParams 的相关字段）。 */
export interface PredictDiceParams {
  date: string;
  time: string;
  zone: string;
  lat: string;
  lon: string;
  hsys?: number;
  zodiacal?: number;
  siderealAyanamsa?: string;
  virtualPointReceiveAsp?: boolean;
  sectBuffer?: string;
  planet: string;
  sign: string;
  house: number;
  tradition?: number;
  ad?: number;
}

/**
 * 原版 `/predict/dice` 双通道取数：
 * - 浏览器/PWA：POST 同源 `/api/v1/predict/dice`（Rust 本地服务，真实 Swiss 星历）；
 * - Tauri：进程内 `universal_backend_rpc("predict/dice")`（同一个 Rust 实现）。
 *
 * 失败一律抛错（含后端 400 的真实原因），绝不返回示例/近似盘。
 */
export async function predictDiceNative<T = any>(params: PredictDiceParams): Promise<T> {
  if (!isTauri()) {
    const response = await apiFetch("/predict/dice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = data && typeof data.message === "string" ? data.message : `HTTP ${response.status}`;
      throw new Error(`[Dice] /predict/dice 取数失败：${message}`);
    }
    return data as T;
  }
  const envelope = await invokeUniversalBackendRpc<any>("predict/dice", params);
  return (envelope && envelope.Result !== undefined ? envelope.Result : envelope) as T;
}
