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
const facts = '{"inputs":{},"result":{"note":"<script>事实</script>"}}';
const preview = {
  sourceSummaries: [
    {
      chartId: "source",
      kind: "qimen",
      label: "奇门遁甲",
      coreVersion: "pinned",
      facts,
      truncated: false,
    },
  ],
  previewHash: "HASH",
  promptVersion: "horosa-facts-v1",
  truncated: false,
};
const job = (status: string, extra = {}) => ({
  id: "job",
  status,
  sourceChartIds: ["source"],
  sourceSummaries: preview.sourceSummaries,
  question: "问题",
  template: "general",
  providerLabel: "服务",
  model: "配置模型",
  promptVersion: "horosa-facts-v1",
  createdAt: "2026-10-02T00:00:00Z",
  ...extra,
});
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}
beforeAll(prepareAiWorkspace, 120_000);
beforeEach(() => {
  vi.stubEnv("VITE_CLOUD_ARCHIVES_ENABLED", "true");
  vi.stubEnv("VITE_CLOUD_LEGACY_JOBS_ENABLED", "true");
});
afterEach(() => {
  setSession(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function server(
  handler?: (url: string, init: RequestInit) => Promise<Response> | undefined,
) {
  setSession(session);
  let posts = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const result = handler?.(url, init);
    if (result) return result;
    if (url.endsWith("/modules")) return Response.json([]);
    if (url.endsWith("/ai/mode")) return Response.json({ mode: "legacy", paused: false });
    if (url.endsWith("/charts/summaries")) return Response.json([source]);
    if (url.endsWith("/ai/status"))
      return Response.json({
        configured: true,
        providerLabel: "服务",
        model: "配置模型",
      });
    if (url.endsWith("/preview")) return Response.json(preview);
    if (url.endsWith("/analyses") && init.method === "POST") {
      posts++;
      return Response.json(job("RUNNING"), { status: 202 });
    }
    if (url.endsWith("/analyses/job") && init.method === "DELETE")
      return Response.json({ ok: true });
    if (url.endsWith("/analyses/job")) return Response.json(job("RUNNING"));
    return Response.json(
      url.endsWith("/analyses") ? [] : { coreConfigured: true },
    );
  });
  return () => posts;
}
async function openInspector() {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "AI 解读" }));
  fireEvent.click(await screen.findByRole("button", { name: "打开技法与命盘设置" }));
}
async function selectHistory() {
  fireEvent.click(await screen.findByRole("button", { name: /查看分析/ }));
  await waitFor(() => expect(screen.queryByRole("button", { name: /查看分析/ })).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "打开技法与命盘设置" }));
}
async function submit() {
  await openInspector();
  await screen.findByLabelText("本人存档");
  fireEvent.click(screen.getByLabelText("本人存档"));
  fireEvent.click(screen.getByRole("button", { name: "预览共享事实" }));
  await screen.findByText(facts);
  fireEvent.change(screen.getByLabelText("分析问题"), {
    target: { value: "问题" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /同意将预览/ }));
  fireEvent.click(screen.getByRole("button", { name: "提交分析" }));
  await screen.findByRole("button", { name: "取消任务" });
}
it("failed cancellation offers safe status query recovery without new paid POST", async () => {
  const count = server((url, init) =>
    url.endsWith("/analyses/job") && init.method === "DELETE"
      ? Promise.resolve(
          Response.json({ message: "网络暂不可用" }, { status: 503 }),
        )
      : undefined,
  );
  await submit();
  fireEvent.click(screen.getByRole("button", { name: "取消任务" }));
  await screen.findByText(/网络暂不可用/);
  expect(screen.getByRole("button", { name: "继续查询状态" })).toBeVisible();
  expect(count()).toBe(1);
});
it("cancellation discards already pending successful poll output", async () => {
  const late = deferred<Response>();
  let entered = false;
  const count = server((url, init) => {
    if (url.endsWith("/analyses/job") && init.method === "GET") {
      entered = true;
      return late.promise;
    }
  });
  await submit();
  await waitFor(() => expect(entered).toBe(true));
  fireEvent.click(screen.getByRole("button", { name: "取消任务" }));
  await within(screen.getByRole("region", { name: "分析任务" })).findByText(
    "已取消",
  );
  await act(async () =>
    late.resolve(Response.json(job("SUCCEEDED", { output: "取消后迟到结果" }))),
  );
  expect(screen.queryByText("取消后迟到结果")).toBeNull();
  expect(count()).toBe(1);
});
it("terminal history deletion removes record, sources do not load full chart results", async () => {
  let deleted = false;
  server((url, init) => {
    if (url.endsWith("/analyses") && init.method === "GET")
      return Promise.resolve(
        Response.json(
          deleted ? [] : [job("FAILED", { errorCode: "AI_INTERRUPTED" })],
        ),
      );
    if (url.endsWith("/analyses/job") && init.method === "GET")
      return Promise.resolve(
        Response.json(job("FAILED", { errorCode: "AI_INTERRUPTED" })),
      );
    if (url.endsWith("/analyses/job") && init.method === "DELETE") {
      deleted = true;
      return Promise.resolve(Response.json({ ok: true }));
    }
    if (url.endsWith("/charts/source"))
      throw Error("metadata selection must not load raw chart");
  });
  await openInspector();
  await selectHistory();
  await screen.findByText(/AI_INTERRUPTED/);
  expect(screen.queryByRole("button", { name: "追问此分析" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "删除记录" }));
  await screen.findByText("暂无分析记录。");
  expect(screen.queryByText(/AI_INTERRUPTED/)).toBeNull();
});
it("preview consent is bound to a newly fetched hash and facts remain pure text", async () => {
  let version = 0;
  server((url) =>
    url.endsWith("/preview")
      ? Promise.resolve(
          Response.json({ ...preview, previewHash: `hash-${++version}` }),
        )
      : undefined,
  );
  await openInspector();
  fireEvent.click(await screen.findByLabelText("本人存档"));
  fireEvent.click(screen.getByRole("button", { name: "预览共享事实" }));
  await screen.findByText(facts);
  fireEvent.click(screen.getByRole("checkbox", { name: /同意将预览/ }));
  fireEvent.click(screen.getByRole("button", { name: "预览共享事实" }));
  await screen.findByText(/hash-2/);
  expect(
    screen.getByRole("checkbox", { name: /同意将预览/ }),
  ).not.toBeChecked();
  expect(document.querySelector("main script")).toBeNull();
});
it("reopening the same running history task restarts polling while discarding its pending old GET", async () => {
  const pending = deferred<Response>();
  let gets = 0;
  let completed = false;
  const paidPosts = server((url, init) => {
    if (url.endsWith("/analyses") && init.method === "GET")
      return Promise.resolve(Response.json([job("RUNNING")]));
    if (url.endsWith("/analyses/job") && init.method === "GET") {
      gets++;
      if (gets === 2) return pending.promise;
      return Promise.resolve(
        Response.json(
          completed
            ? job("SUCCEEDED", { output: "重新打开后的完成结果" })
            : job("RUNNING"),
        ),
      );
    }
  });
  await openInspector();
  await selectHistory();
  await waitFor(() => expect(gets).toBe(2));
  await selectHistory();
  await waitFor(() => expect(gets).toBe(3));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /查看分析/ })).toBeEnabled(),
  );
  completed = true;
  await act(async () =>
    pending.resolve(
      Response.json(job("SUCCEEDED", { output: "失效旧轮询内容" })),
    ),
  );
  expect(screen.queryByText("失效旧轮询内容")).toBeNull();
  expect(await screen.findByText("重新打开后的完成结果")).toBeVisible();
  expect(gets).toBeGreaterThanOrEqual(4);
  expect(paidPosts()).toBe(0);
  expect(screen.queryByRole("button", { name: "取消任务" })).toBeNull();
});
