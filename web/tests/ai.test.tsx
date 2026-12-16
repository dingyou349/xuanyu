import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import App from "../src/App";
import { prepareAiWorkspace } from "./helpers/prepare-ai-workspace";
import {
  createMaterialRecord,
  loadAdvancedSettings,
  saveAdvancedSettings,
  saveMaterials,
} from "../src/ai/aiWorkspaceStore";
import { setSession } from "../src/api";
import {
  closeAiSettings,
  openAiHistory,
  openAiSettingsTab,
  openAiTaskCenter,
} from "./helpers/aiWorkspaceNavigation";

const session = (id = "A") => ({
  accessToken: `token-${id}`,
  refreshToken: `refresh-${id}`,
  expiresIn: 900,
  user: {
    id,
    email: `${id}@test.cn`,
    displayName: id,
    role: "USER" as const,
    status: "ACTIVE" as const,
  },
});

const job = (status = "SUCCEEDED", extra: Record<string, unknown> = {}) => ({
  id: "job",
  status,
  sourceChartIds: ["1"],
  sourceSummaries: [],
  question: "分析局法",
  template: "general",
  providerLabel: "测试服务",
  model: "configured-model",
  promptVersion: "horosa-facts-v1",
  createdAt: "2026-10-02T00:00:00Z",
  ...(status === "SUCCEEDED" ? { output: "实际分析结果" } : {}),
  ...extra,
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function abortableFetch(promise: Promise<Response>, signal?: AbortSignal | null): Promise<Response> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  return new Promise<Response>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (res) => {
        signal.removeEventListener("abort", onAbort);
        resolve(res);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

function sseResponse(text: string) {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(
        new TextEncoder().encode(
          `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`,
        ),
      );
      controller.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

beforeAll(prepareAiWorkspace, 120_000);
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubEnv("VITE_CLOUD_ARCHIVES_ENABLED", "true");
  vi.stubEnv("VITE_CLOUD_LEGACY_JOBS_ENABLED", "true");
});
afterEach(() => {
  setSession(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function server(
  options: {
    configured?: boolean;
    failTurn?: boolean;
    pendingTurn?: Promise<Response>;
    historyJobs?: any[];
    conversations?: any[];
    output?: string;
  } = {},
) {
  setSession(session());
  const submissions: any[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (url.endsWith("/modules")) return Response.json([]);
    if (url.endsWith("/ai/mode")) return Response.json({ mode: "legacy", paused: false });
    if (url.endsWith("/charts/summaries")) return Response.json([]);
    if (url.includes("/ai/status")) {
      return Response.json(
        options.configured === false
          ? { configured: false, trialAvailable: false }
          : {
              configured: true,
              providerLabel: "测试服务",
              model: "configured-model",
              models: ["configured-model"],
            },
      );
    }
    if (url.includes("/ai/models")) {
      return Response.json({
        items:
          options.configured === false
            ? []
            : [{ id: "configured-model", displayName: "configured-model", provider: "测试服务" }],
      });
    }
    if (url.endsWith("/ai/conversations")) return Response.json(options.conversations ?? []);
    if (url.endsWith("/api/v2/ai/agent/turn") && init.method === "POST") {
      submissions.push(JSON.parse(init.body as string));
      if (options.pendingTurn) return abortableFetch(options.pendingTurn, init.signal);
      if (options.failTurn) {
        return Response.json(
          { message: "AI_PROVIDER_ERROR" },
          { status: 502 },
        );
      }
      return sseResponse(options.output ?? "实际分析结果");
    }
    if (url.endsWith("/ai/analyses")) return Response.json(options.historyJobs ?? []);
    if (url.endsWith("/ai/analyses/job")) {
      return Response.json(options.historyJobs?.[0] ?? job());
    }
    return Response.json({ coreConfigured: true });
  });
  return {
    submissions: () => submissions,
  };
}

async function openAskHub() {
  render(<App />);
  await screen.findByRole("region", { name: "灵枢智能体中枢" });
}

async function waitForServerModel(name = "configured-model") {
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "切换推演模型" })).toHaveTextContent(name);
  });
}

async function sendPrompt(question: string) {
  const input = screen.getByRole("textbox", { name: "输入研判问题" });
  fireEvent.change(input, { target: { value: question } });
  const send = await screen.findByRole("button", { name: "发送消息" });
  await waitFor(() => expect(send).toBeEnabled());
  await act(async () => {
    fireEvent.click(send);
  });
}

it("uses own metadata, one to four sources and escaped bounded input/result preview before consent", async () => {
  saveAdvancedSettings({
    ...loadAdvancedSettings(),
    materialBudgetChars: 120,
  });
  saveMaterials([
    createMaterialRecord({ name: "存档 1", content: "奇门格局甲：日干落震宫。", enabled: true }),
    createMaterialRecord({ name: "存档 2", content: "奇门格局乙：时干临景门。", enabled: true }),
    createMaterialRecord({ name: "存档 3", content: "奇门格局丙：值符加天辅星。", enabled: true }),
    createMaterialRecord({
      name: "存档 4",
      content: "<script>alert(1)</script>" + "茅山拆补局法长文本".repeat(20),
      enabled: true,
    }),
    createMaterialRecord({ name: "存档 5", content: "未启用材料", enabled: false }),
  ]);
  const s = server();
  await openAskHub();

  fireEvent.click(await screen.findByRole("button", { name: /详情|发送详情/ }));
  const detail = await screen.findByRole("region", { name: "发送预览详情" });
  expect(detail).toHaveTextContent(/启用 4 份，实际附带 \d+ 份.*已按字数上限精简/);
  expect(document.querySelector("main script")).toBeNull();
  expect(s.submissions()).toHaveLength(0);
});

it("source or refreshed hash changes reset sharing consent", async () => {
  saveMaterials([
    createMaterialRecord({ name: "存档 1", content: "奇门参数：茅山局", enabled: true }),
    createMaterialRecord({ name: "存档 2", content: "奇门参数：拆补局", enabled: true }),
  ]);
  server();
  await openAskHub();

  fireEvent.click(await screen.findByRole("button", { name: /详情|发送详情/ }));
  const detail = await screen.findByRole("region", { name: "发送预览详情" });
  expect(detail).toHaveTextContent(/启用 2 份，实际附带 2 份/);

  const settings = await openAiSettingsTab("资料与记忆");
  fireEvent.click(within(settings).getByRole("checkbox", { name: "启用资料 存档 2" }));
  await closeAiSettings();

  await waitFor(() => {
    const region = screen.getByRole("region", { name: "发送预览详情" });
    expect(region).toHaveTextContent(/启用 1 份，实际附带 1 份|已关闭附带本机资料/);
  });
});

it("unconfigured status with omitted provider fields never offers paid submission", async () => {
  const s = server({ configured: false });
  await openAskHub();
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "切换推演模型" })).toHaveTextContent("离线真盘速览");
  });
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), {
    target: { value: "分析局法" },
  });
  expect(await screen.findByRole("button", { name: "发送消息" })).toBeDisabled();
  expect(s.submissions()).toHaveLength(0);
});

it("accepted task polls to success with exact hash and explicit sharing, without resubmission", async () => {
  const s = server();
  await openAskHub();
  await waitForServerModel();
  await sendPrompt("分析局法");
  expect(await screen.findByText("实际分析结果")).toBeVisible();
  expect(s.submissions()).toHaveLength(1);
  expect(s.submissions()[0].messages.at(-1)?.content).toBe("分析局法");
});

it("failed analysis requires explicit new preview and submission", async () => {
  const s = server({ failTurn: true });
  await openAskHub();
  await waitForServerModel();
  await sendPrompt("分析局法");
  expect(await screen.findByText(/AI_PROVIDER_ERROR/)).toBeVisible();
  expect(s.submissions()).toHaveLength(1);
  expect(await screen.findByRole("button", { name: "重新推演" })).toBeVisible();
  expect(s.submissions()).toHaveLength(1);
});

it("cancel uses DELETE and cannot be revived by late success", async () => {
  const late = deferred<Response>();
  const s = server({ pendingTurn: late.promise });
  await openAskHub();
  await waitForServerModel();
  await sendPrompt("分析局法");

  fireEvent.click(await screen.findByRole("button", { name: "停止生成" }));
  expect(
    await screen.findByText(/已停止等待，模型请求结果可能未知|未完成 · 用户停止/),
  ).toBeVisible();

  await act(async () => {
    late.resolve(sseResponse("取消后迟到结果"));
  });
  expect(screen.queryByText("取消后迟到结果")).toBeNull();
  expect(s.submissions()).toHaveLength(1);
});

it("successful history supports bounded follow-up parent with fresh explicit preview", async () => {
  const histSession = {
    id: "hist-1",
    title: "历史局法分析",
    createdAt: 1000,
    updatedAt: 1000,
    messages: [
      { id: "u1", role: "user" as const, content: "分析局法", createdAt: 1000 },
      { id: "a1", role: "assistant" as const, content: "实际分析结果", createdAt: 1001 },
    ],
  };
  const s = server({ conversations: [{ revision: 1, session: histSession }] });
  await openAskHub();
  await waitForServerModel();

  const drawer = await openAiHistory();
  fireEvent.click(await within(drawer).findByRole("button", { name: "历史局法分析" }));
  expect(await screen.findByText("实际分析结果")).toBeVisible();

  await sendPrompt("继续说明");
  await waitFor(() => expect(s.submissions()).toHaveLength(1));
  expect(s.submissions()[0].messages.at(-1)?.content).toBe("继续说明");
  expect(JSON.stringify(s.submissions()[0].messages ?? [])).toContain("实际分析结果");
});

it("provider markup and script-shaped facts display only as text", async () => {
  const xssSession = {
    id: "xss-1",
    title: "XSS 安全测试",
    createdAt: 1000,
    updatedAt: 1000,
    messages: [
      { id: "u1", role: "user" as const, content: "测试", createdAt: 1000 },
      {
        id: "a1",
        role: "assistant" as const,
        content: "<script>alert(1)</script><b>providerHTML</b>",
        createdAt: 1001,
      },
    ],
  };
  server({ conversations: [{ revision: 1, session: xssSession }] });
  await openAskHub();

  const drawer = await openAiHistory();
  fireEvent.click(await within(drawer).findByRole("button", { name: "XSS 安全测试" }));
  const output = await screen.findByText("<script>alert(1)</script><b>providerHTML</b>");
  expect(output).toBeVisible();
  expect(output.querySelector("script, b")).toBeNull();
});

it.each(["preview", "poll", "history", "sources"] as const)(
  "account generation discards late %s and clears previous AI state",
  async (phase) => {
    setSession(session("A"));
    const late = deferred<Response>();
    let entered = false;
    let aStatusCalls = 0;
    let aAnalysesCalls = 0;

    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      const auth = new Headers(init.headers).get("Authorization");
      const isA = auth === "Bearer token-A";

      if (url.endsWith("/modules")) return Response.json([]);
      if (url.endsWith("/ai/mode")) return Response.json({ mode: "legacy", paused: false });
      if (url.endsWith("/charts/summaries")) return Response.json([]);
      if (url.endsWith("/ai/conversations")) return Response.json([]);
      if (url.includes("/ai/status")) {
        if (phase === "sources" && isA && ++aStatusCalls >= 1) {
          entered = true;
          return late.promise;
        }
        return Response.json({
          configured: true,
          providerLabel: "测试服务",
          model: isA ? "model-A" : "model-B",
          models: [isA ? "model-A" : "model-B"],
        });
      }
      if (url.includes("/ai/models")) {
        return Response.json({
          items: [{ id: isA ? "model-A" : "model-B", displayName: isA ? "model-A" : "model-B" }],
        });
      }
      if (url.endsWith("/api/v2/ai/agent/turn") && init.method === "POST") {
        if (phase === "preview" && isA) {
          entered = true;
          return late.promise;
        }
        return sseResponse(isA ? "A 分析" : "B 分析");
      }
      if (url.endsWith("/ai/analyses/job") && init.method === "GET") {
        if (phase === "poll" && isA) {
          entered = true;
          return late.promise;
        }
        return Response.json(job("SUCCEEDED", { output: isA ? "A 详情" : "B 详情" }));
      }
      if (url.endsWith("/ai/analyses") && init.method === "GET") {
        if (phase === "history" && isA && ++aAnalysesCalls >= 2) {
          entered = true;
          return late.promise;
        }
        return Response.json([
          job("SUCCEEDED", { question: isA ? "账号 A 任务" : "账号 B 任务" }),
        ]);
      }
      return Response.json({ coreConfigured: true });
    });

    await openAskHub();

    if (phase === "preview") {
      await waitForServerModel("model-A");
      await sendPrompt("分析局法");
    } else if (phase === "history") {
      await openAiTaskCenter();
    } else if (phase === "poll") {
      const taskCenter = await openAiTaskCenter();
      fireEvent.click(await within(taskCenter).findByRole("button", { name: "查看分析 账号 A 任务" }));
    }

    await waitFor(() => expect(entered).toBe(true));

    await act(async () => {
      setSession(session("B"));
    });

    await waitForServerModel("model-B");

    if (phase === "history" || phase === "poll") {
      const dialog = screen.queryByRole("dialog", { name: "任务中心" }) ?? (await openAiTaskCenter());
      expect(await within(dialog).findByText("账号 B 任务")).toBeVisible();
    }

    await act(async () => {
      if (phase === "sources") {
        late.resolve(
          Response.json({
            configured: true,
            providerLabel: "旧",
            model: "旧用户分析",
            models: ["旧用户分析"],
          }),
        );
      } else if (phase === "preview") {
        late.resolve(sseResponse("旧用户分析"));
      } else if (phase === "poll") {
        late.resolve(Response.json(job("SUCCEEDED", { output: "旧用户分析" })));
      } else {
        late.resolve(Response.json([job("SUCCEEDED", { question: "旧用户分析" })]));
      }
    });

    expect(screen.queryByText("旧用户分析")).toBeNull();
  },
);
