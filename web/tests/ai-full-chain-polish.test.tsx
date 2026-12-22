// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderMarkdown } from "../src/xuanshi/xuanshiMarkdown";
import { clearAdmissionMemoryCache } from "../src/ai/admissionMode";
import { streamChatCompletion } from "../src/model-service/streamTransport";
import { apiV2, setSession } from "../src/api";
import { AgentTurnList } from "../src/ai/hub/AgentTurnList";

vi.mock("../src/api", async (original) => ({
  ...(await original<typeof import("../src/api")>()),
  apiV2: vi.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearAdmissionMemoryCache();
  setSession(null);
  vi.mocked(apiV2).mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CJK punctuation bold markdown rendering", () => {
  it("renders ** around Chinese quotes and brackets without leaking raw asterisks", () => {
    const html = renderMarkdown("比如**“外面热闹、里面清冷”**，以及**「天梁」**和**（偏印）**，还有**《滴天髓》**。", {
      escapeHtml: true,
    });
    expect(html).toContain("<strong>“外面热闹、里面清冷”</strong>");
    expect(html).toContain("<strong>「天梁」</strong>");
    expect(html).toContain("<strong>（偏印）</strong>");
    expect(html).toContain("<strong>《滴天髓》</strong>");
    expect(html).not.toContain("**");
  });

  it("keeps code spans untouched and escapes embedded HTML safely", () => {
    const html = renderMarkdown(
      "行内代码 `**“不解析”**` 与转义 **“<script>alert(1)</script>”**",
      { escapeHtml: true },
    );
    expect(html).toContain("<code>**“不解析”**</code>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});

describe("Guest unlimited streamChatCompletion contract", () => {
  it("auto-attaches guest trial device and explicit model in unlimited mode", async () => {
    vi.mocked(apiV2).mockResolvedValueOnce({
      mode: "commerce",
      paused: false,
      unlimited: true,
      defaultModel: "cline-pass/deepseek-v4.1-flash-1214",
      guestTrial: { enabled: true, dailyLimit: 1_000_000, requireTurnstile: false },
    } as never);

    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
      return new Response('data: {"choices":[{"delta":{"content":"旁问与快速问策已连通"}}]}\n\ndata: [DONE]\n\n', {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const chunks: string[] = [];
    const output = await streamChatCompletion({
      mode: "server",
      serverModel: "grok-4.7",
      messages: [{ role: "user", content: "测试免登录流式通道" }],
      onChunk: (d) => chunks.push(d),
    });

    expect(output).toBe("旁问与快速问策已连通");
    expect(chunks.join("")).toBe("旁问与快速问策已连通");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body || "{}"));
    expect(body.model).toBe("grok-4.7");
    expect(body.trial?.device).toBeTruthy();
  });
});

describe("AgentTurnList retry passes turnId for in-place rewind", () => {
  it("invokes onRetryTurn with both turn.id and turn.query", async () => {
    const onRetryTurn = vi.fn();
    render(
      <AgentTurnList
        turns={[
          {
            id: "turn-retry-42",
            query: "帮我看看事业节奏",
            createdAt: Date.now(),
            status: "done",
            markdown: "这是**“直接结论”**。",
            synthesisCards: [],
            followups: [],
            fallbackUsed: false,
            subjectSignature: "sig-1",
          },
        ]}
        selfProfile={null}
        partnerProfile={null}
        busy={false}
        onFocusAnchor={vi.fn()}
        onRetryTurn={onRetryTurn}
        onOpenSettings={vi.fn()}
        onSaveArchive={vi.fn()}
        onExportSummary={vi.fn()}
        onActionChip={vi.fn()}
        onSelectFollowup={vi.fn()}
      />,
    );

    expect(screen.getByText("“直接结论”").tagName).toBe("STRONG");
    fireEvent.click(screen.getByRole("button", { name: "重新生成回答" }));
    await waitFor(() => {
      expect(onRetryTurn).toHaveBeenCalledWith("turn-retry-42", "帮我看看事业节奏");
    });
  });
});
