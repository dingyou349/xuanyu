// 核心（Rust 8090 / Python）与 PC 发布身份的配置读取，语义对齐 application.yml:41-60 的 horosa.* 键。
// 为什么不放进 src/config.ts：B8-4 与其它域并行，配置结构会互相冲突；这里按域各自 fail fast。
import { ConfigError } from "../config.js";

const DEFAULT_CORE_URL = "http://127.0.0.1:19099";
const DEFAULT_PYTHON_URL = "http://127.0.0.1:19089";
const DEFAULT_TIMEOUT_MS = 30000;

export interface CoreSettings {
  /** horosa.core.url（application.yml:41）—— 非 Python 模块与预测端点的基址 */
  readonly url: string;
  /** horosa.core.python-url（application.yml:42） */
  readonly pythonUrl: string;
  /** horosa.core.signature-key（缺省为空 → coreConfigured=false，postFixed 返回 503） */
  readonly signatureKey: string;
  /** horosa.core.version（默认 unconfigured，用于 /api/v1/health 与 coreVersion 回显） */
  readonly version: string;
  readonly timeoutMs: number;
  /** horosa.pc-source.release-file（application.yml:55）—— 同源发布身份文件 */
  readonly pcSourceReleaseFile: string;
}

function envText(env: NodeJS.ProcessEnv, key: string, fallback: string): string {
  const raw = env[key];
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  return trimmed.length === 0 ? fallback : trimmed;
}

export function loadCoreSettings(env: NodeJS.ProcessEnv = process.env): CoreSettings {
  const timeoutText = envText(env, "HOROSA_CORE_TIMEOUT_MS", String(DEFAULT_TIMEOUT_MS));
  if (!/^\d+$/.test(timeoutText)) {
    throw new ConfigError("HOROSA_CORE_TIMEOUT_MS 必须是十进制整数，实际 " + JSON.stringify(timeoutText));
  }
  const timeoutMs = Number(timeoutText);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 600000) {
    throw new ConfigError("HOROSA_CORE_TIMEOUT_MS 必须在 1-600000 之间，实际 " + timeoutText);
  }
  return Object.freeze({
    url: envText(env, "HOROSA_CORE_URL", DEFAULT_CORE_URL),
    pythonUrl: envText(env, "HOROSA_CORE_PYTHON_URL", DEFAULT_PYTHON_URL),
    signatureKey: (env.HOROSA_CORE_SIGNATURE_KEY ?? "").trim(),
    version: envText(env, "HOROSA_CORE_VERSION", "unconfigured"),
    timeoutMs,
    pcSourceReleaseFile: (env.HOROSA_PC_SOURCE_RELEASE_FILE ?? "").trim(),
  });
}

export function coreConfigured(settings: CoreSettings): boolean {
  return settings.signatureKey.length > 0 && settings.url.length > 0;
}
