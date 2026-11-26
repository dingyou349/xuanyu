import { describe, expect, it } from "vitest";
import { runExternalCli } from "../src/external/cli.js";

describe("external terminal request contract", () => {
  it("passes the JSON tool args and Bearer unchanged and reports tool failures", async () => {
    const requests: Array<{ url: string; init: RequestInit }> = [];
    const output: string[] = [];
    const code = await runExternalCli(["call", "preview_analysis", '{"sourceChartIds":["44444444-4444-4444-8444-444444444444","33333333-3333-4333-8333-333333333333"]}'], {
      env: { HOROSA_ACCESS_TOKEN: "test-token" }, write: (text) => output.push(text),
      request: async (url, init) => { requests.push({ url, init }); return Response.json({ ok: false, error: { code: "AI_SOURCE_UNSUPPORTED" } }, { status: 422 }); },
    });
    expect(code).toBe(1);
    expect(requests[0]?.url).toBe("http://127.0.0.1:39981/api/v1/tools/preview_analysis");
    expect(requests[0]?.init.headers).toEqual({ authorization: "Bearer test-token", "content-type": "application/json" });
    expect(JSON.parse(String(requests[0]?.init.body)).sourceChartIds[0]).toBe("44444444-4444-4444-8444-444444444444");
    expect(output.join("")).toContain("AI_SOURCE_UNSUPPORTED");
    expect(output.join("")).not.toContain("test-token");
  });
  it("fails before network for invalid JSON or missing credentials", async () => {
    let calls = 0;
    const options = { env: {}, write: () => undefined, request: async () => { calls++; return Response.json({}); } };
    expect(await runExternalCli(["tools"], options)).toBe(4);
    expect(await runExternalCli(["call", "preview_analysis", "{"], { ...options, env: { HOROSA_ACCESS_TOKEN: "test" } })).toBe(2);
    expect(calls).toBe(0);
  });
  it("requires explicit human confirmation and field selection for admin adoption", async () => {
    const requests: Array<{ url: string; init: RequestInit }> = [];
    const options = { env: { HOROSA_ACCESS_TOKEN: "user-token", HOROSA_EXTERNAL_ADMIN_TOKEN: "admin-secret" }, write: () => undefined, request: async (url: string, init: RequestInit) => { requests.push({ url, init }); return Response.json({ ok: true }); } };
    expect(await runExternalCli(["proposals", "accept", "proposal-id", "--fields", "notes"], options)).toBe(2);
    expect(requests).toHaveLength(0);
    expect(await runExternalCli(["proposals", "accept", "proposal-id", "--fields", "notes", "--yes"], options)).toBe(0);
    expect(requests[0]?.url).toBe("http://127.0.0.1:39981/api/v1/admin/proposals/proposal-id/accept");
    expect(JSON.parse(String(requests[0]?.init.body))).toEqual({ fields: ["notes"] });
    expect(requests[0]?.init.headers).toMatchObject({ "x-horosa-admin-token": "admin-secret" });
  });
  it("passes durable retry headers and consumes streamed progress to its terminal result", async () => {
    const requests: RequestInit[] = []; const output: string[] = [];
    const code = await runExternalCli(["call", "list_records", "{}", "--idempotency-key", "retry-1", "--request-id", "request-1", "--progress"], {
      env: { HOROSA_ACCESS_TOKEN: "user-token" }, write: (text) => output.push(text), request: async (_url, init) => { requests.push(init); return new Response('event: progress\ndata: {"message":"正在读取"}\n\nevent: result\ndata: {"ok":true,"data":[]}\n\n', { headers: { "content-type": "text/event-stream" } }); },
    });
    expect(code).toBe(0); expect(requests[0]?.headers).toMatchObject({ "idempotency-key": "retry-1", "x-request-id": "request-1" }); expect(output.join("\n")).toContain("正在读取");
  });
  it("prints one structured JSON line with call --data and keeps progress on stderr", async () => {
    const output: string[] = [];
    const errors: string[] = [];
    const code = await runExternalCli(["call", "list_records", "{}", "--data", "--progress"], {
      env: { HOROSA_ACCESS_TOKEN: "user-token" },
      write: (line) => output.push(line),
      writeError: (line) => errors.push(line),
      request: async () => new Response(
        'event: progress\ndata: {"message":"正在读取"}\n\nevent: result\ndata: {"ok":true,"text":"records","data":[{"name":"样例"}]}\n\n',
        { headers: { "content-type": "text/event-stream" } },
      ),
    });
    expect(code).toBe(0);
    expect(output).toEqual(['[{"name":"样例"}]']);
    expect(errors).toEqual(["正在读取"]);
  });
  it("keeps the tool exit code and sends errors to stderr with call --data", async () => {
    const output: string[] = [];
    const errors: string[] = [];
    const code = await runExternalCli(["call", "get_record", "{}", "--data"], {
      env: { HOROSA_ACCESS_TOKEN: "user-token" },
      write: (line) => output.push(line),
      writeError: (line) => errors.push(line),
      request: async () => Response.json({ ok: false, error: { code: "CHART_NOT_FOUND" } }, { status: 404 }),
    });
    expect(code).toBe(1);
    expect(output).toEqual([]);
    expect(errors.map((line) => JSON.parse(line).error.code)).toEqual(["CHART_NOT_FOUND"]);
  });
  it("uses the original client identity when cancelling a CLI request", async () => {
    let sent: RequestInit | undefined;
    const code = await runExternalCli(["cancel", "request-1", "--client-id", "desktop"], { env: { HOROSA_ACCESS_TOKEN: "user-token" }, write: () => undefined, request: async (_url, init) => { sent = init; return Response.json({ ok: true }); } });
    expect(code).toBe(0); expect(sent?.headers).toMatchObject({ "x-horosa-client-id": "desktop" });
  });
});
