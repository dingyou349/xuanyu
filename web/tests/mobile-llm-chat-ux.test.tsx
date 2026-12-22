// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { createRef } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentConversationTurn } from "../src/ai/agent/types";
import { AgentTimelineStrip } from "../src/ai/hub/AgentTimelineStrip";
import { CelestialEntityPopover } from "../src/ai/hub/CelestialEntityPopover";
import { MobileArtifactCard } from "../src/ai/hub/MobileArtifactCard";
import { MobileCapsuleComposer } from "../src/ai/hub/MobileCapsuleComposer";
import { MobileMessageActionSheet } from "../src/ai/hub/MobileMessageActionSheet";
import { MobileModelQuickSheet } from "../src/ai/hub/MobileModelQuickSheet";
import { MobileSharePosterSheet } from "../src/ai/hub/MobileSharePosterSheet";
import { extractCompletedSpeechSentences } from "../src/ai/voice/useVoicePlayer";
import {
  getMobileHomeState,
  OPEN_MOBILE_MODEL_SHEET_EVENT,
  setMobileChatHeaderMeta,
} from "../src/mobile/mobileHomeBridge";
import type { UserProfile } from "../src/profile/profileManager";
import { MobileHeaderBar } from "../src/shell/MobileHeaderBar";

function mockMatchMedia(matchesPhone: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches:
        query.includes("max-width: 767px") || query.includes("max-width: 1023px")
          ? matchesPhone
          : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

const SAMPLE_TEST_PROFILE: UserProfile = {
  id: "p1",
  name: "林清越",
  gender: "female",
  date: "1994-05-12",
  time: "09:30:00",
  zone: "+08:00",
  longitude: 120.15,
  latitude: 30.28,
  cityName: "杭州",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

function makeTurn(overrides: Partial<AgentConversationTurn> = {}): AgentConversationTurn {
  return {
    id: "turn-mobile-1",
    query: "请结合五维命盘看看今年事业节奏",
    createdAt: Date.now(),
    status: "done",
    markdown:
      "第一段核心格局：日主丙火得令，事业重心偏向主动开拓与资源整合。\n\n第二段流年建议：秋季前后宜收束试错，聚焦核心主线项目。",
    reasoning: "先比对四柱日主强弱与紫微官禄宫化禄信号，再核对占星中天相位。",
    synthesisCards: [],
    followups: ["今年下半年有哪些具体窗口？"],
    fallbackUsed: false,
    subjectSignature: "p1:1994-05-12",
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("Mobile LLM Chat UX — Top Bar, Quick Sheet & Dual-Tier Capsule", () => {
  it("opens MobileModelQuickSheet when tapping center model pill on home header", () => {
    setMobileChatHeaderMeta({ activeModelLabel: "grok-4.7", activeThinkingLabel: "深度推演" });
    const listener = vi.fn();
    window.addEventListener(OPEN_MOBILE_MODEL_SHEET_EVENT, listener);

    render(
      <MobileHeaderBar
        page="home"
        drawerOpen={false}
        hasLiveChart
        activeModelLabel="grok-4.7"
        profileName="林清越"
        sampleProfile={false}
        onOpenDrawer={vi.fn()}
        onNewChat={vi.fn()}
      />,
    );

    const modelBtn = screen.getByRole("button", { name: /切换模型与命主，当前模型 grok-4\.7/ });
    expect(modelBtn).toHaveTextContent("grok-4.7");
    fireEvent.click(modelBtn);
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(OPEN_MOBILE_MODEL_SHEET_EVENT, listener);
  });

  it("renders MobileModelQuickSheet with 1-tap server model & reasoning selection", () => {
    const onSelectServerModel = vi.fn();
    const onThinkingChange = vi.fn();
    const onClose = vi.fn();

    render(
      <MobileModelQuickSheet
        open
        onClose={onClose}
        aiMode="server"
        activeModelId="grok-4.7"
        activeModelLabel="grok-4.7"
        serverModels={["grok-4.7", "cline-pass/deepseek-v4.1-flash-1214"]}
        activeServerModel="grok-4.7"
        customProfiles={[]}
        customSelection={null}
        thinkingLevel="medium"
        onThinkingChange={onThinkingChange}
        signedIn
        onSelectServerModel={onSelectServerModel}
        onSelectCustomModel={vi.fn()}
        onOpenModelConfig={vi.fn()}
      />,
    );

    expect(screen.getByText("切换模型与命主")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/deepseek-v4\.1-flash/i));
    expect(onSelectServerModel).toHaveBeenCalledWith("cline-pass/deepseek-v4.1-flash-1214");
  });

  it("supports dual-tier quick pills, press-to-talk toggle, and fullscreen editor in MobileCapsuleComposer", () => {
    const onOpenTechniqueModal = vi.fn();
    const onThinkingChange = vi.fn();
    const longDraft =
      "这是一段超过五十六个字符的移动端长提问草稿，用来检验双层胶囊输入框是否会自动露出右上角全屏编辑按钮方便用户从容修改长文内容。";

    render(
      <MobileCapsuleComposer
        value={longDraft}
        onChange={vi.fn()}
        busy={false}
        canSubmit
        textareaRef={createRef<HTMLTextAreaElement>()}
        composingRef={{ current: false }}
        attachment={null}
        onAttachmentChange={vi.fn()}
        aiMode="server"
        activeModelLabel="grok-4.7"
        activeModelId="grok-4.7"
        thinkingLevel="high"
        onThinkingChange={onThinkingChange}
        activeTechniqueCount={5}
        onTriggerAtMention={vi.fn()}
        onTriggerFileUpload={vi.fn()}
        onOpenModelConfig={vi.fn()}
        onOpenTechniqueModal={onOpenTechniqueModal}
        onOpenVoiceOrb={vi.fn()}
        onCaretChange={vi.fn()}
        onKeyDown={vi.fn()}
        onFocus={vi.fn()}
        onSubmit={vi.fn()}
        onStop={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: /已选 5 项合参术数/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /已选 5 项合参术数/ }));
    expect(onOpenTechniqueModal).toHaveBeenCalledTimes(1);

    // 1-tap reasoning sheet opens and closes cleanly
    fireEvent.click(screen.getByRole("button", { name: /思考深度/ }));
    expect(screen.getByText("选择思考深度")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));

    // Fullscreen editor button shows for long draft
    fireEvent.click(screen.getByRole("button", { name: "全屏编辑长文" }));
    expect(screen.getByLabelText("全屏编辑提问内容")).toHaveValue(longDraft);
    fireEvent.click(screen.getByRole("button", { name: "收起" }));

    // Toggle Press-to-Talk mode
    fireEvent.click(screen.getByRole("button", { name: "切换为按住说话" }));
    expect(screen.getByRole("button", { name: "按住说话，上滑取消，松开发送" })).toBeInTheDocument();
  });
});

describe("Mobile LLM Chat UX — Live Thinking, Snippet Picker & Share Poster", () => {
  it("shows live thinking status, ticks elapsed seconds, and shows rolling reasoning preview during streaming", () => {
    vi.useFakeTimers();
    try {
      const turn = makeTurn({
        status: "streaming",
        markdown: "",
        reasoning: "正在交叉核验太阳摩羯十宫与四柱正官格的流年感应信号。",
      });
      render(<AgentTimelineStrip turn={turn} onFocusAnchor={vi.fn()} />);

      expect(screen.getByText(/正在深度推演思考/)).toBeInTheDocument();
      expect(screen.getByText(/正在交叉核验太阳摩羯十宫/)).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(1200);
      });
      expect(screen.getByText(/深度思考中 · 1\./)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("lets mobile users pick a single paragraph snippet to quote-reply via MobileMessageActionSheet", () => {
    const onQuoteSnippet = vi.fn();
    const onClose = vi.fn();
    const turn = makeTurn();

    render(
      <MobileMessageActionSheet
        target={{ kind: "assistant", turn }}
        busy={false}
        onClose={onClose}
        onCopyText={vi.fn()}
        onQuoteSnippet={onQuoteSnippet}
        onSharePoster={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /选择片段 \/ 引用追问/ }));
    expect(screen.getByText(/第一段核心格局/)).toBeInTheDocument();
    const quoteButtons = screen.getAllByRole("button", { name: /引用追问/ });
    fireEvent.click(quoteButtons[0]!);
    expect(onQuoteSnippet).toHaveBeenCalledWith(expect.stringContaining("第一段核心格局"));
    expect(onClose).toHaveBeenCalled();
  });

  it("defaults privacy mask ON and switches paper/ink poster themes in MobileSharePosterSheet", () => {
    const turn = makeTurn();
    render(
      <MobileSharePosterSheet
        turn={turn}
        selfProfile={SAMPLE_TEST_PROFILE}
        onClose={vi.fn()}
      />,
    );

    const privacyToggle = screen.getByRole("checkbox");
    expect(privacyToggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "宣纸素笺" })).toHaveAttribute("aria-checked", "true");
    const inkRadio = screen.getByRole("radio", { name: "松墨夜卷" });
    fireEvent.click(inkRadio);
    expect(inkRadio).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: /保存高清图/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /立即分享/ })).toBeInTheDocument();
  });
});

describe("Mobile LLM Chat UX — Half-Sheet Chart Peek, Celestial Sheet & Streaming TTS Splitter", () => {
  it("opens MobileArtifactCard in half-sheet peek mode on mobile", () => {
    mockMatchMedia(true);
    const turn = makeTurn({
      orchestration: {
        plan: {
          intent: "comprehensive_natal",
          intentLabel: "全景合参",
          serviceMode: "multi_synthesis",
          recommendedTechniques: [{ key: "bazi", label: "四柱八字", reason: "核心格局", priority: 1 }],
          needsSelfBirth: true,
          needsPartnerBirth: false,
          needsInstantCase: false,
          primaryStageKind: "bazi",
          followupHints: [],
        },
        steps: [],
        groundedFacts: [
          {
            key: "bazi",
            techniqueKey: "bazi",
            kind: "bazi",
            label: "四柱八字",
            status: "computed",
            summary: "丙火日主身强，正官格",
            sourceSignature: "p1:1994-05-12",
          },
        ],
        projection: {
          primaryKind: "bazi",
          primaryChart: null,
          secondaryCharts: {},
        },
        actions: {},
        computedAt: Date.now(),
        subjectSignature: "p1:1994-05-12",
      },
    });

    render(<MobileArtifactCard turn={turn} onFocusStage={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /查看.*原盘/ }));
    const state = getMobileHomeState();
    expect(state.artifactSheetOpen).toBe(true);
    expect(state.artifactSnap).toBe("half");
    expect(state.artifactRequestedMode).toBe("chart");
  });

  it("renders CelestialEntityPopover as a BottomSheet on mobile with half-sheet chart action", () => {
    mockMatchMedia(true);
    const onFocusAnchor = vi.fn();
    const onAskEntity = vi.fn();

    render(
      <CelestialEntityPopover
        preview={{
          payload: {
            kind: "bazi",
            label: "丙火日主",
            category: "四柱八字",
            tone: "fire",
          },
          rect: { top: 120, bottom: 144, left: 40, width: 64 },
        }}
        onMouseEnter={vi.fn()}
        onMouseLeave={vi.fn()}
        onFocusAnchor={onFocusAnchor}
        onAskEntity={onAskEntity}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: /半屏对照原盘/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /追问此象/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /半屏对照原盘/ }));
    expect(onFocusAnchor).toHaveBeenCalled();
    expect(getMobileHomeState().artifactSnap).toBe("half");
  });

  it("extracts completed streaming speech sentences incrementally without duplicating prior text", () => {
    const chunk1 = "你的命盘核心格局清晰。下半年的事业重心在于";
    const r1 = extractCompletedSpeechSentences(chunk1, 0);
    expect(r1.sentences).toEqual(["你的命盘核心格局清晰。"]);
    expect(r1.nextOffset).toBe("你的命盘核心格局清晰。".length);

    const chunk2 = `${chunk1}稳扎稳打推进主线项目！建议先聚焦两件要事`;
    const r2 = extractCompletedSpeechSentences(chunk2, r1.nextOffset);
    expect(r2.sentences).toEqual(["下半年的事业重心在于稳扎稳打推进主线项目！"]);
    expect(chunk2.slice(r2.nextOffset)).toBe("建议先聚焦两件要事");
  });
});
