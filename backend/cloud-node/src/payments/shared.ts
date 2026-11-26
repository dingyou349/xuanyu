import { apiErrors, ApiError } from "../errors.js";

/** 所有验签/确认失败的统一出口：ProviderGateway.java:68-70 invalid()。 */
export function invalid(): ApiError {
  return apiErrors.paymentVerificationFailed();
}

/** ProviderGateway.java:76-87 uuid()：32 位 hex 原文 → 8-4-4-4-12；不匹配直接 400。 */
export function formatUuid(raw: string): string {
  if (!/^[a-fA-F0-9]{32}$/.test(raw)) throw invalid();
  return [
    raw.slice(0, 8),
    raw.slice(8, 12),
    raw.slice(12, 16),
    raw.slice(16, 20),
    raw.slice(20),
  ].join("-");
}

/**
 * 严格 Base64 解码（模拟 Java Base64.getDecoder() 的输入约束）：长度必须是 4 的倍数，
 * 字符集必须是标准字母表（允许末尾 1-2 个 '='）。解码失败返回 null，由调用方统一转 400。
 */
export function strictBase64(text: string): Buffer | null {
  if (text.length === 0 || text.length % 4 !== 0) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return null;
  const buffer = Buffer.from(text, "base64");
  return buffer.length === 0 ? null : buffer;
}

const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

/**
 * ProviderGateway.java:201-207 fen()：`new BigDecimal(decimal).movePointRight(2).intValueExact()`。
 * 语义等价实现：必须是十进制字面量（不接受科学计数法，见 docs/parity/2026-10-22-payment-parity.md 已知差异⑥），
 * 小数位超过 2 时必须全为 0（"1.500"→150 接受、"1.005"→拒绝），结果必须落在 int32 内（intValueExact 抛溢出）。
 */
export function fen(decimal: string | undefined): number {
  if (typeof decimal !== "string") throw invalid();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(decimal);
  if (match === null) throw invalid();
  const sign = match[1] === "-" ? -1n : 1n;
  const whole = match[2] ?? "";
  const fraction = match[3] ?? "";
  const overflow = fraction.slice(2);
  if (overflow !== "" && !/^0+$/.test(overflow)) throw invalid();
  const cents = BigInt(whole + fraction.slice(0, 2).padEnd(2, "0")) * sign;
  if (cents < BigInt(INT32_MIN) || cents > BigInt(INT32_MAX)) throw invalid();
  return Number(cents);
}

/**
 * AlipaySignature.rsaCheckV1 的待签名串：剔除 sign / sign_type，剔除空值，
 * 按 key 字典序，k=v 用 & 连接（UTF-8 原文，不做二次 URL 编码）。
 */
export function canonicalString(params: Readonly<Record<string, string>>): string {
  const keys = Object.keys(params)
    .filter((key) => key !== "sign" && key !== "sign_type")
    .filter((key) => (params[key] ?? "") !== "")
    .sort();
  return keys.map((key) => `${key}=${params[key] ?? ""}`).join("&");
}

export type JsonObject = Record<string, unknown>;

/** ProviderGateway.java:72-74 merchantOrder()：去掉 uuid 里的所有横线（Java replace 是字面量替换全部）。 */
export function merchantOrderNo(id: string): string {
  return id.replace(/-/g, "");
}

/**
 * 金额分 → 美元十进制串（ProviderGateway.java:209-211 amount()）：
 * `BigDecimal.valueOf(fen, 2).toPlainString()` 等价实现——定点两位、永不科学计数法、负数带前导 '-'。
 * 用整数运算避免 1990 / 100 = 19.9 的二进制浮点误差（toPlainString 是精确十进制）。
 */
export function amountOf(fenValue: number): string {
  if (!Number.isInteger(fenValue)) throw invalid();
  const negative = fenValue < 0;
  const cents = Math.abs(fenValue);
  const whole = Math.trunc(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return (negative ? "-" : "") + whole + "." + fraction;
}

/**
 * 规范化 JSON 文本：递归按键名字典序输出，供"逐字节对拍"使用。
 *
 * 为什么需要：Java 侧 pay/refund 的请求体混用 LinkedHashMap（有序）与 Map.of（**迭代顺序未定义**，
 * ImmutableCollections.MapN 每次 JVM 启动的 SALT 不同），Jackson 按 Map 迭代顺序序列化，所以
 * 生产环境里这些 body 的键顺序本身就是不稳定的。因此对拍口径是：
 * 顶层语义 + 递归排序后的 JSON 逐字节相等（微信签名覆盖原始 body，但服务端不依赖键顺序），
 * 而不是原始字节相等；这一点写进 docs/parity 的已知差异。
 */
export function canonicalJsonText(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonicalJsonText).join(",") + "]";
  if (typeof value === "object" && value !== null) {
    const node = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(node)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + canonicalJsonText(node[key]))
        .join(",") +
      "}"
    );
  }
  const text = JSON.stringify(value);
  return text === undefined ? "null" : text;
}

/** Jackson readTree + 只接受对象节点（缺失/数组/标量一律按确认失败处理，与 Java 后续 path() 取值等价）。 */
export function parseJsonObject(text: string): JsonObject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw invalid();
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw invalid();
  return parsed as JsonObject;
}

/**
 * JsonNode.path(field).asText()：字符串原样返回；数字/布尔按 Jackson asText 转文本；
 * 对象/数组/null/缺失一律空串。
 *
 * 已知偏差（B8-2b 显式登记，不改代码）：JSON 原文里的数字 `1.0` 经 JSON.parse 后变成 `1`，
 * `String(1)` 得 "1"，而 Jackson `asText()` 对 DecimalNode 保留原文本 "1.0"（digit 保真）。
 * 影响面：仅当第三方回调把**本应为字符串的字段**错发成带小数点数字时才会触发；这些字段
 * （out_trade_no、transaction_id、currency、trade_state、mchid、appid…）随后会参与
 * uuid 正则、货币码比较、订单号前缀比较等校验，偏差值通常被本身份校验直接拒为 400，
 * 不会静默落库。34 例对拍（scripts/payment-parity/run.mjs）与 Java 基准逐例一致，不含该形态。
 * 要彻底消除需自带保留 raw token 的 JSON 词法层（重写整条微信解密链），收益不成比例，故登记为偏差。
 */
export function stringField(node: JsonObject, field: string): string {
  const value = node[field];
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

/** JsonNode.path(field)：必须是对象节点，否则按确认失败处理。 */
export function objectField(node: JsonObject, field: string): JsonObject {
  const value = node[field];
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalid();
  return value as JsonObject;
}
