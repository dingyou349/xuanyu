/**
 * 太乙「显示盘」装配：决定界面上真正呈现的那张盘。
 *
 * 为什么单独抽成一个纯函数：参考端（星阙）太乙页的链路是
 *
 *   `fetchTaiyiPan`（后端 `/taiyi/pan`）→ `applyTaiyiSchool(pan, options.school)` → `setState({ pan })`
 *
 * 见 `astrostudyui/src/components/taiyi/TaiYiMain.js` 的 `recalc()`：**底盘来自后端**，
 * 流派六轴是**盖在后端盘上**的客户端覆盖层，然后整页（中栏圆盘 + 右栏六页签）都读这一个 pan。
 *
 * 本端此前把流派覆盖盖在**本地引擎盘**上、却把后端 palace16 单独取来显示，
 * 两件事拆开做，于是：默认档看着对，一改流派就对不上；后端请求一旦失败又静默退回本地盘，
 * 而本地 `buildPalaceMarks` 与后端装配结果并不相同（见 `taiyi-frontend-assembly-parity.test.ts`）。
 * 收敛成这一个函数后，两条路径只有一个出口，测试可以钉住它。
 */
import { applyTaiyiSchool, DEFAULT_TAIYI_SCHOOL } from "./taiyiSchool.js";
import type { TaiyiPan } from "./compute";

export type TaiyiPanSource = "backend" | "local" | "none";

export interface TaiyiDisplayPanInput {
  /** 后端 `/charts/calculate`（kind=taiyi）返回的盘；不可达时为 null。 */
  backendPan?: unknown;
  /** 本地逐字移植引擎出的盘；后端不可达时的兜底。 */
  localPan?: unknown;
  /** 流派六轴选择；缺省即全 default（空操作，盘面字节不变）。 */
  school?: Record<string, string> | null;
}

export interface TaiyiDisplayPanResult {
  /**
   * 界面应当使用的盘。盘面字段对应逐字移植 JS 与后端盘的公共结构（`kook` / `palace16` / `sections` 等）。
   */
  pan: TaiyiPan | null;
  /** 盘的来源：backend = 与参考端同源；local = 降级兜底。 */
  source: TaiyiPanSource;
  /** 是否降级（后端不可达）。界面须据此如实标注，不得假装与参考端一致。 */
  degraded: boolean;
  /** 流派覆盖是否真的改动了盘面字段（原版 `overrides` 非空）。 */
  schoolApplied: boolean;
}

/**
 * 是否是一张**真正的太乙盘**。
 *
 * 不能只判「是非空对象」：后端偶发返回错误信封 / 局部字段时，若把它当成盘，
 * 界面会从「本地盘读数正常」变成整页「未取数」——比降级更糟。
 * 故要求至少含一个只有真盘才有的标识字段。
 */
const isPan = (value: unknown): value is TaiyiPan => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const pan = value as Record<string, unknown>;
  return (
    Array.isArray(pan.palace16) ||
    (pan.kook !== undefined && pan.kook !== null) ||
    pan.taiyiPalace !== undefined ||
    pan.taiyiNum !== undefined
  );
};

/** 流派六轴是否全 default（等价原版 `isDefaultSchool`）。 */
function isDefaultSchool(school?: Record<string, string> | null): boolean {
  if (!school) return true;
  return Object.keys(DEFAULT_TAIYI_SCHOOL as Record<string, string>).every(
    (key) => (school[key] ?? "default") === "default",
  );
}

/**
 * 与参考端同序：先定底盘（后端优先，本地兜底），再把流派覆盖盖上去。
 *
 * 注意顺序不可颠倒：流派覆盖会改写 `skyeyes` / `jigod` / `sf` / `homeCal` / `awayCal` /
 * `kingbase` / `officerbase` / `bigyoPalace` 等字段，而这些字段又参与 `palace16` 装配，
 * 所以「盖在谁身上」直接决定十六宫与神煞的结果。
 */
export function resolveTaiyiDisplayPan(input: TaiyiDisplayPanInput): TaiyiDisplayPanResult {
  const base = isPan(input.backendPan) ? input.backendPan : isPan(input.localPan) ? input.localPan : null;
  const source: TaiyiPanSource = isPan(input.backendPan) ? "backend" : isPan(input.localPan) ? "local" : "none";
  if (!base) {
    return { pan: null, source: "none", degraded: true, schoolApplied: false };
  }
  const school = { ...(DEFAULT_TAIYI_SCHOOL as Record<string, string>), ...(input.school ?? {}) };
  const defaultSchool = isDefaultSchool(school);
  let pan: TaiyiPan = base;
  let schoolApplied = false;
  if (!defaultSchool) {
    try {
      const applied = applyTaiyiSchool(base, school) as { pan?: unknown } | Record<string, unknown> | null;
      const next = applied && typeof applied === "object" && "pan" in applied && applied.pan !== undefined
        ? applied.pan
        : applied;
      if (isPan(next)) {
        pan = next;
        schoolApplied = true;
      }
    } catch {
      /* 流派覆盖失败时保留底盘，由界面提示；不静默改成别的东西 */
    }
  }
  return { pan, source, degraded: source !== "backend", schoolApplied };
}
