import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { upsertChatSession } from "../src/aiModelService";
import { AgentComposer } from "../src/ai/hub/AgentComposer";
import { MobileVoiceOrbModal } from "../src/ai/voice/MobileVoiceOrbModal";
import { closeMobileArtifactSheet, setMobileDrawerOpen } from "../src/mobile/mobileHomeBridge";
import { AppShell } from "../src/shell/AppShell";

function stubPhoneViewport() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query.includes("max-width: 1023px") || query.includes("max-width: 767px"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => true,
  }));
}

beforeEach(() => {
  localStorage.clear();
  setMobileDrawerOpen(false);
  closeMobileArtifactSheet();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Claude & ChatGPT-style Mobile Shell", () => {
  it("renders minimal 3-slot top bar with zero bottom dock and opens left drawer with grouped recent chats", () => {
    stubPhoneViewport();
    upsertChatSession({
      id: "conv-mobile-1",
      title: "今年事业流年怎么走",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [
        { id: "m1", role: "user", content: "今年事业流年怎么走", createdAt: Date.now() },
        { id: "m2", role: "assistant", content: "结合四柱看今年木火相生。", createdAt: Date.now() },
      ],
    });

    const onNavigate = vi.fn();
    const onSelectAppearance = vi.fn();
    const view = render(
      <AppShell
        page="home"
        theme="paper"
        paperTone="xuan"
        onNavigate={onNavigate}
        onMore={vi.fn()}
        moreOpen={false}
        onCloseMore={vi.fn()}
        onOpenCommandPalette={vi.fn()}
        onSelectAppearance={onSelectAppearance}
        showFooter={false}
      >
        <div>对话流正文</div>
      </AppShell>,
    );

    expect(view.container.querySelector(".xy-tabbar")).toBeNull();
    expect(screen.getByRole("button", { name: "打开导航侧栏" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "查看我的原盘" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "开始新问策" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "打开导航侧栏" }));
    const drawer = document.getElementById("xy-mobile-study-drawer")!;
    expect(drawer).toHaveAttribute("open");
    expect(within(drawer).getByText("今天")).toBeInTheDocument();
    expect(within(drawer).getByText("今年事业流年怎么走")).toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole("button", { name: "切换深色主题" }));
    expect(onSelectAppearance).toHaveBeenCalledWith("dark");

    fireEvent.click(within(drawer).getByRole("button", { name: "排盘" }));
    expect(onNavigate).toHaveBeenCalledWith("techniques");
  });

  it("renders single-capsule mobile composer with + action sheet, voice orb button, and smart send toggle", () => {
    stubPhoneViewport();
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const onOpenVoiceOrb = vi.fn();

    const { rerender } = render(
      <AgentComposer
        value=""
        onChange={onChange}
        busy={false}
        executionMode="offline"
        aiMode="server"
        activeModelLabel="玄语默认模型"
        serverModels={[]}
        activeServerModel=""
        customProfiles={[]}
        customSelection={null}
        signedIn={false}
        trialAvailable={false}
        hasSource
        mountedTechniques={[]}
        attachment={null}
        onAttachmentChange={vi.fn()}
        onSelectServerModel={vi.fn()}
        onSelectCustomModel={vi.fn()}
        onOpenModelConfig={vi.fn()}
        onOpenAuth={vi.fn()}
        onSubmit={onSubmit}
        onStop={vi.fn()}
        mobileExtras={{ onOpenVoiceOrb, activeTechniqueCount: 3 }}
      />,
    );

    expect(screen.getByRole("button", { name: "更多输入工具与盘面设置" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "开启全屏语音对话" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "发送消息" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "开启全屏语音对话" }));
    expect(onOpenVoiceOrb).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "更多输入工具与盘面设置" }));
    expect(screen.getByText("问策工具与盘面")).toBeInTheDocument();
    expect(screen.getByText("参考文本")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));

    rerender(
      <AgentComposer
        value="今年适合换工作吗"
        onChange={onChange}
        busy={false}
        executionMode="offline"
        aiMode="server"
        activeModelLabel="玄语默认模型"
        serverModels={[]}
        activeServerModel=""
        customProfiles={[]}
        customSelection={null}
        signedIn={false}
        trialAvailable={false}
        hasSource
        mountedTechniques={[]}
        attachment={null}
        onAttachmentChange={vi.fn()}
        onSelectServerModel={vi.fn()}
        onSelectCustomModel={vi.fn()}
        onOpenModelConfig={vi.fn()}
        onOpenAuth={vi.fn()}
        onSubmit={onSubmit}
        onStop={vi.fn()}
        mobileExtras={{ onOpenVoiceOrb }}
      />,
    );

    expect(screen.queryByRole("button", { name: "开启全屏语音对话" })).toBeNull();
    const sendBtn = screen.getByRole("button", { name: "发送消息" });
    fireEvent.click(sendBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("opens full-screen Voice Orb modal with caption toggle, mute toggle, and exit action", () => {
    const onClose = vi.fn();
    render(
      <MobileVoiceOrbModal
        open
        busy={false}
        latestTurn={null}
        onSubmitVoice={vi.fn()}
        onStopGeneration={vi.fn()}
        onClose={onClose}
      />,
    );

    expect(screen.getByText("玄语 · 语音问策")).toBeInTheDocument();
    const captionsBtn = screen.getByRole("button", { name: "隐藏实时字幕" });
    fireEvent.click(captionsBtn);
    expect(screen.getByRole("button", { name: "显示实时字幕" })).toBeInTheDocument();

    const muteBtn = screen.getByRole("button", { name: "静音朗读" });
    fireEvent.click(muteBtn);
    expect(screen.getByRole("button", { name: "取消静音朗读" })).toBeInTheDocument();

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "退出语音模式" }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
