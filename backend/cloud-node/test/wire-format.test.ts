import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import { rawJson, serializeWithRaw } from "../src/lib/rawJson.js";
import { createApp } from "./helpers.js";

/**
 * 验收项 ⑤：content-type / JSON 序列化保真。
 * 结论先行：JS 的 JSON.parse 往返会破坏尾零与大整数（JsonPrecision.java:11-17 的 Spring 口径），
 * 因此 Node 侧必须把 params/result/payload 当原始文本透传（src/lib/rawJson.ts 的 rawJson/serializeWithRaw）；
 * 本文件同时锁死错误体形状（{code,message}）与 413/415 口径。
 */

let app: FastifyInstance;
let smallLimitApp: FastifyInstance;

beforeAll(async () => {
  app = await createApp();
  // 把 8MiB 上限压到 64B，验证 413 映射（Limits.JSON_BYTES 在生产是 8MiB）
  smallLimitApp = await createApp({ env: { HOROSA_JSON_LIMIT_BYTES: "64" } });
});

afterAll(async () => {
  await app.close();
  await smallLimitApp.close();
});

describe("错误体形状：{ code, message } 且只有这两个键", () => {
  const cases = [
    {
      label: "400 非法 JSON 体",
      init: { method: "POST", url: "/api/v1/auth/login", payload: "{oops", headers: { "content-type": "application/json" } },
      status: 400,
      code: "INVALID_INPUT",
      message: "请求参数不正确",
    },
    {
      label: "415 不支持的 content-type",
      init: { method: "POST", url: "/api/v1/charts/calculate", payload: "<x/>", headers: { "content-type": "text/xml" } },
      status: 415,
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "请求格式不支持",
    },
    {
      label: "404 未知路径",
      init: { method: "GET", url: "/api/v1/nope" },
      status: 404,
      code: "NOT_FOUND",
      message: "记录不存在",
    },
    {
      label: "405 同路径错方法",
      init: { method: "POST", url: "/api/v1/health" },
      status: 405,
      code: "METHOD_NOT_ALLOWED",
      message: "请求方法不支持",
    },
  ] as const;

  it("逐条与 ErrorAdvice.java 的状态码 + 中文文案一致", async () => {
    for (const testCase of cases) {
      const response = await app.inject(testCase.init);
      expect(response.statusCode, testCase.label).toBe(testCase.status);
      expect(response.headers["content-type"]).toContain("application/json");
      const body = response.json() as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual(["code", "message"]);
      expect(body).toEqual({ code: testCase.code, message: testCase.message });
    }
  });

  it("413 体超限：BODY_TOO_LARGE + 请求体过大（BodyLimitFilter.java:131-140 口径）", async () => {
    const response = await smallLimitApp.inject({
      method: "POST",
      url: "/api/v1/orders",
      payload: "x".repeat(200),
      headers: { "content-type": "application/json" },
    });
    expect(response.statusCode).toBe(413);
    expect(response.json()).toEqual({ code: "BODY_TOO_LARGE", message: "请求体过大" });
  });
});

describe("敏感字段不进错误体（不泄漏上游/内部细节）", () => {
  it("400 的 message 是固定中文，不带 Fastify 内部错误文本", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: "{oops",
      headers: { "content-type": "application/json" },
    });
    expect(response.body).not.toContain("Unexpected");
    expect(response.body).not.toContain("FST_ERR");
  });
});

describe("数值/字符串保真（设计文档 §4.3 规则 1、§9.2）", () => {
  it("反例：JSON.parse 往返会丢尾零、把大整数四舍五入", () => {
    expect(JSON.stringify(JSON.parse('{"amount":1.0}'))).toBe('{"amount":1}');
    expect(JSON.stringify(JSON.parse('{"n":9007199254740993}'))).toBe('{"n":9007199254740992}');
    expect(JSON.stringify({ long: 0.1234567890123456789 })).toBe('{"long":0.12345678901234568}');
  });

  it("正例：rawJson() 原文透传，保住 1.0 / 0.10 / 大整数 / 20 位小数", () => {
    const text = serializeWithRaw({
      amount: rawJson("1.0"),
      tenth: rawJson("0.10"),
      big: rawJson("9007199254740993"),
      precise: rawJson("0.12345678901234567890"),
      nested: { result: rawJson('{"Mars":"1.0","exact":9007199254740993}') },
      plain: 42,
      label: "玄学",
    });
    expect(text).toBe(
      '{"amount":1.0,"tenth":0.10,"big":9007199254740993,"precise":0.12345678901234567890,"nested":{"result":{"Mars":"1.0","exact":9007199254740993}},"plain":42,"label":"玄学"}',
    );
  });

  it("null 必须显式输出、undefined 字段省略（Spring 默认 Jackson 口径）", () => {
    expect(serializeWithRaw({ a: null, b: undefined, c: 1 })).toBe('{"a":null,"c":1}');
    expect(serializeWithRaw({ list: [1, null, "x"] })).toBe('{"list":[1,null,"x"]}');
  });

  it("中文不转义（微信回调 '成功' 等场景）", () => {
    expect(serializeWithRaw({ message: "成功" })).toBe('{"message":"成功"}');
    expect(serializeWithRaw("中文")).toBe('"中文"');
  });

  it("health 响应的 content-type 是 application/json; charset=utf-8", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/health" });
    expect(response.headers["content-type"]).toBe("application/json; charset=utf-8");
  });
});
