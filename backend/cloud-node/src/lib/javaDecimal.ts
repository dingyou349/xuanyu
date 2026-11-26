// Java BigDecimal#toString() 等价的数字文本规范化（B8-9 精度对齐）。
//
// 为什么需要：Spring 侧 Jackson 开了 USE_BIG_DECIMAL_FOR_FLOATS（backend/src/main/java/com/horosa/mobile/JsonPrecision.java:11-17），
// 浮点全部读成 BigDecimal，输出时走 BigDecimal.toString()：核心返回的 -7.060185185185186E-4
// 到了 Spring 响应体里是 -0.0007060185185185186。Node 若把核心原文直接透传，同一次请求的
// 响应就会与 Spring 差几个字节（B8-9 实测 b17 差 7 字节、pd-B 差 2 字节，见
// docs/architecture/2026-10-23-b8-9-core-proxy-fix.md）。
//
// 语义表由 Java 17 实测得到（.artifacts/parity57/NumProbe.java / NumProbe2.java）：
//   1.0 => 1.0        1.50 => 1.50      100 => 100       123.000 => 123.000
//   0.000001 => 0.000001                 0.0000001 => 1E-7
//   -7.060185185185186E-4 => -0.0007060185185185186
//   9.535116856795867E-5 => 0.00009535116856795867
//   1e2 => 1E+2       1E5 => 1E+5       -1.5E+3 => -1.5E+3   1e400 => 1E+400
//   -0.0 => 0.0       -0 => 0          0e5 => 0E+5         0.000 => 0.000
//   0E+0 => 0         1e-400 => 1E-400 -0.0E-7 => 0E-8
// 规则（OpenJDK BigDecimal#layoutChars）：
//   precision = 有效数字位数（去掉前导 0），scale = 小数位数 - 指数，adjusted = precision - scale - 1；
//   scale >= 0 && adjusted >= -6 时用平记法（1.0 / 123.000 / 0.000001），否则科学记法（1E-7 / 1E+2）；
//   BigDecimal 没有负零，zero 的写法只由 scale 决定。
import { apiErrors } from "../errors.js";

/** Java int 范围（BigDecimal 的 scale 必须落在 int 内，越界时 new BigDecimal 抛异常 → Spring 400）。 */
const INT_MAX = 2147483647;
const INT_MIN = -2147483648;

/**
 * 平记法展开护栏。Java 会老老实实打印 100 万位小数，这里给内存设上限：
 * 超过这个长度的平记法退化为科学记法（真实核心响应 scale 均 < 30，不会触发；见文档已知边界）。
 */
const MAX_PLAIN_LENGTH = 1024 * 1024;

const DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

/**
 * 数值是否为 0（等价于 `BigDecimal#signum() == 0`）：0、0.0、0.000、0E+5、0e-3 都算。
 * 用于 CoreTransport 的 ResultCode 判定（src/services/coreProxy.ts）。
 */
export function isZeroDecimal(text: string): boolean {
  const matched = DECIMAL_PATTERN.exec(text);
  if (matched === null) return false;
  return /^0+$/.test((matched[2] as string) + (matched[3] ?? ""));
}

/**
 * 把一个合法 JSON 数字字面量转成 Java `new BigDecimal(literal).toString()` 的文本。
 * 非法/越界字面量按 Jackson 的口径抛 400 INVALID_INPUT。
 *
 * 真值 fixture：test/fixtures/java-bigdecimal.json（由 JDK 17 的 GenFixture.java 生成，
 * test/java-decimal.test.ts 逐条断言；改这里的规则必须先让 fixture 变绿）。
 */
export function javaBigDecimalToString(token: string): string {
  const raw = token;
  const matched = DECIMAL_PATTERN.exec(raw);
  if (matched === null) throw apiErrors.invalidInput();
  const negative = matched[1] === "-";
  const intPart = matched[2] as string;
  const fracPart = matched[3] ?? "";
  const exponentText = matched[4];
  const exponent = exponentText === undefined ? 0 : Number(exponentText);
  // Java BigDecimal(String) 把指数当 int 解析：超出 int 抛 NumberFormatException("Exponent overflow")，
  // 于是 Spring 侧是 400；scale 溢出 int 抛 "Scale out of range"，同样 400。
  if (!Number.isSafeInteger(exponent) || exponent > INT_MAX || exponent < INT_MIN) throw apiErrors.invalidInput();
  const scale = fracPart.length - exponent;
  if (!Number.isSafeInteger(scale) || scale > INT_MAX || scale < INT_MIN) throw apiErrors.invalidInput();
  let digits = intPart + fracPart;
  while (digits.length > 1 && digits.startsWith("0")) digits = digits.slice(1);
  const isZero = /^0+$/.test(digits);
  if (isZero) return zeroText(scale);
  const precision = digits.length;
  const adjusted = precision - scale - 1;
  const sign = negative ? "-" : "";
  if (scale >= 0 && adjusted >= -6) {
    if (scale === 0) return sign + digits;
    if (precision > scale) return sign + digits.slice(0, precision - scale) + "." + digits.slice(precision - scale);
    if (scale + 1 > MAX_PLAIN_LENGTH) return scientificText(sign, digits, adjusted);
    return sign + "0." + "0".repeat(scale - precision) + digits;
  }
  return scientificText(sign, digits, adjusted);
}

/** 零同样走 adjusted 分支：scale 0~6 是平记法（0.000000），再大就走科学记法（0E-8）。 */
function zeroText(scale: number): string {
  const adjusted = -scale;
  if (scale >= 0 && adjusted >= -6) return scale === 0 ? "0" : "0." + "0".repeat(scale);
  return adjusted < 0 ? "0E" + String(adjusted) : "0E+" + String(adjusted);
}

function scientificText(sign: string, digits: string, adjusted: number): string {
  const mantissa = digits.length === 1 ? digits : digits[0] + "." + digits.slice(1);
  const power = adjusted < 0 ? "E" + String(adjusted) : "E+" + String(adjusted);
  return sign + mantissa + power;
}
