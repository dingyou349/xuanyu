import type { MutableRefObject } from "react";
import { publicApi } from "../api";
import { buildContractChartCacheKey, getPersistentChart } from "../platform/chartPersistentCache";
import { invokeUniversalBackendRpc } from "../platform/tauriBridge";
import { techniqueCalculationErrorMessage } from "../utils/techniqueCalculationError";
import type { Chart, OptionValue } from "../types";
import { isRecord } from "./techniqueCalculationCache";
import type { MergedTechniqueParams } from "./techniqueCalculationParams";

interface RpcResultEnvelope {
  Result?: unknown;
  [key: string]: unknown;
}

interface ContractResponseEnvelope {
  result?: unknown;
  [key: string]: unknown;
}

/** 契约端点失败的**真实**原因（501/NOT_MIGRATED 与结构问题分开描述）。 */
function qizhengkinContractFailureReason(error: unknown): string {
  const errRec = isRecord(error) ? error : null;
  const status = Number(errRec?.status);
  const code = String(errRec?.code ?? "").toUpperCase();
  const message = error instanceof Error
    ? error.message
    : String(errRec?.message ?? error ?? "").trim();
  if (status === 501 || code === "NOT_MIGRATED") {
    return "该进阶数据服务暂未开放";
  }
  if (message) return message;
  return "未获取到完整盘面数据";
}

export interface RunQizhengkinCalculationArgs {
  calculateEpoch: MutableRefObject<number>;
  mergedParams: MergedTechniqueParams;
  kinArchiveOptions: Record<string, OptionValue> | null;
  kinOptions: Record<string, unknown> | null;
  effName: string;
  effGender: "male" | "female";
  targetKind: string;
  targetLabel: string;
  cacheKey: string;
  requestProfileKey: string;
  setCachedTechniqueChart: (key: string, chart: Chart, profileKey: string) => void;
  publishResult: (chart: Chart) => void;
  setNotice: (notice: string) => void;
  setCalculating: (calculating: boolean) => void;
}

/**
 * 七政本命：优先 `/charts/calculate {kind:"qizhengkin"}` 的契约全段
 * （chart/planets/houses/dasha/transit/electional/zhangguo/shensha/mansions/
 * sections/snapshot）。仅当契约端点 501/NOT_MIGRATED 或结构不可用时，才回退
 * `qizheng/natal` 本命盘，并在结果里显式标记降级状态，绝不补造。
 */
export function runQizhengkinCalculation({
  calculateEpoch,
  mergedParams,
  kinArchiveOptions,
  kinOptions,
  effName,
  effGender,
  targetKind,
  targetLabel,
  cacheKey,
  requestProfileKey,
  setCachedTechniqueChart,
  publishResult,
  setNotice,
  setCalculating,
}: RunQizhengkinCalculationArgs): void {
  const epochNow = calculateEpoch.current;
  // The editor uses undefined for unset options. Archived charts require JSON values.
  const params = Object.fromEntries(
    Object.entries(mergedParams).filter(([, value]) => value !== undefined),
  ) as MergedTechniqueParams;
  params.options = kinArchiveOptions ?? {};
  const shellChart: Chart = {
    kind: "qizhengkin",
    name: effName,
    coreVersion: "qizhengkin-contract-panel-1.0",
    calculatedAt: new Date().toISOString(),
    params,
    result: {},
  };

  const fallbackToNatal = async (contractReason: string) => {
    try {
      const [response, { normalizeQizhengNatal }] = await Promise.all([
        invokeUniversalBackendRpc<RpcResultEnvelope>("qizheng/natal", { ...params, ...kinOptions, gender: effGender }),
        import("../platform/qizheng/qizhengNatalNormalize"),
      ]);
      if (epochNow !== calculateEpoch.current) return;
      const native = normalizeQizhengNatal(response?.Result ?? response);
      if (!isRecord(native) || !Array.isArray(native.planets)) {
        throw new Error("qizheng/natal 未返回可用本命盘（缺 planets）");
      }
      const natalChart: Chart = {
        ...shellChart,
        coreVersion: "qizheng-natal-panel-1.0",
        result: {
          ...native,
          qizhengkinContract: {
            mode: "natal-only",
            endpoint: "/charts/calculate",
            fallbackEndpoint: "qizheng/natal",
            reason: contractReason,
          },
        },
      };
      setCachedTechniqueChart(cacheKey, natalChart, requestProfileKey);
      publishResult(natalChart);
      setNotice(`七政盘面部分进阶数据暂不可用（${contractReason}），已先展示可用的基础本命盘。`);
    } catch (natalError) {
      if (epochNow !== calculateEpoch.current) return;
      const natalReason = techniqueCalculationErrorMessage(natalError, targetKind, targetLabel);
      setNotice(`七政盘面数据不完整：${contractReason}；本命盘取数亦失败：${natalReason}`);
      publishResult({
        ...shellChart,
        result: {
          qizhengkinContract: {
            mode: "unavailable",
            endpoint: "/charts/calculate",
            fallbackEndpoint: "qizheng/natal",
            reason: contractReason,
            fallbackReason: natalReason,
          },
        },
      });
    }
  };

  void (async () => {
    try {
      if (typeof indexedDB !== "undefined") {
        const contractKey = buildContractChartCacheKey("qizhengkin", { ...params, gender: effGender, options: kinOptions ?? {} });
        const l2Hit = (await getPersistentChart<Chart>("technique", cacheKey))
          ?? (contractKey ? await getPersistentChart<Chart>("contract", contractKey) : null);
        if (epochNow !== calculateEpoch.current) return;
        if (l2Hit) {
          setCachedTechniqueChart(cacheKey, l2Hit, requestProfileKey);
          publishResult(l2Hit);
          setNotice("");
          return;
        }
      }
      const [data, { isQizhengkinContract }] = await Promise.all([
        publicApi<ContractResponseEnvelope>("/charts/calculate", "POST", {
          kind: "qizhengkin",
          name: effName,
          // 果老工作台使用 Swiss 字母分宫制，坚七政契约只接受数值且引擎不使用此项。
          // 仅从该请求中移除字母值；shellChart 仍保留原选择供工作台和存档使用。
          // 星阙以男命算法计算性别未知的盘，档案仍记住用户的选择。
          params: {
            ...params,
            gender: effGender,
            options: kinOptions,
            hsys: typeof params.hsys === "number" ? params.hsys : undefined,
          },
        }),
        import("../platform/qizheng/qizhengNatalNormalize"),
      ]);
      if (epochNow !== calculateEpoch.current) return;
      const pan = data?.result ?? data;
      if (!isQizhengkinContract(pan)) {
        await fallbackToNatal("完整七政数据暂不可用");
        return;
      }
      const panRecord = isRecord(pan) ? pan : {};
      const contractChart: Chart = {
        ...shellChart,
        coreVersion: String(panRecord.engine || shellChart.coreVersion),
        result: {
          ...panRecord,
          qizhengkinContract: { mode: "contract", endpoint: "/charts/calculate" },
        },
      };
      setCachedTechniqueChart(cacheKey, contractChart, requestProfileKey);
      publishResult(contractChart);
      setNotice("");
    } catch (error) {
      if (epochNow !== calculateEpoch.current) return;
      await fallbackToNatal(qizhengkinContractFailureReason(error));
    } finally {
      if (epochNow === calculateEpoch.current) setCalculating(false);
    }
  })();
}
