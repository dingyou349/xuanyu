import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { InlineQuickBirthCard } from "../src/ai/hub/InlineQuickBirthCard";
import { useComposerDraft } from "../src/ai/hub/useComposerDraft";
import { WanxiangPage } from "../src/pages/technique/WanxiangPage";
import { LidianRootShell } from "../src/pages/lidian/LidianRootShell";
import { ProfilePage } from "../src/pages/profile/ProfilePage";
import { CommunityBlindVoteWidget } from "../src/pages/community/CommunityBlindVoteWidget";
import { DEFAULT_PROFILES, getStoredProfiles } from "../src/profile/profileManager";
import { loadPinnedTechniques } from "../src/routes/recentTechniques";
import { recordDailyCheckIn, saveJournalEntry } from "../src/companion/observationJournalStore";
import { readDefaultStudioViewMode, writeStudioViewMode } from "../src/hooks/studioPreferencesStore";

function DraftProbe() {
  const [val, setVal] = useComposerDraft();
  return <input aria-label="草稿探测框" value={val} onChange={(e) => setVal(e.target.value)} />;
}

describe("All-spaces mental model & retention upgrades", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lets sample-profile user set up birth chart in one natural-language sentence and shows 3-trait receipt", async () => {
    const onSelectPrompt = vi.fn();
    render(
      <InlineQuickBirthCard
        selfProfile={DEFAULT_PROFILES[0]}
        onSelectPrompt={onSelectPrompt}
      />,
    );

    const input = screen.getByRole("textbox", { name: "一句话输入你的出生信息" });
    fireEvent.change(input, { target: { value: "1996年5月12日 早上8点 杭州 女" } });
    expect(screen.getByText("1996-05-12")).toBeVisible();
    expect(screen.getByText(/杭州/)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "生成我的底色" }));

    await waitFor(() => {
      expect(screen.getByRole("region", { name: "你的本命底色已生成" })).toBeVisible();
    });

    const saved = getStoredProfiles().find((p) => p.id === DEFAULT_PROFILES[0].id);
    expect(saved?.date).toBe("1996-05-12");
    expect(saved?.isSample).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "立刻听灵枢讲讲我" }));
    expect(onSelectPrompt).toHaveBeenCalledOnce();
  });

  it("auto-saves and restores unsent composer draft across remounts", async () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(<DraftProbe />);
      fireEvent.change(screen.getByRole("textbox", { name: "草稿探测框" }), {
        target: { value: "我下半年换工作合适吗" },
      });
      vi.advanceTimersByTime(250);
      unmount();

      render(<DraftProbe />);
      expect(screen.getByRole("textbox", { name: "草稿探测框" })).toHaveValue("我下半年换工作合适吗");
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders WanxiangPage with pinned/recent bar, single unified search, and all 29 technique cards immediately expanded", () => {
    const onSelectTarget = vi.fn();
    const { container } = render(
      <WanxiangPage
        mobile={false}
        directory={{
          modules: [],
          kind: "bazi",
          onSelectTechnique: vi.fn(),
          onSelectTarget,
        }}
        onNavigatePage={vi.fn()}
        onQuickCast={vi.fn()}
        onOpenAi={vi.fn()}
      />,
    );

    const quickBar = screen.getByRole("region", { name: "最近用过与我的置顶" });
    expect(within(quickBar).getByRole("button", { name: "八字" })).toBeVisible();
    fireEvent.click(within(quickBar).getByRole("button", { name: "置顶紫微" }));
    expect(loadPinnedTechniques().some((t) => t.menuId === "ziwei")).toBe(true);

    // 29-technique catalog is immediately visible with no collapsed disclosure button or duplicate search bar
    expect(screen.getByRole("group", { name: "术数技法列表" })).toBeVisible();
    expect(container.querySelectorAll(".catalog-tile-slot").length).toBe(29);
    expect(screen.queryByRole("button", { name: /展开全部 .* 门术数/ })).toBeNull();
    expect(screen.queryByRole("searchbox", { name: "一句话找排盘技法" })).toBeNull();

    // Typing an everyday intent keyword filters the single unified catalog search immediately
    const search = screen.getByRole("searchbox", { name: "搜索排盘技法" });
    fireEvent.change(search, { target: { value: "桃花" } });
    expect(container.querySelector('[data-catalog-entry="relativechart"]')).toBeTruthy();
    expect(container.querySelectorAll(".catalog-tile-slot").length).toBeLessThan(29);
  });

  it("opens LidianRootShell directly on 今日黄历 with personal rhythm and clean 4-view navigation", () => {
    const onAskDay = vi.fn();
    render(<LidianRootShell onSelectTab={vi.fn()} onAskDay={onAskDay} />);

    const almanac = screen.getByRole("region", { name: "当日实时日课通书台" });
    const personal = screen.getByRole("region", { name: "个人流日共鸣与每日一签" });
    expect(almanac).toBeVisible();
    expect(personal).toBeVisible();

    fireEvent.click(within(almanac).getByRole("button", { name: "问灵枢今日运势" }));
    expect(onAskDay).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: /日读典藏/ }));
    expect(screen.getByRole("heading", { name: "典藏专题馆" })).toBeVisible();
  });

  it("exposes 关系册 single-person drawer 与我合盘 and 观象手账 verdict review in ProfilePage", async () => {
    recordDailyCheckIn({ date: "2026-12-16", mood: "smooth", rhythmTitle: "专注自主" });
    saveJournalEntry({
      sourceKey: "daily-draw:test",
      date: "2026-12-16",
      source: "daily_draw",
      title: "易象 · 泰 · 天地交泰",
      summary: "沟通阻力小，适合推进合作",
    });

    const onCompareProfiles = vi.fn();
    render(
      <ProfilePage
        session={null}
        generation={0}
        activeProfile={DEFAULT_PROFILES[0]}
        theme="paper"
        appVersion="0.5.0"
        defaultTab="profiles"
        onLogin={vi.fn()}
        onLogout={vi.fn(async () => {})}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        onCompareProfiles={onCompareProfiles}
        onOpenProfileModal={vi.fn()}
        onThemeChange={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenLegal={vi.fn()}
      />,
    );

    expect(screen.getByRole("tab", { name: "关系册" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "命盘库" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "观象手账" })).toBeVisible();

    // Tapping a non-active contact card opens the iOS Person SlideDrawer with 与我合盘
    const triggers = screen.getAllByRole("button", { name: /查看 .* 的单人详情与时间线/ });
    const nonActiveTrigger =
      triggers.find((btn) => !btn.getAttribute("aria-label")?.includes(DEFAULT_PROFILES[0].name)) ?? triggers[0];
    fireEvent.click(nonActiveTrigger);
    const personDrawer = await screen.findByTestId("profile-person-drawer");
    fireEvent.click(within(personDrawer).getByRole("button", { name: "与我合盘" }));
    expect(onCompareProfiles).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("tab", { name: "观象手账" }));
    expect(screen.getByRole("region", { name: "我的观象手账与准验复盘" })).toBeVisible();
    expect(screen.getByText("易象 · 泰 · 天地交泰")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "吻合" }));
    expect(screen.getByText("已复盘：吻合")).toBeVisible();
  });

  it("persists 1-tap blind test poll vote and syncs studio view mode preference globally", () => {
    const onOpenDetail = vi.fn();
    render(<CommunityBlindVoteWidget postId="blind-1" onOpenDetail={onOpenDetail} />);

    fireEvent.click(screen.getByRole("button", { name: /主轴偏事业与变动/ }));
    expect(screen.getByText(/已参与盲测判断/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "去揭晓" }));
    expect(onOpenDetail).toHaveBeenCalledOnce();

    writeStudioViewMode("bazi", "pro");
    expect(readDefaultStudioViewMode()).toBe("pro");
    writeStudioViewMode("ziwei", "plain");
    expect(readDefaultStudioViewMode()).toBe("plain");
  });
});
