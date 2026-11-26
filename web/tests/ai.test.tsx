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
import { setSession } from "../src/api";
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
const summary = (id: string) => ({
  id,
  name: `存档 ${id}`,
  kind: "qimen",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
    gender: "male",
    options: { qijuMethod: "maoshan" },
  },
  coreVersion: "pinned",
  calculatedAt: "2026-10-02T00:00:00Z",
  createdAt: "2026-10-02T00:00:00Z",
});
const facts =
  '{"inputs":{"options":{"qijuMethod":"maoshan"}},"result":{"qijuMethod":"chaibu"}}';
const preview = (ids = ["1"]) => ({
  sourceSummaries: ids.map((chartId) => ({
    chartId,
    kind: "qimen",
    label: "奇门遁甲",
    coreVersion: "pinned",
    facts,
    truncated: true,
  })),
  promptVersion: "horosa-facts-v1",
  previewHash: `hash-${ids.join("-")}`,
  truncated: true,
});
const job = (status = "SUCCEEDED", extra = {}) => ({
  id: "job",
  status,
  sourceChartIds: ["1"],
  sourceSummaries: preview().sourceSummaries,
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
beforeAll(prepareAiWorkspace, 120_000);
beforeEach(() => {
  // These tests exercise the optional cloud archive and legacy job workflow.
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
    terminal?: string;
    history?: any[];
    output?: string;
  } = {},
) {
  setSession(session());
  let submissions: any[] = [];
  let deleted = false;
  let polls = 0;
  let selectedIds: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/modules")) return Response.json([]);
    if (url.endsWith("/ai/mode")) return Response.json({ mode: "legacy", paused: false });
    if (url.endsWith("/charts/summaries"))
      return Response.json(["1", "2", "3", "4", "5"].map(summary));
    if (url.endsWith("/ai/status"))
      return Response.json(
        options.configured === false
          ? { configured: false }
          : {
              configured: true,
              providerLabel: "测试服务",
              model: "configured-model",
            },
      );
    if (url.endsWith("/ai/preview")) {
      selectedIds = JSON.parse(init.body as string).sourceChartIds;
      return Response.json(preview(selectedIds));
    }
    if (url.endsWith("/ai/analyses") && init.method === "POST") {
      submissions.push(JSON.parse(init.body as string));
      return Response.json(job("QUEUED"), { status: 202 });
    }
    if (url.endsWith("/ai/analyses"))
      return Response.json(options.history || []);
    if (url.endsWith("/ai/analyses/job") && init.method === "DELETE") {
      deleted = true;
      return Response.json({ ok: true });
    }
    if (url.endsWith("/ai/analyses/job")) {
      polls++;
      return Response.json(
        options.history?.find((j) => j.id === "job") ||
          job(
            options.terminal || "SUCCEEDED",
            options.output
              ? { output: options.output }
              : options.terminal === "FAILED"
                ? { errorCode: "AI_PROVIDER_ERROR" }
                : {},
          ),
      );
    }
    return Response.json({ coreConfigured: true });
  });
  return {
    submissions: () => submissions,
    deleted: () => deleted,
    polls: () => polls,
    selectedIds: () => selectedIds,
  };
}
async function open() {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "AI 解读" }));
  fireEvent.click(await screen.findByRole("button", { name: "打开技法与命盘设置" }));
  await screen.findByText("存档 1");
}
async function selectPreview() {
  fireEvent.click(screen.getByLabelText("存档 1"));
  fireEvent.click(screen.getByRole("button", { name: "预览共享事实" }));
  await screen.findByText(facts);
  fireEvent.change(screen.getByLabelText("分析问题"), {
    target: { value: "分析局法" },
  });
}
async function submit() {
  await selectPreview();
  fireEvent.click(
    screen.getByRole("checkbox", { name: /同意将预览中的命盘数据发送/ }),
  );
  fireEvent.click(screen.getByRole("button", { name: "提交分析" }));
}
async function selectHistory(name: RegExp) {
  fireEvent.click(await screen.findByRole("button", { name }));
  // Selecting a history item closes the inspector; reopen it to inspect the job.
  await waitFor(() => expect(screen.queryByRole("button", { name })).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "打开技法与命盘设置" }));
}
it("uses own metadata, one to four sources and escaped bounded input/result preview before consent", async () => {
  const s = server();
  await open();
  expect(screen.getByRole("button", { name: "预览共享事实" })).toBeDisabled();
  for (const id of ["1", "2", "3", "4"])
    fireEvent.click(screen.getByLabelText(`存档 ${id}`));
  expect(screen.getByLabelText("存档 5")).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(screen.getByRole("button", { name: "预览共享事实" }));
  await screen.findAllByText(facts);
  expect(s.selectedIds()).toEqual(["1", "2", "3", "4"]);
  fireEvent.click(screen.getByText("存档 5"));
  expect(screen.getAllByText(facts)).toHaveLength(4);
  expect(screen.getByText(/事实已截断/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("分析问题"), {
    target: { value: "分析局法" },
  });
  expect(screen.getByRole("button", { name: "提交分析" })).toBeDisabled();
  fireEvent.click(
    screen.getByRole("checkbox", { name: /同意将预览中的命盘数据发送/ }),
  );
  expect(screen.getByRole("button", { name: "提交分析" })).toBeEnabled();
});
it("source or refreshed hash changes reset sharing consent", async () => {
  server();
  await open();
  await selectPreview();
  fireEvent.click(
    screen.getByRole("checkbox", { name: /同意将预览中的命盘数据发送/ }),
  );
  fireEvent.click(screen.getByLabelText("存档 2"));
  expect(screen.getByRole("button", { name: "提交分析" })).toBeDisabled();
  expect(screen.queryByText(facts)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "预览共享事实" }));
  await screen.findAllByText(facts);
  expect(
    screen.getByRole("checkbox", { name: /同意将预览中的命盘数据发送/ }),
  ).not.toBeChecked();
});
it("unconfigured status with omitted provider fields never offers paid submission", async () => {
  const s = server({ configured: false });
  await open();
  expect(await screen.findByText(/存档分析服务尚未配置/)).toBeVisible();
  await selectPreview();
  fireEvent.click(
    screen.getByRole("checkbox", { name: /同意将预览中的命盘数据发送/ }),
  );
  expect(screen.getByRole("button", { name: "提交分析" })).toBeDisabled();
  expect(s.submissions()).toHaveLength(0);
});
it("accepted task polls to success with exact hash and explicit sharing, without resubmission", async () => {
  const s = server();
  await open();
  await submit();
  await screen.findByText("实际分析结果");
  expect(s.submissions()).toEqual([
    {
      sourceChartIds: ["1"],
      question: "分析局法",
      template: "general",
      previewHash: "hash-1",
      shareConfirmed: true,
    },
  ]);
  expect(s.polls()).toBeGreaterThan(0);
});
it("failed analysis requires explicit new preview and submission", async () => {
  const s = server({ terminal: "FAILED" });
  await open();
  await submit();
  expect(await screen.findByText(/AI_PROVIDER_ERROR/)).toBeVisible();
  expect(s.submissions()).toHaveLength(1);
  expect(screen.getByRole("button", { name: "提交分析" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "重新准备分析" }));
  expect(screen.getByRole("button", { name: "预览共享事实" })).toBeEnabled();
});
it("cancel uses DELETE and cannot be revived by late success", async () => {
  const s = server({ terminal: "RUNNING" });
  await open();
  await submit();
  fireEvent.click(await screen.findByRole("button", { name: "取消任务" }));
  expect(
    await within(screen.getByRole("region", { name: "分析任务" })).findByText(
      "已取消",
    ),
  ).toBeVisible();
  expect(s.deleted()).toBe(true);
  expect(s.submissions()).toHaveLength(1);
});
it("successful history supports bounded follow-up parent with fresh explicit preview", async () => {
  const s = server({ history: [job()] });
  await open();
  await selectHistory(/查看分析.*分析局法/);
  expect(await screen.findByText("实际分析结果")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "追问此分析" }));
  expect(screen.getByText(/追问来源/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "预览共享事实" }));
  await screen.findByText(facts);
  fireEvent.change(screen.getByLabelText("分析问题"), {
    target: { value: "继续说明" },
  });
  fireEvent.click(
    screen.getByRole("checkbox", { name: /同意将预览中的命盘数据发送/ }),
  );
  fireEvent.click(screen.getByRole("button", { name: "提交分析" }));
  await waitFor(() => expect(s.submissions()).toHaveLength(1));
  expect(s.submissions()[0].parentId).toBe("job");
});
it("provider markup and script-shaped facts display only as text", async () => {
  server({
    history: [
      job("SUCCEEDED", {
        output: "<script>alert(1)</script><b>providerHTML</b>",
      }),
    ],
  });
  await open();
  await selectHistory(/查看分析/);
  const output = await screen.findByText("<script>alert(1)</script><b>providerHTML</b>");
  expect(output).toBeVisible();
  expect(output.querySelector("script, b")).toBeNull();
});
it.each(["preview", "poll", "history", "sources"])(
  "account generation discards late %s and clears previous AI state",
  async (phase) => {
    setSession(session());
    const late = deferred<Response>();
    let entered = false;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.endsWith("/ai/mode")) return Response.json({ mode: "legacy", paused: false });
      const a =
        new Headers(init.headers).get("Authorization") === "Bearer token-A";
      if (
        a &&
        ((phase === "sources" && url.endsWith("/charts/summaries")) ||
          (phase === "history" &&
            url.endsWith("/ai/analyses") &&
            init.method === "GET") ||
          (phase === "preview" && url.endsWith("/preview")) ||
          (phase === "poll" && url.endsWith("/analyses/job")))
      ) {
        entered = true;
        return late.promise;
      }
      if (url.endsWith("/charts/summaries"))
        return Response.json(a ? [summary("1")] : [summary("B")]);
      if (url.endsWith("/ai/status"))
        return Response.json({
          configured: true,
          providerLabel: "测试服务",
          model: "configured-model",
        });
      if (url.endsWith("/preview")) return Response.json(preview());
      if (url.endsWith("/analyses") && init.method === "POST")
        return Response.json(job("QUEUED"), { status: 202 });
      return Response.json(
        url.endsWith("/analyses") || url.endsWith("/modules")
          ? []
          : { coreConfigured: true },
      );
    });
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "AI 解读" }));
    fireEvent.click(await screen.findByRole("button", { name: "打开技法与命盘设置" }));
    if (phase === "preview" || phase === "poll") {
      await screen.findByText("存档 1");
      if (phase === "poll") await submit();
      else {
        fireEvent.click(screen.getByLabelText("存档 1"));
        fireEvent.click(screen.getByRole("button", { name: "预览共享事实" }));
      }
    }
    await waitFor(() => expect(entered).toBe(true));
    act(() => setSession(session("B")));
    fireEvent.click(await screen.findByRole("button", { name: "打开技法与命盘设置" }));
    await screen.findByText("存档 B");
    await act(async () => {
      late.resolve(
        Response.json(
          phase === "preview"
            ? preview()
            : phase === "poll"
              ? job("SUCCEEDED", { output: "旧用户分析" })
              : phase === "sources"
                ? [summary("1")]
                : [job("SUCCEEDED", { output: "旧用户分析" })],
        ),
      );
    });
    expect(screen.queryByText("旧用户分析")).toBeNull();
    expect(screen.queryByText("存档 1")).toBeNull();
    expect(screen.getByLabelText("存档 B")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "提交分析" })).toBeDisabled();
  },
);
