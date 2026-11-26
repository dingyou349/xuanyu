/**
 * [mobile] 世俗占星（mundane）适配层 —— 原版 `utils/constants` 的等价入口。
 *
 * 原版 `Constants.ServerRoot` 指向本地/远端计算服务，`momentPipeline` 以它拼
 * `${ServerRoot}/astroextra/ephemeris` 之类的路径。移动端没有该服务：本模块给出
 * 同名常量 + 端点登记表（真值单源），由 `nativeRequest` 转译到本仓 Rust 端点。
 */

/** 原版 constants.js 的 ServerRoot；移动端以固定 scheme 表示「由适配层转译的原生端点」。 */
export const ServerRoot = "native://horosa";

/** 未启动本地 Rust 服务或端点未移植时的统一提示（面板据此渲染「需后端」）。 */
export const MUNDANE_BACKEND_HINT = "需后端：本机 Rust 计算服务不可用或该端点尚未接入";

/** 原版端点路径 → 本仓 Rust 端点（供面板展示与审计）。 */
export const MUNDANE_ENDPOINT_MAP: Record<string, string> = {
  "/astroextra/ephemeris": "universal_backend_rpc(astroextra/ephemeris) → 原生 build_ephemeris（逐日/入座/留驻/朔望/日月食/行运/升落/现象/偕日）",
  "/astroextra/eclipsedetail": "astro_predictive_native(eclipse_detail)",
  "/astroextra/greatconj": "astro_predictive_native(great_conjunctions)",
  "/astroextra/planetcycles": "astro_predictive_native(planet_cycles)",
  "/astroextra/barbault": "astro_predictive_native(barbault)",
  "/astroextra/returns": "astro_predictive_native(solar_lunar_return)",
  "/astroextra/progressions": "astro_predictive_native(progressions)",
  "/astroextra/relocation": "astro_predictive_native(relocation)",
  "/astroextra/analysis": "universal_backend_rpc(astroextra/analysis) → 原生 analyze_chart（相位格局/almuten/恒星命中/古典格局/行星时/埃及天狼偕日升/巴比伦距星）",
};

export default { ServerRoot, MUNDANE_ENDPOINT_MAP, MUNDANE_BACKEND_HINT };
