import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createExternalServer, EXTERNAL_TOOLS } from "../src/external/server.js";
import { moduleKinds } from "../src/catalog/modules.js";

const servers: FastifyInstance[] = [];
const dirs: string[] = [];
afterEach(async () => { await Promise.all(servers.splice(0).map((server) => server.close())); await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))); });
const authorization = "Bearer external-test";
const params = { date: "1990-05-18", time: "10:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male" };
async function setup({ aiUnavailable = false } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "horosa-external-mcp-")); dirs.push(dir);
  const sent: any[] = [];
  const referenceSent: any[] = [];
  const app = await createExternalServer({ stateFile: join(dir, "state.json"), referenceTransport: async (request) => {
    referenceSent.push(request);
    if (request.path === "/calendar/month") {
      const historical = request.body.date === "0999-02-01";
      const month = historical ? "999-02" : "2024-02";
      const days = Array.from({ length: historical ? 28 : 29 }, (_, index) => {
        const date = `${month}-${String(index + 1).padStart(2, "0")}`;
        return { date, birth: `${date} 12:00:00`, dayOfWeek: 5, day: "示例", dayGanZi: "甲子" };
      });
      return { status: 200, body: { ResultCode: 0, Result: { days } } };
    }
    if (request.path === "/gua/desc") return { status: 200, body: { ResultCode: 0, Result: { "111000": { name: "泰" } } } };
    if (request.path === "/xuanshi/microchronology") return { status: 200, body: { total: 1, items: [{ citation: "宋史·天文志" }] } };
    if (request.path === "/xuanshi/daily") return { status: 200, body: { date_key: "2026-06-01", title: "最近一期" } };
    return { status: 503, body: { code: "CORE_UNAVAILABLE" } };
  }, upstream: async (request) => {
    sent.push(request);
    if (request.path === "/me") return request.authorization === authorization
      ? { status: 200, body: { id: "verified-test-account" } }
      : { status: 401, body: { code: "UNAUTHORIZED", message: "需要有效的账号令牌" } };
    if (aiUnavailable && ["/ai/status", "/ai/analyses"].includes(request.path))
      return { status: 503, body: { code: "AI_UNAVAILABLE", message: "AI 状态暂不可用" } };
    if (request.path === "/ai/status") return request.authorization === authorization ? { status: 200, body: { configured: true } } : { status: 401, body: {} };
    if (request.path === "/charts/calculate") return { status: 200, body: { ...(request.body as object), result: { actual: true } } };
    return { status: 422, body: { code: "CORE_UNAVAILABLE", message: "真实核心暂不可用" } };
  } });
  servers.push(app);
  const rpc = (payload: unknown, token = authorization) => app.inject({ method: "POST", url: "/mcp", headers: { authorization: token, accept: "application/json, text/event-stream", "content-type": "application/json" }, payload: JSON.stringify(payload) });
  return { app, sent, referenceSent, rpc };
}

describe("v3.12 standard MCP transport over the real tool facade", () => {
  it("negotiates the upstream protocol versions, advertises tools and accepts notifications", async () => {
    const { rpc } = await setup();
    const init = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    expect(init.statusCode).toBe(200);
    expect(init.json()).toMatchObject({ jsonrpc: "2.0", id: 1, result: { protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "horosa-mobile" } } });
    const notified = await rpc({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(notified.statusCode).toBe(202); expect(notified.body).toBe("");
    const list = (await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
    expect(list.result.tools).toHaveLength(EXTERNAL_TOOLS.length);
    expect(list.result.tools.map((tool: any) => tool.name)).toContain("calculate_chart");
    for (const kind of moduleKinds()) expect(list.result.tools.map((tool: any) => tool.name)).toContain(`calculate_${kind.replace(/-/g, "_")}`);
  });

  it("REST, CLI and MCP share calculation schemas and forward only real core requests", async () => {
    const { rpc, sent, app } = await setup();
    const called = (await rpc({ jsonrpc: "2.0", id: "calc", method: "tools/call", params: { name: "calculate_bazi", arguments: { name: "张三", params } } })).json();
    expect(called.result.isError).toBe(false);
    expect(called.result.content[0].type).toBe("text");
    expect(called.result.structuredContent.data.result).toEqual({ actual: true });
    expect(sent.at(-1)).toMatchObject({ method: "POST", path: "/charts/calculate", authorization, body: { kind: "bazi", name: "张三", params } });
    const generic = await app.inject({ method: "POST", url: "/api/v1/tools/calculate_chart", headers: { authorization }, payload: { kind: "astrology", params } });
    expect(generic.statusCode).toBe(200);
    expect(generic.json().data.kind).toBe("astrology");
    const invalid = (await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "calculate_bazi", arguments: { params: { ...params, options: { unlisted: true } } } } })).json();
    expect(invalid.error.code).toBe(-32602);
    expect(sent.filter((request) => request.path === "/charts/calculate").at(-1)?.body).not.toHaveProperty("params.options.unlisted");
  });

  it("exposes the four public read tools through the authenticated REST and MCP executor", async () => {
    const { app, rpc, referenceSent } = await setup();
    const tools = (await rpc({ jsonrpc: "2.0", id: "list", method: "tools/list" })).json().result.tools;
    for (const name of ["list_techniques", "get_lunar_month", "get_reference", "browse_xuanshi"])
      expect(tools.find((tool: any) => tool.name === name)?.annotations.readOnlyHint).toBe(true);
    const rest = (name: string, payload: object, token = authorization) => app.inject({
      method: "POST", url: `/api/v1/tools/${name}`, headers: { authorization: token }, payload,
    });
    const catalog = (await rest("list_techniques", { query: "八字" })).json();
    expect(catalog.data.items).toContainEqual(expect.objectContaining({ key: "bazi", tool: "calculate_bazi" }));
    const denied = await rest("get_lunar_month", { month: "2024-02" }, "Bearer invalid");
    expect(denied.statusCode).toBe(401);
    expect(referenceSent).toHaveLength(0);
    const month = (await rest("get_lunar_month", { month: "2024-02" })).json();
    expect(month.data).toMatchObject({ month: "2024-02", days: 29 });
    expect(JSON.parse(month.data.content)[0]).toMatchObject({ date: "2024-02-01", dayOfWeek: 4 });
    expect(referenceSent[0]).toMatchObject({ path: "/calendar/month", body: { date: "2024-02-01", ad: 1, zone: "+08:00", lon: "120e00" } });
    expect(referenceSent[0]).not.toHaveProperty("authorization");
    const gua = (await rpc({ jsonrpc: "2.0", id: "gua", method: "tools/call", params: {
      name: "get_reference", arguments: { table: "guasym", yao: "111000" },
    } })).json();
    expect(gua.result.isError).toBe(false);
    expect(JSON.parse(gua.result.structuredContent.data.content)["本卦"]).toEqual({ name: "泰" });
    expect(referenceSent.at(-1)?.body.name).toContain("111000");
    const browse = await rest("browse_xuanshi", { view: "microchronology", history: "宋史", limit: 3 });
    expect(browse.json().data.content).toContain("宋史");
    expect(referenceSent.at(-1)).toMatchObject({ path: "/xuanshi/microchronology", body: { history: "宋史", limit: 3 } });
    const invalid = await rest("browse_xuanshi", { view: "summary", period: "https://example.test", endpoint: "/admin" });
    expect(invalid.statusCode).toBe(400);
    expect((await rest("get_lunar_month", { month: "2024-02", lon: "180w01" })).statusCode).toBe(400);
    expect((await rest("browse_xuanshi", { view: "daily", date: "2024-02-30" })).statusCode).toBe(400);
    expect(referenceSent).toHaveLength(3);
    const daily = await rest("browse_xuanshi", { view: "daily", date: "2024-02-29" });
    expect(JSON.parse(daily.json().data.content)).toEqual({ date: "2024-02-29", found: false });
    expect(referenceSent.at(-1)).toMatchObject({ path: "/xuanshi/daily", body: { date_key: "2024-02-29" } });
    const historical = await rest("get_lunar_month", { month: "0999-02" });
    expect(historical.json().data.days).toBe(28);
    expect(JSON.parse(historical.json().data.content)[0]).toMatchObject({ date: "0999-02-01", birth: "0999-02-01 12:00:00" });
  });

  it("preserves tool failures, protocol errors and authentication boundaries", async () => {
    const { rpc, app } = await setup();
    const failure = (await rpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_records", arguments: {} } })).json();
    expect(failure.result.isError).toBe(true);
    expect(failure.result.content[0].text).toContain("CORE_UNAVAILABLE");
    expect((await rpc({ jsonrpc: "2.0", id: 2, method: "unknown" })).json().error.code).toBe(-32601);
    expect((await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "delete_record" } })).json().error.code).toBe(-32602);
    expect((await rpc([])).json().error.code).toBe(-32600);
    expect((await app.inject({ method: "POST", url: "/mcp", payload: { jsonrpc: "2.0", id: 1, method: "tools/list" } })).statusCode).toBe(401);
  });

  it("authenticates discovery, calculation and local-reference reads independently of AI status", async () => {
    const { app, rpc, sent, referenceSent } = await setup({ aiUnavailable: true });
    for (const url of ["/api/v1", "/api/v1/tools", "/api/v1/openapi.json"]) {
      expect((await app.inject({ method: "GET", url, headers: { authorization } })).statusCode).toBe(200);
      expect((await app.inject({ method: "GET", url, headers: { authorization: "Bearer invalid" } })).statusCode).toBe(401);
    }
    expect((await rpc({ jsonrpc: "2.0", id: "init", method: "initialize", params: { protocolVersion: "2025-11-25" } })).statusCode).toBe(200);
    expect((await rpc({ jsonrpc: "2.0", id: "list", method: "tools/list" }, "Bearer invalid")).statusCode).toBe(401);
    const monthCall = { jsonrpc: "2.0", id: "month", method: "tools/call", params: { name: "get_lunar_month", arguments: { month: "2024-02" } } };
    expect((await rpc(monthCall, "Bearer invalid")).statusCode).toBe(401);
    expect(referenceSent).toHaveLength(0);
    const before = sent.length;
    expect((await rpc(monthCall)).json().result.structuredContent.data.days).toBe(29);
    expect(sent.slice(before).map(request => request.path)).toEqual(["/me"]);
    const read = await app.inject({ method: "POST", url: "/api/v1/tools/get_reference", headers: { authorization }, payload: { table: "guasym", yao: "111000" } });
    expect(read.statusCode).toBe(200);
    const calculate = await app.inject({ method: "POST", url: "/api/v1/tools/calculate_bazi", headers: { authorization }, payload: { params } });
    expect(calculate.statusCode).toBe(200);
    const analysis = await rpc({ jsonrpc: "2.0", id: "analysis", method: "tools/call", params: { name: "list_tasks", arguments: {} } });
    expect(analysis.json().result).toMatchObject({ isError: true, structuredContent: { error: { code: "AI_UNAVAILABLE" } } });
    expect(sent.map(request => request.path)).not.toContain("/ai/status");
  });

  it("forwards signed historical dates for both people without changing their calendar labels", async () => {
    const { rpc, sent } = await setup();
    const historical = { ...params, date: "-0300-07-05", options: { secondDate: "-0290-08-16", secondTime: "08:30:00", secondZone: "+08:00", secondLatitude: 31.2, secondLongitude: 121.5, secondGender: "female" } };
    const called = (await rpc({ jsonrpc: "2.0", id: "bce", method: "tools/call", params: { name: "calculate_synastry", arguments: { params: historical } } })).json();
    expect(called.result?.isError).toBe(false);
    expect(sent.at(-1)).toMatchObject({ method: "POST", path: "/charts/calculate", body: { kind: "synastry", params: historical } });
  });
  it("admits five-digit common and option dates through the shared MCP/REST schemas", async () => {
    const { rpc, sent, app } = await setup();
    const wide = { ...params, date: "10001-03-15" };
    const called = (await rpc({ jsonrpc:"2.0",id:"wide",method:"tools/call",params:{name:"calculate_taiyi",arguments:{params:wide}} })).json();
    expect(called.result?.isError).toBe(false); expect(sent.at(-1)?.body.params.date).toBe(wide.date);
    const other = { ...params, date:"-12000-01-01", options:{ secondDate:"10001-03-15",secondTime:"12:00:00",secondZone:"+08:00",secondLatitude:30,secondLongitude:120,secondGender:"female" } };
    const paired = await app.inject({method:"POST",url:"/api/v1/tools/calculate_synastry",headers:{authorization},payload:{params:other}});
    expect(paired.statusCode).toBe(200); expect(sent.at(-1)?.body.params).toEqual(other);
    const tools=(await rpc({jsonrpc:"2.0",id:"catalog",method:"tools/list"})).json().result.tools;
    expect(tools.find((t:any)=>t.name==="calculate_taiyi").inputSchema.properties.params.properties.date.maxLength).toBe(12);
    expect(tools.find((t:any)=>t.name==="calculate_synastry").inputSchema.properties.params.properties.options.properties.secondDate.maxLength).toBe(12);
  });
});
