import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHeadlessServer, type HeadlessService } from "../src/headless/server.js";
import { createLocalStore } from "../src/headless/store.js";
import type { LocalTool } from "../src/headless/toolTypes.js";

const toolToken = "test-headless-read-credential-abc";
const adminToken = "test-operator-only-credential-abcd";
const auth = { authorization: "Bearer " + toolToken };
const admin = { authorization: "Bearer " + adminToken };
const opened: { service: HeadlessService; directory: string }[] = [];
const schema = { type: "object", properties: { value: { type: "string" } }, required: ["value"], additionalProperties: false };

async function start(privateRead = false) {
  const directory = await mkdtemp(join(tmpdir(), "horosa-headless-server-"));
  const store = await createLocalStore(directory);
  const calculate = vi.fn((args) => ({ label: args.value }));
  const save = vi.fn((args) => ({ value: args.value }));
  let startedWaiting!: () => void;
  const waiting = new Promise<void>(resolve => { startedWaiting = resolve; });
  const read = { name: "read_value", title: "读样例", inputSchema: schema, run: calculate };
  const tools: LocalTool[] = [
    read,
    { name: "read_private", title: "读私人样例", inputSchema: schema, private: true, run: calculate },
    { name: "add_value", title: "写样例", inputSchema: schema, level: "additive", approval: true, run: save },
    { name: "wait_sample", title: "等待样例", inputSchema: { type: "object" }, timeoutMs: 10,
      run: async (_args, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        startedWaiting();
      }) },
  ];
  const service = await createHeadlessServer({ store, tools, toolToken, adminToken, privateRead });
  opened.push({ service, directory });
  return { app: service.app, service, store, calculate, save, waiting };
}

afterEach(async () => {
  for (const { service, directory } of opened.splice(0)) {
    await service.close();
    await rm(directory, { recursive: true, force: true });
  }
});

describe("local headless v3.15 transport", () => {
  it("uses one catalog and one result through REST and MCP, with private access opt-in", async () => {
    const { app, calculate } = await start();
    const url = "/api/v1/tools";
    expect((await app.inject({ url })).statusCode).toBe(401);
    const rest = (await app.inject({ url, headers: auth })).json();
    expect(rest.tools.find(({ name }: { name: string }) => name === "read_private")).toBeUndefined();
    const rpc = await app.inject({ method: "POST", url: "/mcp", headers: auth,
      payload: { jsonrpc: "2.0", id: 8, method: "tools/list" } });
    expect(rpc.json().result.tools).toEqual(rest.tools);
    const body = { value: "星盘" };
    const call = await app.inject({ method: "POST", url: url + "/read_value?text=0", headers: auth, payload: body });
    expect(call.json()).toEqual({ ok: true, data: { label: body.value } });
    const mcp = await app.inject({ method: "POST", url: "/mcp", headers: auth, payload:
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "read_value", arguments: body } } });
    expect(mcp.json().result).toMatchObject({ structuredContent: call.json().data, isError: false });
    expect(JSON.parse(mcp.json().result.content[0].text)).toEqual({ ok: true, data: call.json().data, untrusted: true });
    const denied = await app.inject({ method: "POST", url: url + "/read_private", headers: auth, payload: body });
    expect(denied.json().error.code).toBe("E_TOOL_DISABLED");
    expect(calculate).toHaveBeenCalledTimes(2);
    expect((await app.inject({ url, headers: { ...auth, origin: "https://example.test" } })).statusCode).toBe(403);
  });

  it("validates a write before staging it and executes once after separate operator approval", async () => {
    const { app, save } = await start();
    const call = "/api/v1/tools/add_value";
    const headers = { ...auth, "idempotency-key": "example-1" };
    const wrong = await app.inject({ method: "POST", url: call, headers, payload: { value: "样例", typo: true } });
    expect(wrong.statusCode).toBe(422);
    const payload = { value: "样例" };
    const request = await app.inject({ method: "POST", url: call, headers, payload });
    expect(request.statusCode).toBe(422);
    expect(request.json().error.code).toBe("E_APPROVAL_REQUIRED");
    const { approvalId } = request.json().data;
    const operation = { method: "POST" as const, url: "/admin/approvals/" + approvalId + "/accept", payload: {} };
    expect((await app.inject({ ...operation, headers: auth })).statusCode).toBe(401);
    const localConfigRoute = "/%61dmin/config";
    expect((await app.inject({ url: localConfigRoute, headers: auth })).statusCode).toBe(401);
    expect((await app.inject({ url: localConfigRoute, headers: admin })).statusCode).toBe(200);
    expect(save).not.toHaveBeenCalled();
    const accepted = await app.inject({ ...operation, headers: admin });
    expect(accepted.json()).toMatchObject({ ok: true, data: { value: payload.value } });
    const retry = await app.inject({ method: "POST", url: call, headers, payload });
    expect(retry.json()).toMatchObject({ ok: true, data: { value: payload.value } });
    const mismatched = await app.inject({ method: "POST", url: call, headers, payload: { value: "另一个" } });
    expect(mismatched.statusCode).toBe(409);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("uses declared tool deadlines and returns a string timeout code", async () => {
    const { app } = await start();
    const result = await app.inject({ method: "POST", url: "/api/v1/tools/wait_sample", headers: auth, payload: {} });
    expect(result.statusCode).toBe(504);
    expect(result.json()).toMatchObject({ ok: false, error: { code: "E_TOOL_TIMEOUT" } });
  });

  it("cancels active reads before draining and closing local storage", async () => {
    const { app, service, waiting } = await start();
    const calling = app.inject({ method: "POST", url: "/api/v1/tools/wait_sample",
      headers: { ...auth, "x-horosa-timeout-ms": "1800000" }, payload: {} }).then(response => response);
    await waiting;
    await service.close();
    const response = await calling;
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe("NOT_READY");
  });
});
