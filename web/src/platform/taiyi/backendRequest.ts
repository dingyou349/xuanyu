/**
 * 太乙后端请求体构造（`POST /charts/calculate`，kind=taiyi）。
 *
 * 单独抽出来的原因：这个请求体此前被写错过两次，而写错的表现是**静默退化**——
 * 契约校验返回 400，调用侧 `.catch()` 吞掉，界面悄悄退回本地装配盘，
 * 看起来「有盘」，实际十六宫已经和参考端不是一张盘了。
 *
 * 契约（`rust/xuanyu-contract/src/lib.rs::validate`）：
 * - `params` 顶层只允许 `date / time / zone / latitude / longitude / gender / hsys / zodiacal / options`；
 * - taiyi 的 `options` 支持计类、积年法、时间基准和独立的日柱/时柱换日口径；
 * - **没有** `sex` 键：后端按 `params.gender`（`male` / `female`）推 `sex`。
 *
 * 参考端对应实现：`TaiYiCalc.js::fetchTaiyiPan`（它直接发 `style`/`tn`/`sex` 给 kintaiyi 服务），
 * 本端契约把 sex 收敛成 gender，故此处把面板的「性别」映射到 `gender`。
 */

export const TAIYI_PARAM_KEYS = [
  "date",
  "time",
  "zone",
  "latitude",
  "longitude",
  "gender",
  "hsys",
  "zodiacal",
  "options",
] as const;

export const TAIYI_OPTION_KEYS = ["style", "tn", "yearBound", "dayConst", "timeBasis", "after23NewDay", "lateZiHourUseNextDay", "gameTheory", "includeDisplayMetadata"] as const;

export interface TaiyiBackendRequestInput {
  /** 技法表单参数（`chart.params`）。 */
  params: Record<string, unknown> | null | undefined;
  /** 计类：0 年 1 月 2 日 3 时 4 分 5 命法。 */
  style: number;
  /** 积年法：0 统宗 1 金镜 2 淘金歌 3 太乙局。 */
  tn: number;
  /** 面板性别：0 女 / 1 男（后端无 sex 键，映射到 gender）。 */
  sex: number;
  yearBound?: "pillar" | "lunar";
  dayConst?: "sync" | "literal";
  timeBasis?: "direct" | "trueSolar";
  after23NewDay?: boolean;
  lateZiHourUseNextDay?: boolean;
  gameTheory?: boolean;
  includeDisplayMetadata?: boolean;
  /** 档案名，仅回显用。 */
  name?: string;
}

export interface TaiyiBackendRequest {
  kind: "taiyi";
  name: string;
  params: Record<string, unknown>;
}

export function buildTaiyiBackendRequest(input: TaiyiBackendRequestInput): TaiyiBackendRequest {
  const source = input.params ?? {};
  const params: Record<string, unknown> = {};
  for (const key of TAIYI_PARAM_KEYS) {
    if (key === "options") continue;
    if (source[key] !== undefined) params[key] = source[key];
  }
  // 后端由 gender 推 sex（契约无 sex 键）；面板 sex 优先于档案里的出生性别，
  // 与参考端「面板性别直发后端」同义。
  params.gender = Number(input.sex) === 0 ? "female" : "male";
  // 默认值省略，兼容只认识 style/tn 的旧版服务；非默认值必须显式传递，
  // 旧服务会报错，调用方不得把默认口径的兜底盘伪装成所选口径。
  params.options = {
    style: Number(input.style), tn: Number(input.tn),
    ...(input.yearBound === "lunar" && Number(input.style) !== 5 ? { yearBound: "lunar" } : {}),
    ...(input.dayConst === "literal" && Number(input.style) === 2 ? { dayConst: "literal" } : {}),
    ...(input.timeBasis === "trueSolar" ? { timeBasis: "trueSolar" } : {}),
    ...(input.after23NewDay === false ? { after23NewDay: false } : {}),
    ...(input.lateZiHourUseNextDay === false ? { lateZiHourUseNextDay: false } : {}),
    ...(input.gameTheory ? { gameTheory: true } : {}),
    ...(input.includeDisplayMetadata ? { includeDisplayMetadata: true } : {}),
  };
  return { kind: "taiyi", name: String(input.name ?? source.name ?? "taiyi"), params };
}
