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
import { createMaterialRecord, saveMaterials } from "../src/ai/aiWorkspaceStore";
import { setSession } from "../src/api";
import {
  closeAiHistory,
  closeAiSettings,
  openAiHistory,
  openAiSettingsTab,
  openAiTaskCenter,
} from "./helpers/aiWorkspaceNavigation";

const session = {
  accessToken: "token",
  refreshToken: "refresh",
  expiresIn: 900,
  user: {
    id: "A",
    email: "a@test.cn",
    displayName: "A",
    role: "USER" as const,
    status: "ACTIVE" as const,
  },
};

const source = {
  id: "source",
  kind: "qimen",
  name: "本人存档",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
    gender: "male",
  },
  coreVersion: "pinned",
  calculatedAt: "2026-10-02T00:00:00Z",
};

const scriptFact = '{"inputs":{},"result":{"note":"<script>事实</script>"}}';

const job = (status: string, extra: Record<string, unknown> = {}) => ({
  id: "job",
  status,
  sourceChartIds: ["source"],
  sourceSummaries: [
    {
      chartId: "source",
      kind: "qimen",
      label: "奇门遁甲",
      coreVersion: "pinned",
      facts: scriptFact,
      truncated: false,
    },
  ],
  question: "问题",
  template: "general",
  providerLabel: "服务",
  model: "configured-model",
  promptVersion: "horosa-facts-v1",
  createdAt: "2026-10-02T00:00:00Z",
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
  handler?: (url: string, init: RequestInit) => Promise<Response> | undefined,
) {
  setSession(session);
  let posts = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const result = handler?.(url, init);
    if (result) return result;
    if (url.endsWith("/modules")) return Response.json([]);
    if (url.endsWith("/ai/mode")) return Response.json({ mode: "legacy", paused: false });
    if (url.endsWith("/charts/summaries")) return Response.json([source]);
    if (url.includes("/ai/status")) {
      return Response.json({
        configured: true,
        providerLabel: "服务",
        model: "configured-model",
        models: ["configured-model"],
      });
    }
    if (url.includes("/ai/models")) {
      return Response.json({
        items: [{ id: "configured-model", displayName: "configured-model", provider: "服务" }],
      });
    }
    if (url.endsWith("/ai/conversations")) return Response.json([]);
    if (url.endsWith("/api/v2/ai/agent/turn") && init.method === "POST") {
      posts++;
      return sseResponse("分析结果");
    }
    if (url.endsWith("/ai/analyses/job")) return Response.json(job("RUNNING"));
    if (url.endsWith("/ai/analyses")) return Response.json([job("RUNNING")]);
    return Response.json({ coreConfigured: true });
  });
  return () => posts;
}

async function openAskHub() {
  render(<App />);
  await screen.findByRole("region", { name: "灵枢智能体中枢" });
}

it("failed cancellation offers safe status query recovery without new paid POST", async () => {
  const pendingTurn = deferred<Response>();
  let analysesFail = false;
  let posts = 0;
  const count = server((url, init) => {
    if (url.endsWith("/api/v2/ai/agent/turn") && init.method === "POST") {
      posts++;
      return abortableFetch(pendingTurn.promise, init.signal);
    }
    if (url.endsWith("/ai/analyses") && init.method === "GET") {
      if (analysesFail) {
        return Promise.resolve(
          Response.json({ message: "网络暂不可用" }, { status: 503 }),
        );
      }
      return Promise.resolve(Response.json([job("RUNNING")]));
    }
  });

  await openAskHub();
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "切换推演模型" })).toHaveTextContent("configured-model");
  });
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), {
    target: { value: "请分析当前命盘走势" },
  });
  const send = await screen.findByRole("button", { name: "发送消息" });
  await waitFor(() => expect(send).toBeEnabled());
  fireEvent.click(send);

  const stop = await screen.findByRole("button", { name: "停止生成" });
  fireEvent.click(stop);
  expect(await screen.findByText(/已停止等待，模型请求结果可能未知/)).toBeVisible();
  expect(posts).toBe(1);

  analysesFail = true;
  const taskCenter = await openAiTaskCenter();
  expect(await within(taskCenter).findByText(/更新失败，显示上次读取的记录|任务读取失败/)).toBeVisible();
  const refresh = within(taskCenter).getByRole("button", { name: "刷新" });
  expect(refresh).toBeVisible();

  analysesFail = false;
  fireEvent.click(refresh);
  expect(await within(taskCenter).findByRole("button", { name: "查看分析 问题" })).toBeVisible();
  expect(posts).toBe(1);
  expect(count()).toBe(0);
});

it("cancellation discards already pending successful poll output", async () => {
  const late = deferred<Response>();
  let entered = false;
  let posts = 0;
  server((url, init) => {
    if (url.endsWith("/api/v2/ai/agent/turn") && init.method === "POST") {
      posts++;
      entered = true;
      return abortableFetch(late.promise, init.signal);
    }
  });

  await openAskHub();
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "切换推演模型" })).toHaveTextContent("configured-model");
  });
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), {
    target: { value: "分析运势" },
  });
  const send = await screen.findByRole("button", { name: "发送消息" });
  await waitFor(() => expect(send).toBeEnabled());
  fireEvent.click(send);

  await waitFor(() => expect(entered).toBe(true));
  fireEvent.click(await screen.findByRole("button", { name: "停止生成" }));
  expect(
    await screen.findByText(/已停止等待，模型请求结果可能未知|未完成 · 用户停止/),
  ).toBeVisible();

  await act(async () => {
    late.resolve(sseResponse("取消后迟到结果"));
  });
  expect(screen.queryByText("取消后迟到结果")).toBeNull();
  expect(posts).toBe(1);
});

it("terminal history deletion removes record, sources do not load full chart results", async () => {
  const failedSession = {
    id: "failed-session",
    title: "中断分析记录",
    createdAt: 1000,
    updatedAt: 1000,
    messages: [
      { id: "u1", role: "user" as const, content: "问题", createdAt: 1000 },
      {
        id: "a1",
        role: "assistant" as const,
        content: "AI_INTERRUPTED",
        createdAt: 1001,
        partial: true,
      },
    ],
  };

  server((url, init) => {
    if (url.endsWith("/ai/conversations")) {
      return Promise.resolve(
        Response.json([{ revision: 1, session: failedSession }]),
      );
    }
    if (url.endsWith("/ai/analyses") && init.method === "GET") {
      return Promise.resolve(
        Response.json([job("FAILED", { errorCode: "AI_INTERRUPTED" })]),
      );
    }
    if (url.endsWith("/ai/analyses/job") && init.method === "GET") {
      return Promise.resolve(
        Response.json(job("FAILED", { errorCode: "AI_INTERRUPTED" })),
      );
    }
    if (url.endsWith("/charts/source")) {
      throw new Error("metadata selection must not load raw chart");
    }
  });

  await openAskHub();
  const drawer = await openAiHistory();
  fireEvent.click(await within(drawer).findByRole("button", { name: "中断分析记录" }));
  expect(await screen.findByText("AI_INTERRUPTED")).toBeVisible();

  const drawerAgain = await openAiHistory();
  fireEvent.click(within(drawerAgain).getByRole("button", { name: "对话操作 中断分析记录" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "归档" }));
  await waitFor(() => {
    expect(within(drawerAgain).queryByRole("button", { name: "中断分析记录" })).toBeNull();
  });
  await closeAiHistory();

  const taskCenter = await openAiTaskCenter();
  fireEvent.click(within(taskCenter).getByRole("button", { name: "查看分析 问题" }));
  const detail = await screen.findByRole("dialog", { name: "技法与排盘设置" });
  expect(within(detail).getByText("任务详情：问题")).toBeVisible();
});

it("preview consent is bound to a newly fetched hash and facts remain pure text", async () => {
  const rec1 = createMaterialRecord({
    name: "剧本事实",
    content: scriptFact,
    enabled: true,
  });
  const rec2 = createMaterialRecord({
    name: "补充资料",
    content: "补充命理笔记",
    enabled: false,
  });
  saveMaterials([rec1, rec2]);
  server();

  await openAskHub();
  fireEvent.click(await screen.findByRole("button", { name: /详情|发送详情/ }));
  const detail = await screen.findByRole("region", { name: "发送预览详情" });
  expect(within(detail).getByText(/启用 1 份，实际附带 1 份/)).toBeVisible();
  expect(document.querySelector("main script")).toBeNull();

  const settings = await openAiSettingsTab("资料与记忆");
  expect(await within(settings).findByText(scriptFact)).toBeVisible();
  fireEvent.click(within(settings).getByRole("checkbox", { name: "启用资料 剧本事实" }));
  await closeAiSettings();

  await waitFor(() => {
    const region = screen.getByRole("region", { name: "发送预览详情" });
    expect(region).toHaveTextContent(/启用 0 份，实际附带 0 份|已关闭附带本机资料/);
  });
  expect(document.querySelector("main script")).toBeNull();
});

it("reopening the same running history task restarts polling while discarding its pending old GET", async () => {
  const pending = deferred<Response>();
  let gets = 0;
  let completed = false;
  const paidPosts = server((url, init) => {
    if (url.endsWith("/ai/analyses") && init.method === "GET") {
      return Promise.resolve(Response.json([job("RUNNING")]));
    }
    if (url.endsWith("/ai/analyses/job") && init.method === "GET") {
      gets++;
      if (gets === 1) return pending.promise;
      return Promise.resolve(
        Response.json(
          completed
            ? job("SUCCEEDED", { output: "重新打开后的完成结果" })
            : job("RUNNING"),
        ),
      );
    }
  });

  await openAskHub();
  const taskCenter = await openAiTaskCenter();
  const viewBtn = await within(taskCenter).findByRole("button", { name: "查看分析 问题" });
  fireEvent.click(viewBtn);
  await waitFor(() => expect(gets).toBe(1));

  completed = true;
  fireEvent.click(viewBtn);
  await waitFor(() => expect(gets).toBe(2));

  await act(async () => {
    pending.resolve(
      Response.json(job("SUCCEEDED", { output: "失效旧轮询内容" })),
    );
  });

  expect(screen.queryByText("失效旧轮询内容")).toBeNull();
  expect(await screen.findByText("重新打开后的完成结果")).toBeVisible();
  expect(paidPosts()).toBe(0);
});
