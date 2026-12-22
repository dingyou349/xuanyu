import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readObservationJournal,
  replaceObservationJournal,
} from "../src/companion/observationJournalStore";
import { ProfilePage } from "../src/pages/profile/ProfilePage";
import { DEFAULT_PROFILES, saveStoredProfiles } from "../src/profile/profileManager";
import { OPEN_UNIFIED_SETTINGS_EVENT } from "../src/settings/settingsEvents";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  saveStoredProfiles([...DEFAULT_PROFILES]);
  replaceObservationJournal({ checkIns: [], entries: [] });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("iOS 27 我的（档案）板块重构", () => {
  it("renders My Card Hero + 4 independent tabs (关系册 / 命盘库 / 观象手账 / 先贤案例) and jumps tabs via KPI tiles", () => {
    const onSelectForChart = vi.fn();
    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener(OPEN_UNIFIED_SETTINGS_EVENT, listener);

    try {
      render(
        <ProfilePage
          session={null}
          generation={1}
          activeProfile={DEFAULT_PROFILES[0]}
          theme="ink"
          appVersion="1.0.0"
          onLogin={vi.fn()}
          onLogout={async () => {}}
          onOpen={vi.fn()}
          onSave={vi.fn()}
          onSelectForChart={onSelectForChart}
          onAskProfile={vi.fn()}
          onOpenProfileModal={vi.fn()}
          onThemeChange={vi.fn()}
          onOpenAbout={vi.fn()}
          onOpenLegal={vi.fn()}
        />,
      );

      expect(screen.getByTestId("profile-hero-card")).toBeVisible();
      const tablist = screen.getByRole("tablist", { name: "档案板块" });
      expect(within(tablist).getAllByRole("tab").map((t) => t.textContent?.trim())).toEqual([
        "关系册",
        "命盘库",
        "观象手账",
        "先贤案例",
      ]);

      // Primary chart quick launch from Hero card
      fireEvent.click(screen.getByRole("button", { name: "主盘排盘" }));
      expect(onSelectForChart).toHaveBeenCalledWith(DEFAULT_PROFILES[0], undefined);

      // Settings gear routes into Unified Settings account tab
      fireEvent.click(screen.getByRole("button", { name: "打开账号与偏好设置" }));
      expect(events).toHaveLength(1);
      expect(events[0].detail?.tab).toBe("account");

      // Clicking 连续观象 KPI tile switches directly to 观象手账 tab
      fireEvent.click(screen.getByRole("button", { name: /连续观象/ }));
      expect(within(tablist).getByRole("tab", { name: "观象手账" })).toHaveAttribute("aria-selected", "true");
    } finally {
      window.removeEventListener(OPEN_UNIFIED_SETTINGS_EVENT, listener);
    }
  });

  it("declutters contact cards behind Select mode and opens iOS person detail SlideDrawer with 1-tap technique shortcuts", async () => {
    const onSelectForChart = vi.fn();
    render(
      <ProfilePage
        session={null}
        generation={1}
        activeProfile={DEFAULT_PROFILES[0]}
        theme="paper"
        appVersion="1.0.0"
        onLogin={vi.fn()}
        onLogout={async () => {}}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        onSelectForChart={onSelectForChart}
        onCompareProfiles={vi.fn()}
        onAskProfile={vi.fn()}
        onOpenProfileModal={vi.fn()}
        onThemeChange={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenLegal={vi.fn()}
      />,
    );

    // Calm default mode: no permanent checkboxes cluttering cards
    expect(screen.queryByRole("checkbox", { name: `选择档案 ${DEFAULT_PROFILES[0].name}` })).toBeNull();

    // Tapping 选择 enters batch selection mode
    fireEvent.click(screen.getByRole("button", { name: "选择" }));
    expect(screen.getByRole("checkbox", { name: `选择档案 ${DEFAULT_PROFILES[0].name}` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "完成", pressed: true }));
    expect(screen.queryByRole("checkbox", { name: `选择档案 ${DEFAULT_PROFILES[0].name}` })).toBeNull();

    // Clicking card body opens iOS Person SlideDrawer with 1-tap 直达八字
    fireEvent.click(screen.getByRole("button", { name: `查看 ${DEFAULT_PROFILES[0].name} 的单人详情与时间线` }));
    const drawer = await screen.findByTestId("profile-person-drawer");
    expect(within(drawer).getByText("关联已存命盘")).toBeVisible();
    fireEvent.click(within(drawer).getByRole("button", { name: "直达八字" }));
    expect(onSelectForChart).toHaveBeenCalledWith(DEFAULT_PROFILES[0], "bazi");
  });

  it("supports in-place daily check-in, manual journal note creation, and verdict commentary in 观象手账", () => {
    render(
      <ProfilePage
        session={null}
        generation={1}
        activeProfile={DEFAULT_PROFILES[0]}
        theme="ink"
        appVersion="1.0.0"
        defaultTab="journal"
        onLogin={vi.fn()}
        onLogout={async () => {}}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        onOpenProfileModal={vi.fn()}
        onThemeChange={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenLegal={vi.fn()}
      />,
    );

    // In-place daily check-in
    fireEvent.click(screen.getByRole("radio", { name: /平稳/ }));
    fireEvent.change(screen.getByLabelText("今日体感简记"), { target: { value: "节奏沉稳，适合整理资料" } });
    fireEvent.click(screen.getByRole("button", { name: "记下今日体感" }));
    expect(readObservationJournal().checkIns).toHaveLength(1);
    expect(readObservationJournal().checkIns[0].mood).toBe("steady");

    // In-place manual journal note creation
    fireEvent.click(screen.getByRole("button", { name: "记一笔手账" }));
    fireEvent.change(screen.getByLabelText("手账标题"), { target: { value: "立冬流月事业复盘" } });
    fireEvent.change(screen.getByLabelText("手账内容"), { target: { value: "驿马逢禄，项目推进顺利。" } });
    fireEvent.click(screen.getByRole("button", { name: "存入观象手账" }));
    expect(screen.getByText("立冬流月事业复盘")).toBeVisible();

    // Verdict + commentary
    fireEvent.click(screen.getByRole("button", { name: "吻合" }));
    fireEvent.click(screen.getByRole("button", { name: "写复盘评语" }));
    fireEvent.change(screen.getByLabelText("复盘评语内容"), { target: { value: "当周果然收到合作邀约" } });
    fireEvent.click(screen.getByRole("button", { name: "保存评语" }));
    expect(screen.getByText("复盘评语：当周果然收到合作邀约")).toBeVisible();
  });

  it("deduplicates 5.9万+ celebrity DB CTA and opens iOS Sage detail SlideDrawer with recommended techniques", async () => {
    const onSelectForChart = vi.fn();
    render(
      <ProfilePage
        session={null}
        generation={1}
        activeProfile={DEFAULT_PROFILES[0]}
        theme="ink"
        appVersion="1.0.0"
        defaultTab="sages"
        onLogin={vi.fn()}
        onLogout={async () => {}}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        onSelectForChart={onSelectForChart}
        onOpenProfileModal={vi.fn()}
        onThemeChange={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenLegal={vi.fn()}
      />,
    );

    // Single deduplicated DB entry
    expect(screen.getAllByRole("button", { name: /5\.9万\+/ })).toHaveLength(1);

    // Open 朱元璋格局详情抽屉 and launch recommended technique directly
    fireEvent.click(screen.getByRole("button", { name: "查看先贤 朱元璋 格局详情" }));
    const drawer = await screen.findByTestId("sage-detail-drawer");
    expect(within(drawer).getByText(/三命通会/)).toBeVisible();
    fireEvent.click(within(drawer).getByRole("button", { name: "排紫微斗数" }));
    expect(onSelectForChart).toHaveBeenCalledWith(expect.objectContaining({ name: expect.stringContaining("朱元璋") }), "ziwei");
  });
});
