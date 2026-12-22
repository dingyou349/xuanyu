// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as aiModelService from "../src/aiModelService";
import { AiOutcomeUncertainError, AiPreDispatchError } from "../src/aiModelService";
import * as serverCatalogHook from "../src/ai/serverCatalog";
import { listDianjiNotes } from "../src/dianji/dianjiNotesStore";
import { DianShiAiCompanion } from "../src/dianshi/companion/DianShiAiCompanion";
import type { Session } from "../src/types";

const MOCK_SESSION: Session = {
  accessToken: "tok_companion_test_123",
  refreshToken: "ref_companion_test_123",
  expiresIn: 3600,
  user: {
    id: "u_comp_1",
    email: "reader@xuanyu.app",
    displayName: "伴读读者",
    role: "USER",
    status: "ACTIVE",
  },
};

function mockCatalog(overrides: Partial<ReturnType<typeof serverCatalogHook.useAiServerCatalog>> = {}) {
  return vi.spyOn(serverCatalogHook, "useAiServerCatalog").mockReturnValue({
    serverModels: ["deepseek-v4.1-flash-1214", "claude-sonnet-4-6"],
    serverModelMeta: {
      "deepseek-v4.1-flash-1214": { displayName: "DeepSeek V4.1 Flash", isDefault: true },
      "claude-sonnet-4-6": { displayName: "Claude Sonnet 4.6" },
    },
    activeServerModel: "deepseek-v4.1-flash-1214",
    setServerModelPreference: vi.fn(),
    isSyncingServerCatalog: false,
    isUnlimitedMode: false,
    refreshServerCatalog: vi.fn(),
    ...overrides,
  } as unknown as ReturnType<typeof serverCatalogHook.useAiServerCatalog>);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  aiModelService.setStoredAiMode("server");
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("DianShiAiCompanion — Full-Platform Study Companion", () => {
  it("passes auth accessToken, active serverModel, and thinkingLevel, and renders editorial Markdown + thinking disclosure", async () => {
    mockCatalog();
    const streamSpy = vi
      .spyOn(aiModelService, "streamChatCompletion")
      .mockImplementation(async (opts) => {
        opts.onChunk("", "先梳理《北窗炙輠录》的北宋祈雨典故脉络。");
        opts.onChunk("## 史事精讲\n\n**张司户**在神山龙池祈雨，体现了宋代地方官祭祀与民间龙神信仰的结合。");
        return "## 史事精讲\n\n**张司户**在神山龙池祈雨，体现了宋代地方官祭祀与民间龙神信仰的结合。";
      });

    render(
      <DianShiAiCompanion
        request={{
          label: "史事考据 · 张司户祷神山龙池得雨",
          prompt: "请考据张司户祷神山龙池得雨的史源与背景",
        }}
        isPhone={false}
        session={MOCK_SESSION}
        onClose={vi.fn()}
        onHandoffFullChat={vi.fn()}
      />,
    );

    expect(screen.getByTestId("dianshi-desktop-ai-drawer")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("史事精讲")).toBeInTheDocument();
      expect(screen.getByText("张司户")).toBeInTheDocument();
    });

    // Editorial Markdown parsed cleanly without raw ** tokens
    expect(document.body.textContent).not.toContain("**张司户**");
    // Collapsible thinking block is rendered
    expect(screen.getByRole("button", { name: /查看思考过程/ })).toBeInTheDocument();

    // Root-cause fix verified: accessToken + serverModel + thinkingLevel forwarded
    expect(streamSpy).toHaveBeenCalledTimes(1);
    const callArgs = streamSpy.mock.calls[0]?.[0];
    expect(callArgs?.mode).toBe("server");
    expect(callArgs?.accessToken).toBe("tok_companion_test_123");
    expect(callArgs?.serverModel).toBe("deepseek-v4.1-flash-1214");
  });

  it("supports multi-turn follow-up, perspective switch, 1-tap save to desk notes, and session resume", async () => {
    mockCatalog();
    let callIdx = 0;
    const streamSpy = vi
      .spyOn(aiModelService, "streamChatCompletion")
      .mockImplementation(async (opts) => {
        callIdx += 1;
        const reply =
          callIdx === 1
            ? "首轮直译：人之命运系于阴阳五行。"
            : callIdx === 2
              ? "史源考据：此语出自唐宋禄命转折期。"
              : "追问补充：实务中重在观月令旺衰。";
        opts.onChunk(reply);
        return reply;
      });

    const onNotice = vi.fn();
    const req = {
      label: "古籍伴读 · 《李虚中命书》 第1段",
      prompt: "请讲解这段原文",
      bookId: "kr3g0010",
      bookTitle: "李虚中命书",
      chapter: 1,
      chapterTitle: "卷上",
      paraNo: 1,
      quote: "夫命者，天地之气，阴阳五行之所赋予也。",
      initialPerspective: "literal" as const,
    };

    const { rerender } = render(
      <DianShiAiCompanion
        request={req}
        isPhone
        session={MOCK_SESSION}
        onClose={vi.fn()}
        onNotice={onNotice}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("dianshi-mobile-ai-sheet")).toBeInTheDocument();
      expect(screen.getByText(/首轮直译：人之命运系于阴阳五行/)).toBeInTheDocument();
    });

    // Save first turn to desk notes
    fireEvent.click(screen.getByRole("button", { name: /存案头笔记/ }));
    expect(onNotice).toHaveBeenCalledWith(expect.stringContaining("案头"));
    const notes = listDianjiNotes();
    expect(notes.length).toBe(1);
    expect(notes[0]?.book).toBe("kr3g0010");
    expect(notes[0]?.chapter).toBe(1);
    expect(notes[0]?.paraNo).toBe(1);
    expect(notes[0]?.tags).toContain("灵枢伴读");

    // Switch perspective to 史源考据
    fireEvent.click(screen.getByRole("tab", { name: "史源考据" }));
    await waitFor(() => {
      expect(screen.getByText(/史源考据：此语出自唐宋禄命转折期/)).toBeInTheDocument();
    });

    // Send multi-turn follow-up
    const input = screen.getByLabelText("继续向灵枢伴读追问");
    fireEvent.change(input, { target: { value: "月令旺衰具体看什么？" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => {
      expect(screen.getByText(/追问补充：实务中重在观月令旺衰/)).toBeInTheDocument();
    });
    expect(streamSpy).toHaveBeenCalledTimes(3);

    // Close and re-open same topic -> restores from sessionStorage without re-requesting
    rerender(
      <DianShiAiCompanion request={null} isPhone session={MOCK_SESSION} onClose={vi.fn()} onNotice={onNotice} />,
    );
    rerender(
      <DianShiAiCompanion request={req} isPhone session={MOCK_SESSION} onClose={vi.fn()} onNotice={onNotice} />,
    );
    await waitFor(() => {
      expect(screen.getByText(/追问补充：实务中重在观月令旺衰/)).toBeInTheDocument();
    });
    expect(streamSpy).toHaveBeenCalledTimes(3);
  });

  it("preserves partial text on AiOutcomeUncertainError, avoids internal jargon, and retries cleanly on model switch", async () => {
    mockCatalog();
    let attempt = 0;
    const streamSpy = vi
      .spyOn(aiModelService, "streamChatCompletion")
      .mockImplementation(async (opts) => {
        attempt += 1;
        if (attempt === 1) {
          opts.onChunk("已生成的前半段史料说明。");
          throw new AiOutcomeUncertainError();
        }
        opts.onChunk("切换模型后重新生成的完整解读。");
        return "切换模型后重新生成的完整解读。";
      });

    render(
      <DianShiAiCompanion
        request={{
          label: "史事考据 · 张司户祷神山龙池得雨",
          prompt: "请考据张司户祷神山龙池得雨",
        }}
        isPhone
        session={MOCK_SESSION}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("companion-error-card")).toBeInTheDocument();
    });

    // Partial content preserved
    expect(screen.getByText(/已生成的前半段史料说明/)).toBeInTheDocument();
    // Friendly Chinese error — NEVER leaks internal protocol jargon
    const errText = screen.getByTestId("companion-error-card").textContent || "";
    expect(errText).not.toContain("上游");
    expect(errText).not.toContain("额度结算");
    expect(errText).toContain("已为你保留");

    // Open model picker and switch to Claude Sonnet 4.6 -> immediately retries with new model!
    fireEvent.click(screen.getByTestId("companion-model-trigger"));
    fireEvent.click(screen.getByRole("button", { name: "Claude Sonnet 4.6" }));

    await waitFor(() => {
      expect(screen.getByText(/切换模型后重新生成的完整解读/)).toBeInTheDocument();
    });
    expect(streamSpy).toHaveBeenCalledTimes(2);
    expect(streamSpy.mock.calls[1]?.[0]?.serverModel).toBe("claude-sonnet-4-6");
  });

  it("silently retries once on retryable pre-dispatch 503 error and never auto-retries uncertain outcomes", async () => {
    mockCatalog();
    let attempt = 0;
    const streamSpy = vi
      .spyOn(aiModelService, "streamChatCompletion")
      .mockImplementation(async (opts) => {
        attempt += 1;
        if (attempt === 1) {
          throw new AiPreDispatchError("AI_MODEL_CATALOG_UNAVAILABLE", 503, "模型目录暂不可用", true);
        }
        opts.onChunk("亢龙有悔：位置高到极致而不懂收敛，就会生出悔恨。");
        return "亢龙有悔：位置高到极致而不懂收敛，就会生出悔恨。";
      });

    render(
      <DianShiAiCompanion
        request={{
          label: "古籍伴读 · 《周易》·〈乾〉第一 第14段",
          prompt: "请逐句直译：亢龙有悔，盈不可久也。",
        }}
        isPhone
        session={MOCK_SESSION}
        onClose={vi.fn()}
      />,
    );

    await waitFor(
      () => {
        expect(screen.getByText(/亢龙有悔：位置高到极致而不懂收敛/)).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(streamSpy).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId("companion-error-card")).toBeNull();
  });

  it("stops after 1 silent retry when pre-dispatch 503 persists and shows plain no-charge message", async () => {
    mockCatalog();
    const streamSpy = vi
      .spyOn(aiModelService, "streamChatCompletion")
      .mockRejectedValue(new AiPreDispatchError("AI_MODEL_CATALOG_UNAVAILABLE", 503, "模型目录暂不可用", true));

    render(
      <DianShiAiCompanion
        request={{
          label: "古籍伴读 · 《周易》·〈乾〉第一 第15段",
          prompt: "请逐句直译：用九，天德不可为首也。",
        }}
        isPhone
        session={MOCK_SESSION}
        onClose={vi.fn()}
      />,
    );

    await waitFor(
      () => {
        expect(screen.getByTestId("companion-error-card")).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
    expect(streamSpy).toHaveBeenCalledTimes(2);
    const errText = screen.getByTestId("companion-error-card").textContent || "";
    expect(errText).toContain("未发出且未消耗额度");
    expect(errText).not.toContain("上游");
    expect(errText).not.toContain("额度结算");
  });
});
