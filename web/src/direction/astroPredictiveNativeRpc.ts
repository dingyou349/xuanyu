/**
 * `astro_predictive_native` 双通道适配器。
 *
 * 取数真值只有两处：
 *  - 桌面：Tauri 专用命令 `astro_predictive_native`，直接返回方法结果；
 *  - 网页：`invokeUniversalBackendRpc` → `/api/v1/predict/native`，返回
 *    `{ResultCode, Result}` 信封。
 *
 * 面板按桌面直返结构消费，因此本适配器在网页端解包 `Result` 并保留真实错误；
 * 若专用命令不可用（如单测仅桩了 universal），回落到 universal 通道。
 */
import {
  invokeRustBackend,
  invokeUniversalBackendRpc,
} from "../platform/tauriBridge";
import { usesSkill } from '../techniques/settings';
import { calculateSkillSolarReturn } from '../techniques/chartAdapter';
import { isRecord, type NativeRpcEnvelope, type UnknownRecord } from './directionTypes';

/** 直接检测 Tauri 运行时，避免单元测试对 isTauri 的桩影响真实分支选择。 */
function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
}

export interface AstroPredictiveNativePayload {
  method?: string;
  params: UnknownRecord;
  [key: string]: unknown;
}

export async function invokeAstroPredictiveNative<T = UnknownRecord>(
  endpoint: 'astroextra/ephemeris',
  payload: UnknownRecord,
): Promise<T>;
export async function invokeAstroPredictiveNative<T = UnknownRecord>(
  endpoint: string,
  payload: AstroPredictiveNativePayload,
): Promise<T>;
export async function invokeAstroPredictiveNative<T = UnknownRecord>(
  endpoint: string,
  payload: UnknownRecord,
): Promise<T> {
  const params = isRecord(payload.params) ? payload.params : undefined;
  if (
    endpoint === 'astro_predictive_native' &&
    payload.method === 'solar_lunar_return' &&
    params?.returnType === 'solar' &&
    usesSkill('solarreturn')
  ) {
    return (await calculateSkillSolarReturn(params)) as T;
  }
  if (hasTauriRuntime()) {
    return await invokeRustBackend<T>(endpoint, payload);
  }
  const envelope = await invokeUniversalBackendRpc<NativeRpcEnvelope<T> | T>(endpoint, payload);
  if (
    isRecord(envelope) &&
    Object.prototype.hasOwnProperty.call(envelope, "Result")
  ) {
    const code = envelope.ResultCode;
    if (code !== undefined && code !== null && Number(code) !== 0) {
      const detail = envelope.message || envelope.code || `ResultCode ${code}`;
      throw new Error(String(detail));
    }
    return envelope.Result as T;
  }
  return envelope as T;
}
