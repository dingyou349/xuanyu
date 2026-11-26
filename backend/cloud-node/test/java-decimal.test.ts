// B8-9：Java BigDecimal.toString() 口径的数字规范化（核心原样透传的数字必须与 Spring 逐字节一致）。
// 期望值一律来自 test/fixtures/java-bigdecimal.json —— JDK 17 的 new BigDecimal(token).toString() 实测输出，
// 由 .artifacts/parity57/GenFixture.java 生成；不允许手写推理出来的期望值。
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

import { canonicalText } from "../src/lib/canonical.js";
import { isZeroDecimal, javaBigDecimalToString } from "../src/lib/javaDecimal.js";
import { isRawJsonNumber, parseJsonBody, stringifyJsonTree } from "../src/lib/jsonRaw.js";
import { isIntegralNumber } from "../src/lib/jsonTree.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");

interface JavaFixture {
  readonly jdkVersion: string;
  readonly source: string;
  readonly cases: readonly { readonly input: string; readonly expected: string }[];
}

const FIXTURE = JSON.parse(readFileSync(resolve(HERE, "fixtures/java-bigdecimal.json"), "utf8")) as JavaFixture;

describe("javaBigDecimalToString：对齐 Java BigDecimal#toString() 真值", () => {
  it("fixture 每一条都相等（JDK 17." + " 实测 " + String(0) + "）", () => {
    expect(FIXTURE.cases.length).toBeGreaterThanOrEqual(30);
    for (const { input, expected } of FIXTURE.cases) {
      expect(javaBigDecimalToString(input), input).toBe(expected);
    }
  });

  it("幂等：对 Java 输出再归一化不改变文本", () => {
    for (const { input } of FIXTURE.cases) {
      const once = javaBigDecimalToString(input);
      expect(javaBigDecimalToString(once), input).toBe(once);
    }
  });

  it("指数/scale 越界按 Jackson 口径 400（BigDecimal 构造失败）", () => {
    expect(() => javaBigDecimalToString("1e999999999999999999999")).toThrowError(/请求参数不正确/);
    expect(() => javaBigDecimalToString("1e-999999999999999999999")).toThrowError(/请求参数不正确/);
    // 指数超出 int：Java 抛 "Exponent overflow"（.artifacts/parity57/NumProbe3.java 实测）
    expect(() => javaBigDecimalToString("1e2147483648")).toThrowError(/请求参数不正确/);
    expect(() => javaBigDecimalToString("-1e2147483648")).toThrowError(/请求参数不正确/);
    // 指数在 int 内但 scale 溢出：Java 抛 "Scale out of range"
    expect(() => javaBigDecimalToString("1e-2147483648")).toThrowError(/请求参数不正确/);
    // 边界内可用：1e-2147483647 => 1E-2147483647（JDK 17 实测）
    expect(javaBigDecimalToString("1e-2147483647")).toBe("1E-2147483647");
    expect(javaBigDecimalToString("1e2147483647")).toBe("1E+2147483647");
  });

  it("非数字字面量防御性拒绝（parseJsonBody 已先拦，这里不静默透传）", () => {
    expect(() => javaBigDecimalToString("1.2.3")).toThrowError(/请求参数不正确/);
    expect(() => javaBigDecimalToString("NaN")).toThrowError(/请求参数不正确/);
  });
});

describe("isZeroDecimal：等价 BigDecimal#signum() == 0", () => {
  it("零的各种写法都算零", () => {
    for (const text of ["0", "0.0", "0.000", "0E+5", "0E-8", "0e-3", "-0.0", "-0"]) {
      expect(isZeroDecimal(javaBigDecimalToString(text)), text).toBe(true);
    }
  });

  it("非零（含极小值）不算零", () => {
    for (const text of ["1", "-1", "0.1", "1E-400", "1E+400", "0.000001"]) {
      expect(isZeroDecimal(javaBigDecimalToString(text)), text).toBe(false);
    }
  });
});

describe("parseJsonBody：解析期即归一成 Java 文本", () => {
  it("请求/核心响应里的数字统一为 BigDecimal.toString() 写法", () => {
    const tree = parseJsonBody('{"a":1e-7,"b":1.0,"c":-7.060185185185186E-4,"d":100,"e":9007199254740993,"f":0.000,"g":0e5,"h":-0.0}') as Record<string, unknown>;
    const raw = (key: string): string => {
      const node = tree[key];
      if (!isRawJsonNumber(node)) throw new Error("不是数字节点：" + key);
      return node.raw;
    };
    expect(raw("a")).toBe("1E-7");
    expect(raw("b")).toBe("1.0");
    expect(raw("c")).toBe("-0.0007060185185185186");
    expect(raw("d")).toBe("100");
    expect(raw("e")).toBe("9007199254740993");
    expect(raw("f")).toBe("0.000");
    expect(raw("g")).toBe("0E+5");
    expect(raw("h")).toBe("0.0");
  });

  it("JsonNode#toString() 等价重序列化：只改数字写法，字符串/键序/null 不变", () => {
    const input = '{"z":1e-7,"m":{"b":1.0,"a":[1,2.50,null]},"s":"中文 \\u4e2d"}';
    expect(stringifyJsonTree(parseJsonBody(input))).toBe('{"z":1E-7,"m":{"b":1.0,"a":[1,2.50,null]},"s":"中文 中"}');
  });

  it("整型判定与 Java 一致：1E+2 不是 integral（DecimalNode），100 是", () => {
    const tree = parseJsonBody('{"a":1e2,"b":100,"c":1.0}') as Record<string, unknown>;
    expect(isIntegralNumber(tree.a)).toBe(false);
    expect(isIntegralNumber(tree.b)).toBe(true);
    expect(isIntegralNumber(tree.c)).toBe(false);
  });

  it("canonicalText（payloadHash 口径）在归一后的文本上仍等价 stripTrailingZeros", () => {
    const tree = parseJsonBody('{"x":1.0,"y":1e2,"z":0.000,"w":-7.060185185185186E-4}');
    // canonicalText 按 Jackson 口径对键排序（ChartController.canonical），值走 stripTrailingZeros().toString()
    expect(canonicalText(tree)).toBe('{"w":-0.0007060185185185186,"x":1,"y":1E+2,"z":0}');
  });
});

describe("反例防护：本来逐字节相等的用例不得因归一化而变化", () => {
  it("金标 b01/b13/b17 的请求体经 parse→serialize 后逐字节不变", () => {
    const goldens = JSON.parse(gunzipSync(readFileSync(resolve(REPO, "rust/server-rs/tests/goldens/bazi.json.gz"))).toString("utf8")) as {
      cases: readonly { readonly id: string; readonly request: unknown }[];
    };
    let checked = 0;
    for (const id of ["b01", "b13", "b17"]) {
      const found = goldens.cases.find((item) => item.id === id);
      if (found === undefined) throw new Error("金标缺少用例：" + id);
      const text = JSON.stringify(found.request);
      expect(stringifyJsonTree(parseJsonBody(text)), id).toBe(text);
      checked += 1;
    }
    expect(checked).toBe(3);
  });
});