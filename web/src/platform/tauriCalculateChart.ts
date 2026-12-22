/**
 * Native & local-service chart calculation bridge.
 * Split from tauriBridge.ts (zero explicit any).
 */
import { sanitizeCalculateBody } from "./calculateContractParams";
import { canpingChartFromRpc, canpingRpcPayload } from "./canpingChart";
import { calculateSkillChart, pilotForChart } from "../techniques/chartAdapter";
import { usesSkill } from "../techniques/settings";
import { trySendBrowserJsonRequest } from "./apiTransport";
import { apiFetchWithLocalWake, invokeRustBackend, isTauriRuntime } from "./tauriWindowBridge";
import { invokeChartRpc } from "./tauriServiceBridge";

type UnknownRecord = Record<string, unknown>;

export interface CalculateChartPayload {
  kind: string;
  name: string;
  params: unknown;
  fullAstrology?: boolean;
  fullGermany?: boolean;
  contractChart3d?: boolean;
  contractZiwei?: boolean;
  allowPartialDavison?: boolean;
  chartDefaults?: "derived" | "relative";
  preserveCoordinates?: boolean;
}

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

function formatDirectionCoordinate(
  value: unknown,
  latitude: boolean,
  preserveCoordinates: boolean | undefined,
): string {
  const text = String(value ?? "").trim().toLowerCase();
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
  const max = latitude ? 90 : 180;
  if (match) {
    const degree = Number(match[1]);
    const minute = Number(match[3]);
    const second = Number(match[4] || 0);
    if (
      !(latitude ? /[ns]/ : /[ew]/).test(match[2]!)
      || minute >= 60
      || second >= 60
      || degree + minute / 60 + second / 3600 > max
    ) {
      throw new Error("经纬度方向或范围无效");
    }
    return text;
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) throw new Error("经纬度格式无效");
  const number = Number(text);
  if (!Number.isFinite(number) || Math.abs(number) > max) throw new Error("经纬度超出范围");
  if (preserveCoordinates) return text;
  const totalMinutes = Math.round(Math.abs(number) * 60);
  const marker = latitude ? (number < 0 ? "s" : "n") : (number < 0 ? "w" : "e");
  return `${Math.floor(totalMinutes / 60)}${marker}${String(totalMinutes % 60).padStart(2, "0")}`;
}

function parseCoordinateDecimal(coordinate: string): number {
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(coordinate)) return Number(coordinate);
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(coordinate)!;
  const value = Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600;
  return /[sw]/.test(match[2]!) ? -value : value;
}

const CONTRACT_CHART_KINDS = new Set([
  "taiyi", "shaozi", "tieban", "fendjing", "beiji", "nanji",
  "chunzi", "jinkou", "wuzhao", "liureng-gods", "qizhengkin",
]);

/** Invokes native Rust in-process chart calculation (or local browser HTTP service). */
export async function runCalculateChartNative<T = unknown>(
  payload: CalculateChartPayload,
): Promise<T> {
  const originalParams = asRecord(payload.params);
  const body = { kind: payload.kind, name: payload.name, params: originalParams };
  const pilot = pilotForChart(payload.kind);
  if (pilot && usesSkill(pilot)) return (await calculateSkillChart(body)) as T;

  if (payload.fullAstrology || payload.fullGermany) {
    if ((payload.fullAstrology && payload.kind !== "astrology") || (payload.fullGermany && payload.kind !== "germany")) {
      throw new Error("完整排盘请求与技法不一致");
    }
    const { options, ...top } = originalParams;
    const optionsObj = asRecord(options);
    const params: UnknownRecord = { ...optionsObj, ...top };
    if (payload.fullAstrology && !payload.chartDefaults) params.guolaoLifeMode ??= "asc";

    const sourceCoordinates = { lat: params.lat ?? params.latitude, lon: params.lon ?? params.longitude };
    const latStr = formatDirectionCoordinate(sourceCoordinates.lat, true, payload.preserveCoordinates);
    const lonStr = formatDirectionCoordinate(sourceCoordinates.lon, false, payload.preserveCoordinates);
    params.lat = latStr;
    params.lon = lonStr;
    delete params.latitude;
    delete params.longitude;

    if (payload.fullGermany && params.davison && typeof params.davison === "object") {
      const partner: UnknownRecord = { ...asRecord(params.davison) };
      partner.lat = formatDirectionCoordinate(partner.lat ?? partner.latitude, true, payload.preserveCoordinates);
      partner.lon = formatDirectionCoordinate(partner.lon ?? partner.longitude, false, payload.preserveCoordinates);
      delete partner.latitude;
      delete partner.longitude;
      params.davison = partner;
    }
    if (typeof params.gender === "string") {
      params.gender = !["female", "0", "女", "坤造"].includes(params.gender.toLowerCase());
    }
    const request = {
      version: 1,
      operation: payload.fullGermany
        ? "astro.germany"
        : payload.chartDefaults === "relative"
          ? "astro.relative.chart"
          : "astro.chart",
      params,
    };

    let envelope: UnknownRecord;
    if (isTauriRuntime()) {
      envelope = asRecord(await invokeRustBackend<unknown>("pc_operation", { request }));
    } else {
      const requestInit: RequestInit = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      };
      const direct = trySendBrowserJsonRequest("/pc/operations", requestInit);
      if (direct) {
        const reply = await direct;
        envelope = asRecord(reply.data);
        if (reply.status < 200 || reply.status >= 300) {
          const message = typeof envelope.message === "string" ? envelope.message : "";
          console.error(`[TauriBridge] 本地占星计算失败（HTTP ${reply.status}）:`, message);
          throw new Error(message || "排盘计算暂未完成，请稍后重试");
        }
      } else {
        const response = await apiFetchWithLocalWake("/pc/operations", requestInit);
        envelope = asRecord(await response.json().catch(() => null));
        if (!response.ok) {
          const message = typeof envelope.message === "string" ? envelope.message : "";
          console.error(`[TauriBridge] 本地占星计算失败（HTTP ${response.status}）:`, message);
          throw new Error(message || "排盘计算暂未完成，请稍后重试");
        }
      }
    }

    const resp = asRecord(envelope.response);
    const result = asRecord(resp.Result);
    if (Number(resp.ResultCode) !== 0) throw new Error("完整排盘没有返回结果");

    if (payload.fullGermany) {
      const coordMidpoints = asRecord(result.coordMidpoints);
      const mpCoord = typeof params.mpCoord === "string" ? params.mpCoord : "";
      if (!Array.isArray(result.midpoints) || (["ra", "decl"].includes(mpCoord) && coordMidpoints.coord !== mpCoord)) {
        throw new Error("量化盘没有返回请求的中点坐标");
      }
      const davison = asRecord(result.davison);
      if (params.davison && !Array.isArray(davison.points) && !payload.allowPartialDavison) {
        const davisonErr = typeof result.davisonError === "string" ? result.davisonError : "";
        throw new Error(davisonErr || "量化盘没有返回请求的戴维森盘");
      }
      return {
        kind: payload.kind,
        name: payload.name,
        params: originalParams,
        result,
        coreVersion: envelope.coreVersion,
        calculatedAt: envelope.receivedAt,
      } as T;
    }

    const resultChart = asRecord(result.chart);
    if (!Array.isArray(resultChart.objects) || resultChart.objects.length === 0) {
      throw new Error("完整占星排盘没有返回真实星体");
    }
    const sidereal = (value: unknown) => value === 1 || value === "1" || String(value).toLowerCase() === "sidereal";
    const resultParams = asRecord(result.params);
    if (sidereal(params.zodiacal) !== sidereal(resultParams.zodiacal ?? resultChart.zodiacal)) {
      throw new Error("占星排盘返回的黄道模式与请求不一致");
    }
    if (
      sidereal(params.zodiacal)
      && params.siderealAyanamsa
      && String(resultParams.siderealAyanamsa || "").toLowerCase() !== String(params.siderealAyanamsa).toLowerCase()
    ) {
      throw new Error("占星排盘返回的岁差制与请求不一致");
    }

    const coordinates = {
      lat: latStr,
      lon: lonStr,
      latitude: parseCoordinateDecimal(latStr),
      longitude: parseCoordinateDecimal(lonStr),
    };
    const canonical = {
      ...originalParams,
      ...coordinates,
      ...(options && typeof options === "object" ? { options: { ...optionsObj, ...coordinates } } : {}),
    };
    return {
      kind: payload.kind,
      name: payload.name,
      params: canonical,
      result,
      sourceCoordinates,
      coreVersion: envelope.coreVersion,
      calculatedAt: envelope.receivedAt,
    } as T;
  }

  if (!isTauriRuntime()) {
    if (payload.kind === "canping") {
      const envelope = await invokeChartRpc("shusuan/canping", canpingRpcPayload(originalParams));
      return canpingChartFromRpc(body, envelope) as T;
    }
    const path = payload.kind === "chart3d" && payload.contractChart3d ? "/charts/calculate" : "/calculate";
    const requestInit: RequestInit = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sanitizeCalculateBody(body)),
    };
    const direct = trySendBrowserJsonRequest(path, requestInit);
    if (direct) {
      const reply = await direct;
      const data = reply.data as { message?: unknown } | null;
      if (reply.status < 200 || reply.status >= 300) {
        const message = data && typeof data.message === "string" ? data.message : "";
        console.error(`[TauriBridge] 本地计算服务不可用（calculate_chart，HTTP ${reply.status}）:`, message);
        throw new Error(message || "本机排盘引擎暂未响应，请稍后重试");
      }
      return data as T;
    }
    const response = await apiFetchWithLocalWake(path, requestInit);
    const data = (await response.json().catch(() => null)) as { message?: unknown } | null;
    if (!response.ok) {
      const message = data && typeof data.message === "string" ? data.message : "";
      console.error(`[TauriBridge] 本地计算服务不可用（calculate_chart，HTTP ${response.status}）:`, message);
      throw new Error(message || "本机排盘引擎暂未响应，请稍后重试");
    }
    return data as T;
  }

  if (
    CONTRACT_CHART_KINDS.has(payload.kind)
    || (payload.kind === "chart3d" && payload.contractChart3d)
    || (payload.kind === "ziwei" && payload.contractZiwei)
  ) {
    const contractBody = sanitizeCalculateBody(body) as typeof body;
    const result = asRecord(await invokeRustBackend<unknown>("calculate_contract_chart", contractBody));
    return { ...result, params: { ...originalParams, ...asRecord(contractBody.params) } } as T;
  }
  return await invokeRustBackend<T>("calculate_chart", body);
}
