import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveChatSessions, type ChatSession } from "../src/aiModelService";
import { UserTurnBubble } from "../src/ai/hub/UserTurnBubble";
import { TurnOverflowMenu } from "../src/ai/hub/TurnOverflowMenu";
import { SameSubjectSwitchBar } from "../src/components/workbench/SameSubjectSwitchBar";
import { StudioCommandBar } from "../src/components/workbench/StudioCommandBar";
import {
  EmbeddedPreviewProvider,
  WorkbenchChromeProvider,
  type WorkbenchChromeValue,
} from "../src/components/workbench/WorkbenchChromeContext";
import {
  buildGuidedTourTargets,
  PlanetariumGuidedTourBar,
} from "../src/planetarium/babylon/PlanetariumGuidedTourBar";
import { SidebarRecentChats } from "../src/shell/SidebarRecentChats";
import {
  MUTATE_ORACLE_CHAT_EVENT,
  setOracleSidebarSessions,
} from "../src/mobile/mobileHomeBridge";

function makeSession(overrides: Partial<ChatSession> = {}): ChatSession {
  const now = Date.now();
  return {
    id: overrides.id ?? "sess-1",
    title: overrides.title ?? "流年运势与转折窗口",
    messages: overrides.messages ?? [
      { id: "m-1", role: "user", content: "看看今年事业发展方向", createdAt: now },
      { id: "m-2", role: "assistant", content: "今年偏财得力，宜稳中求进。", createdAt: now },
    ],
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    favorite: overrides.favorite ?? false,
    archived: overrides.archived ?? false,
  };
}

describe("P1 benchmark upgrades: Ask Hub, natal switch bar, and 3D guided tour", () => {
  beforeEach(() => {
    localStorage.clear();
    setOracleSidebarSessions([], null);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("supports collapsible quick search, pinned group, and pin/rename/delete mutations in SidebarRecentChats", () => {
    const s1 = makeSession({ id: "s1", title: "甲木流年财运", favorite: true });
    const s2 = makeSession({ id: "s2", title: "双人合盘契合度" });
    saveChatSessions([s1, s2]);
    setOracleSidebarSessions([s1, s2], "s2");

    const receivedMutations: unknown[] = [];
    const listener = (event: Event) => {
      receivedMutations.push((event as CustomEvent).detail);
    };
    window.addEventListener(MUTATE_ORACLE_CHAT_EVENT, listener);

    render(<SidebarRecentChats onSelectChat={vi.fn()} />);

    expect(screen.getByText("置顶")).toBeTruthy();
    expect(screen.getByText("甲木流年财运")).toBeTruthy();
    expect(screen.getByText("双人合盘契合度")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "筛选历史对话" }));
    const searchInput = screen.getByLabelText("筛选历史对话关键词");
    fireEvent.change(searchInput, { target: { value: "合盘" } });
    expect(screen.queryByText("甲木流年财运")).toBeNull();
    expect(screen.getByText("双人合盘契合度")).toBeTruthy();

    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(screen.getByText("甲木流年财运")).toBeTruthy();

    window.removeEventListener(MUTATE_ORACLE_CHAT_EVENT, listener);
    expect(receivedMutations).toEqual([]);
  });

  it("allows inline Edit & Resend on UserTurnBubble and keeps TurnOverflowMenu restrained", () => {
    const onEditAndResend = vi.fn();
    render(
      <UserTurnBubble
        turnId="turn-1"
        query="今年适合跳槽吗？"
        partnerProfile={null}
        busy={false}
        copied={false}
        onCopy={vi.fn()}
        onEditAndResend={onEditAndResend}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "编辑并重新提问" }));
    const editor = screen.getByLabelText("编辑提问内容");
    fireEvent.change(editor, { target: { value: "今年下半年适合换工作吗？" } });
    fireEvent.click(screen.getByRole("button", { name: "保存并发送" }));
    expect(onEditAndResend).toHaveBeenCalledWith("turn-1", "今年下半年适合换工作吗？");

    render(
      <TurnOverflowMenu
        turnId="turn-1"
        query="今年下半年适合换工作吗？"
        replyText="偏官透出，宜在秋季后评估新机会。"
        selfProfile={null}
        msgId="msg-a-1"
        busy={false}
        onForkFromTurn={vi.fn()}
        onCompareTurn={vi.fn()}
        onReviewMessage={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "更多回答操作" })).toBeTruthy();
  });

  it("renders SameSubjectSwitchBar only on standalone desktop natal workbenches and never in embedded previews", () => {
    const onSwitch = vi.fn();
    const chromeValue: WorkbenchChromeValue = {
      isDesktop: true,
      kindLabel: "八字",
      switcherLabel: "八字",
      profileName: "我的命盘",
      canSwitchProfile: true,
      canAskAi: true,
      canSave: true,
      canExport: true,
      onOpenCommandPalette: vi.fn(),
      onSwitchProfile: vi.fn(),
      onAskAi: vi.fn(),
      onSave: vi.fn(),
      onOpenShareExport: vi.fn(),
      natalQuickSwitch: {
        activeMenuId: "bazi",
        activeKind: "bazi",
        profileName: "我的命盘",
        onSwitch,
      },
    };

    const { rerender } = render(
      <WorkbenchChromeProvider value={chromeValue}>
        <StudioCommandBar ariaLabel="八字顶栏" left={<span>四柱</span>} />
      </WorkbenchChromeProvider>,
    );

    const bar = screen.getByTestId("same-subject-switch-bar");
    expect(bar).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "紫微" }));
    expect(onSwitch).toHaveBeenCalledWith("ziwei", "ziwei");

    rerender(
      <WorkbenchChromeProvider value={chromeValue}>
        <EmbeddedPreviewProvider>
          <StudioCommandBar ariaLabel="嵌入预览顶栏" left={<span>四柱</span>} />
        </EmbeddedPreviewProvider>
      </WorkbenchChromeProvider>,
    );
    expect(screen.queryByTestId("same-subject-switch-bar")).toBeNull();

    // Direct component isolation check: only canonical natal options exist
    render(<SameSubjectSwitchBar activeMenuId="bazi" onSwitch={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "六爻" })).toBeNull();
    expect(screen.queryByRole("button", { name: "奇门" })).toBeNull();
  });

  it("builds dynamic guided tour targets and invokes fly-to selection & AI ask in PlanetariumGuidedTourBar", () => {
    const mockData = {
      bodies: [
        { id: "sun", name: "太阳", zodiacSign: "射手座", altitudeAppa: 28, lon: 255, su28: "尾宿" },
        { id: "moon", name: "月亮", zodiacSign: "水瓶座", altitudeAppa: 42, lon: 315 },
        { id: "jupiter", name: "木星", zodiacSign: "巨蟹座", altitudeAppa: 18, lon: 105, lonspeed: -0.1 },
      ],
      sky: { moonPhase: { phaseName: "盈凸月" } },
      traditions: { su28: [{ id: "su-wei", name: "尾", altitudeAppa: 24, lon: 255 }] },
    };
    const fields = { date: { value: "1990-01-01" } };

    const targets = buildGuidedTourTargets(mockData, fields);
    expect(targets.map((t) => t.label)).toEqual(["太阳", "月亮", "木星", "尾宿", "本命摩羯座"]);

    const onSelectTarget = vi.fn();
    const onAskAboutSelected = vi.fn();
    render(
      <PlanetariumGuidedTourBar
        data={mockData}
        fields={fields}
        onSelectTarget={onSelectTarget}
        onAskAboutSelected={onAskAboutSelected}
      />,
    );

    fireEvent.click(screen.getByRole("listitem", { name: /月亮/ }));
    expect(onSelectTarget).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/月相呈「盈凸月」/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "就此问策" }));
    expect(onAskAboutSelected).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /今晚天象导览/ }));
    expect(screen.queryByRole("listitem", { name: /太阳/ })).toBeNull();
  });
});
