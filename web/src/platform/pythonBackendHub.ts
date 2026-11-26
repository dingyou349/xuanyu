/**
 * 后端能力登记中心 (Backend Capability Registry)
 *
 * ## 历史与本轮收口（2026-10-18 T12）
 * 本模块曾有一份 161 行的「万能 POST 扇出」：`universalPost` + `serviceHandlers` +
 * `setGlobalBackendMode`。全仓 grep 复核结论是**生产代码零调用**，只有两个测试在测它
 * （gap-inventory §2.4 / T12）。它制造了第二套「看起来能用」的入口，并且是能力表
 * 长期漂移的根因：
 * - `chart` 处理器在原生/正式后端都不可用时抛错；
 * - `allowedcharts` 处理器却悄悄回落到离线表；
 * - 两条路径都没有任何消费者 → T1/T2 两张能力表再错也无人发现。
 *
 * 因此这里**只保留能力登记与显式取数**：
 * 1. kind 真值一律来自 `platform/nativeCapabilities.ts`（唯一真值表），本文件不新增第二份；
 * 2. `allowedCharts` 只有一条显式活路径 `getAllowedChartKinds()`：原生端就调原生，
 *    网页端就调离线表，**原生失败时直接抛错，绝不回落到离线表冒充原生能力**；
 * 3. 不再提供任何「按端点字符串任意分发」的入口。
 */
import {
  getBackendDriver,
  probePythonDaemon,
  type BackendDriverMode,
} from "../xuanshi/xuanshiBackendEngine";
import { isTauri, invokeChartRpc, invokeXuanShiRpc, invokeXuanShiService } from "./tauriBridge";
import { apiOrigin } from "./apiTransport";
import { allowedChartsOffline } from "./offlineCalculationEngine";
import {
  KIND_CAPABILITIES,
  NATIVE_BUILD_KINDS,
  NATIVE_PANEL_KINDS,
  OFFLINE_PORTED_KINDS,
} from "./nativeCapabilities";

export interface ServiceHealthStatus {
  service: string;
  isAvailable: boolean;
  driverMode: BackendDriverMode;
  latencyMs: number;
  /** 存在离线实现；不表示当前驱动自动回退，亦不表示资产已探测可用。 */
  offlineReady: boolean;
}

export interface UniversalHubStatus {
  /** 真实后端驱动（来自 xuanshiBackendEngine；不再有独立的 phantom「全局模式」变量）。 */
  driver: BackendDriverMode;
  pythonDaemonOnline: boolean;
  services: ServiceHealthStatus[];
  /** 本机真实存在的服务根（手写常量，仅描述命令族，不代表能力）。 */
  registeredEndpoints: string[];
  /** 原生建盘白名单 kind（由能力表派生）。 */
  nativeBuildKinds: string[];
  /** 原生面板自算 kind（由能力表派生）。 */
  nativePanelKinds: string[];
  /** 无后端环境可离线自算的 kind（由能力表派生）。 */
  offlineKinds: string[];
}

/** 本机真实存在的原生命令族（不是「能力」，能力见 nativeCapabilities）。 */
const REGISTERED_ENDPOINTS: readonly string[] = [
  "xuanshi_rpc",
  "chart_rpc",
  "allowedcharts",
  "calculate_chart",
  "universal_backend_rpc",
  "pc_operation",
  "get_backend_info",
];

/**
 * 技法权限表的**唯一活路径**。
 *
 * - 原生端：真实调用 Rust `chart_rpc("allowedcharts")`；返回值无效/报错时**抛错**，
 *   不允许回落到离线表（否则就是把「本机算不了」伪装成「本机算得了」）。
 * - 网页端（无原生通道）：返回离线 TS 引擎的真实能力表（`allowedChartsOffline`）。
 */
export async function getAllowedChartKinds(): Promise<Record<string, boolean>> {
  if (isTauri()) {
    const res = await invokeChartRpc<{ Result?: Record<string, boolean>; err?: string } | null>(
      "allowedcharts",
      {},
    );
    const table = res?.Result;
    if (!res || res.err || !table || typeof table !== "object") {
      throw new Error("原生 allowedcharts 未返回可用能力表：拒绝以离线表冒充原生能力");
    }
    return table;
  }
  return allowedChartsOffline().Result as Record<string, boolean>;
}

/**
 * 探测全局服务健康状态与各模块运行指标。
 *
 * 注意：`services[].isAvailable` 描述的是**调度器可用性**，不是技法能力；
 * 技法能力请读 `nativeCapabilities` 或 `getAllowedChartKinds()`。
 */
export async function inspectUniversalHub(): Promise<UniversalHubStatus> {
  const driver = getBackendDriver();
  const apiBase = driver === "rust-service" ? `${apiOrigin()}/api/v1` : undefined;
  const t0 = performance.now();
  const daemonOnline = await probePythonDaemon(800);
  const latency = Math.round(performance.now() - t0);
  const native = isTauri();
  let xuanshiAvailable = driver !== "tauri-rust" || native;
  let xuanshiLatency = driver === "local-fast" ? 0 : latency;
  if (driver === "rust-service" || (driver === "tauri-rust" && native)) {
    const started = performance.now();
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(() => {
        // HTTP fetch 可中止；Tauri IPC 无取消通道，超时只结束此次等待。
        controller.abort();
        reject(new Error("玄学史健康探测超时"));
      }, 15000);
    });
    try {
      // 探测实际玄学史数据端点；网关在线或存在 Tauri 通道不能证明数据可读。
      const summary = await Promise.race([
        driver === "rust-service"
          ? invokeXuanShiService<unknown>("summary", {}, { apiBase, signal: controller.signal })
          : invokeXuanShiRpc<unknown>("summary", {}),
        deadline,
      ]);
      if (driver === "tauri-rust" &&
          (!summary || typeof summary !== "object" || Array.isArray(summary) ||
           ("err" in summary && (summary as { err?: unknown }).err))) {
        throw new Error("原生玄学史摘要不可用");
      }
      xuanshiAvailable = true;
    } catch {
      xuanshiAvailable = false;
    } finally {
      clearTimeout(timeout);
      xuanshiLatency = Math.round(performance.now() - started);
    }
  }

  const services: ServiceHealthStatus[] = [
    {
      service: "xuanshi (中国玄学史)",
      isAvailable: xuanshiAvailable,
      driverMode: driver,
      latencyMs: xuanshiLatency,
      offlineReady: true,
    },
    {
      service: "astrodata (名人星盘库)",
      isAvailable: true,
      driverMode: "wasm-sqlite",
      latencyMs: 1,
      offlineReady: true,
    },
    {
      service: "chart (多技法排盘内核)",
      // 原生端有 Rust 内核；网页端只有离线 TS 子集，且绝不冒充完整排盘。
      isAvailable: native,
      driverMode: driver,
      latencyMs: native && driver !== "local-fast" ? latency : 0,
      offlineReady: OFFLINE_PORTED_KINDS.length > 0,
    },
  ];

  return {
    driver,
    pythonDaemonOnline: daemonOnline,
    services,
    registeredEndpoints: [...REGISTERED_ENDPOINTS],
    nativeBuildKinds: [...NATIVE_BUILD_KINDS],
    nativePanelKinds: [...NATIVE_PANEL_KINDS],
    offlineKinds: [...OFFLINE_PORTED_KINDS],
  };
}

/** 能力登记快照（只读，供诊断页/AI 快照使用；内容全部派生自唯一真值表）。 */
export function describeCapabilityRegistry() {
  return {
    kinds: KIND_CAPABILITIES.length,
    nativeBuild: [...NATIVE_BUILD_KINDS],
    nativePanel: [...NATIVE_PANEL_KINDS],
    offline: [...OFFLINE_PORTED_KINDS],
    backendOnly: KIND_CAPABILITIES.filter((row) => row.nativeEntry === "none").map((row) => ({
      kind: row.kind,
      reason: row.reason || "",
    })),
  };
}
