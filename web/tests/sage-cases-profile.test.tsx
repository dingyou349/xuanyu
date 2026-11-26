import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { ProfileCenter } from "../src/profile/ProfileCenter";
import { ProfileModal } from "../src/profile/ProfileModal";
import { QuickProfileDrawer } from "../src/profile/QuickProfileDrawer";
import {
  SAGE_CASES,
  sageToUserProfile,
  getAllSageCases,
} from "../src/profile/sageCaseData";
import {
  getActiveProfile,
  getStoredProfiles,
  saveStoredProfiles,
  DEFAULT_PROFILES,
} from "../src/profile/profileManager";

describe("Sage Cases & Profile Center Integration Test Suite", () => {
  beforeEach(() => {
    localStorage.clear();
    saveStoredProfiles([...DEFAULT_PROFILES]);
  });

  it("1. validates sage cases data integrity and profile conversion", () => {
    const cases = getAllSageCases();
    expect(cases.length).toBeGreaterThanOrEqual(10);

    const zhu = cases.find((c) => c.id === "zhu-yuanzhang");
    expect(zhu).toBeDefined();
    expect(zhu?.nameZh).toBe("朱元璋");
    expect(zhu?.bazi).toBe("戊辰 壬戌 丁丑 丁未");
    expect(zhu?.classicSource).toContain("滴天髓");

    const converted = sageToUserProfile(zhu!);
    expect(converted.id).toBe("sage-zhu-yuanzhang");
    expect(converted.name).toContain("朱元璋");
    expect(converted.category).toBe("先贤案例");
    expect(converted.date).toBe("1328-10-21");
    expect(converted.time).toBe("21:00:00");
    expect(converted.longitude).toBe(117.53);
    expect(converted.latitude).toBe(32.88);
  });

  it("2. renders ProfileCenter with 3 distinct tabs in Archive section and defaults cleanly", () => {
    const activeProfile = getActiveProfile();

    render(
      <ProfileCenter
        session={null}
        generation={1}
        onLogin={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        activeProfile={activeProfile}
        defaultTab="profiles"
      />
    );

    // Verify 3 distinct tabs
    const userTab = screen.getByRole("tab", { name: /用户档案/ });
    const sageTab = screen.getByRole("tab", { name: /先贤案例/ });
    const chartTab = screen.getByRole("tab", { name: /命盘档案库/ });

    expect(userTab).toBeInTheDocument();
    expect(sageTab).toBeInTheDocument();
    expect(chartTab).toBeInTheDocument();

    // Default tab is profiles
    expect(userTab).toHaveClass("active");
    expect(sageTab).not.toHaveClass("active");

    // Shows user profiles
    expect(screen.getByText("常用生辰档案")).toBeInTheDocument();
    expect(screen.getByText("我的命盘")).toBeInTheDocument();

    // Contains recommendation banner to discover sage cases
    const banner = screen.getByRole("complementary", { name: /先贤案例探索推荐/ });
    expect(banner).toBeInTheDocument();

    // Clicking discovery banner switches to sage cases tab
    const discoverBtn = within(banner).getByRole("button", { name: /浏览先贤案例库/ });
    fireEvent.click(discoverBtn);

    expect(sageTab).toHaveClass("active");
    expect(userTab).not.toHaveClass("active");
    expect(screen.getByRole("region", { name: "先贤经典案例库" })).toBeInTheDocument();
  });

  it("3. filters sage cases by category tabs", () => {
    const activeProfile = getActiveProfile();

    render(
      <ProfileCenter
        session={null}
        generation={1}
        onLogin={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        activeProfile={activeProfile}
        defaultTab="sages"
      />
    );

    // Initial: all cases shown
    expect(screen.getByText("朱元璋")).toBeInTheDocument();
    expect(screen.getByText("阿尔伯特·爱因斯坦")).toBeInTheDocument();

    // Filter by "东方典籍名盘"
    const easternFilter = screen.getByRole("radio", { name: "东方典籍名盘" });
    fireEvent.click(easternFilter);

    expect(screen.getByText("朱元璋")).toBeInTheDocument();
    expect(screen.getByText("王阳明")).toBeInTheDocument();
    expect(screen.queryByText("阿尔伯特·爱因斯坦")).not.toBeInTheDocument();

    // Filter by "西方星占泰斗"
    const westernFilter = screen.getByRole("radio", { name: "西方星占泰斗" });
    fireEvent.click(westernFilter);

    expect(screen.queryByText("朱元璋")).not.toBeInTheDocument();
    expect(screen.getByText("阿尔伯特·爱因斯坦")).toBeInTheDocument();
    expect(screen.getByText("列奥纳多·达·芬奇")).toBeInTheDocument();
  });

  it("4. searches sage cases by keyword (name, bazi, classic source)", () => {
    const activeProfile = getActiveProfile();

    render(
      <ProfileCenter
        session={null}
        generation={1}
        onLogin={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        activeProfile={activeProfile}
        defaultTab="sages"
      />
    );

    const searchInput = screen.getByRole("searchbox", { name: "搜索先贤案例" });

    // Search by bazi keyword "滴天髓"
    fireEvent.change(searchInput, { target: { value: "滴天髓" } });
    expect(screen.getByText("朱元璋")).toBeInTheDocument();
    expect(screen.queryByText("阿尔伯特·爱因斯坦")).not.toBeInTheDocument();

    // Search by scientist name
    fireEvent.change(searchInput, { target: { value: "爱因斯坦" } });
    expect(screen.getByText("阿尔伯特·爱因斯坦")).toBeInTheDocument();
    expect(screen.queryByText("朱元璋")).not.toBeInTheDocument();

    // Clear search
    const clearBtn = screen.getByRole("button", { name: "清空搜索" });
    fireEvent.click(clearBtn);
    expect(screen.getByText("朱元璋")).toBeInTheDocument();
    expect(screen.getByText("阿尔伯特·爱因斯坦")).toBeInTheDocument();
  });

  it("5. triggers chart calculation when clicking '以此先贤排盘 ↗'", () => {
    const activeProfile = getActiveProfile();
    const onSelectForChart = vi.fn();
    const notice = vi.fn();

    render(
      <ProfileCenter
        session={null}
        generation={1}
        onLogin={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        activeProfile={activeProfile}
        defaultTab="sages"
        onSelectForChart={onSelectForChart}
        notice={notice}
      />
    );

    // Find Einstein card
    const einsteinCard = screen.getByText("阿尔伯特·爱因斯坦").closest("article")!;
    const useChartBtn = within(einsteinCard).getByRole("button", { name: "以此先贤排盘 ↗" });

    fireEvent.click(useChartBtn);

    expect(onSelectForChart).toHaveBeenCalledTimes(1);
    const [profileArg, kindArg] = onSelectForChart.mock.calls[0];
    expect(profileArg.name).toContain("阿尔伯特·爱因斯坦");
    expect(profileArg.date).toBe("1879-03-14");
    expect(profileArg.time).toBe("11:30:00");
    expect(kindArg).toBe("astrology");
    expect(notice).toHaveBeenCalledWith(expect.stringContaining("已载入先贤【阿尔伯特·爱因斯坦】"));
  });

  it("6. sets sage as active profile and imports to user profiles", async () => {
    const activeProfile = getActiveProfile();
    const onSwitchProfile = vi.fn();
    const notice = vi.fn();

    render(
      <ProfileCenter
        session={null}
        generation={1}
        onLogin={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        activeProfile={activeProfile}
        defaultTab="sages"
        onSwitchProfile={onSwitchProfile}
        notice={notice}
      />
    );

    // Find Wang Yangming card
    const wangCard = screen.getByText("王阳明").closest("article")!;
    const setActiveBtn = within(wangCard).getByRole("button", { name: "设为主档案" });

    fireEvent.click(setActiveBtn);
    expect(onSwitchProfile).toHaveBeenCalledTimes(1);
    expect(onSwitchProfile.mock.calls[0][0].name).toContain("王阳明");

    // Click Import to my profiles
    const importBtn = within(wangCard).getByRole("button", { name: "＋ 导入至我的档案" });
    fireEvent.click(importBtn);

    await waitFor(() => expect(notice).toHaveBeenCalledWith(expect.stringContaining("已成功将【王阳明】先贤档案导入")));
    expect(importBtn).toHaveTextContent("✓ 已导入");

    // Verify localStorage now includes Wang Yangming
    const stored = getStoredProfiles();
    const hasWang = stored.some((p) => p.name.includes("王阳明"));
    expect(hasWang).toBe(true);

    // Switch back to my user profiles
    const backBtn = screen.getByRole("button", { name: /返回我的用户档案/ });
    fireEvent.click(backBtn);

    // Now in user profiles tab
    expect(screen.getByRole("tab", { name: /用户档案/ })).toHaveClass("active");
  });

  it("7. ProfileModal: supports dual sections ('我的档案' & '先贤案例') and selects a sage case", () => {
    const onProfileSelected = vi.fn();
    const onClose = vi.fn();

    render(
      <ProfileModal
        isOpen={true}
        onClose={onClose}
        onProfileSelected={onProfileSelected}
      />
    );

    // Verify modal header title matching user screenshot
    expect(screen.getByRole("heading", { name: "档案管理" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "搜索档案" })).toBeVisible();

    // Verify two section tabs in modal
    const userTab = screen.getByRole("tab", { name: /我的档案/ });
    const sageTab = screen.getByRole("tab", { name: /先贤案例/ });
    expect(userTab).toBeInTheDocument();
    expect(sageTab).toBeInTheDocument();

    // Default tab is profiles
    expect(userTab).toHaveClass("active");
    expect(screen.getByText("我的命盘")).toBeInTheDocument();

    // Switch to '先贤案例' tab
    fireEvent.click(sageTab);
    expect(sageTab).toHaveClass("active");
    expect(userTab).not.toHaveClass("active");

    // Sages list rendered
    expect(screen.getByText("朱元璋")).toBeInTheDocument();
    expect(screen.getByText("阿尔伯特·爱因斯坦")).toBeInTheDocument();

    // Filter by '东方典籍'
    const easternFilter = screen.getByRole("radio", { name: "东方典籍" });
    fireEvent.click(easternFilter);
    expect(screen.getByText("朱元璋")).toBeInTheDocument();
    expect(screen.queryByText("阿尔伯特·爱因斯坦")).not.toBeInTheDocument();

    // Click '选择' on Zhu Yuanzhang
    const zhuCard = screen.getByText("朱元璋").closest(".profile-card-item") as HTMLElement;
    const selectBtn = within(zhuCard).getByRole("button", { name: "选择" });
    fireEvent.click(selectBtn);

    expect(onProfileSelected).toHaveBeenCalledTimes(1);
    const selected = onProfileSelected.mock.calls[0][0];
    expect(selected.name).toContain("朱元璋");
    expect(selected.date).toBe("1328-10-21");
    expect(selected.time).toBe("21:00:00");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("8. QuickProfileDrawer: supports '先贤' category and searches sage profiles", () => {
    const onSelectProfile = vi.fn();
    const onClose = vi.fn();

    render(
      <QuickProfileDrawer
        isOpen={true}
        onClose={onClose}
        onSelectProfile={onSelectProfile}
      />
    );

    // Verify '先贤' category tab is present
    const sageCategoryTab = screen.getByRole("radio", { name: "先贤" });
    expect(sageCategoryTab).toBeInTheDocument();

    // Click '先贤' category
    fireEvent.click(sageCategoryTab);
    expect(screen.getByText(/朱元璋/)).toBeInTheDocument();
    expect(screen.getByText(/阿尔伯特·爱因斯坦/)).toBeInTheDocument();

    // Click on Einstein
    const einsteinCard = screen.getByText(/阿尔伯特·爱因斯坦/).closest(".quick-profile-card") as HTMLElement;
    fireEvent.click(einsteinCard);

    expect(onSelectProfile).toHaveBeenCalledTimes(1);
    expect(onSelectProfile.mock.calls[0][0].name).toContain("阿尔伯特·爱因斯坦");
  });

  it("9. 西方案例必须标注示例/未核验来源，不得自称 AstroDatabank AA 级权威档案", () => {
    const cases = getAllSageCases();
    const western = cases.filter((c) => c.school === "western");
    expect(western.length).toBeGreaterThan(0);

    for (const c of western) {
      // 删除不可核验的权威出处（Birth Certificate/教区登记/官方出生记录等）
      expect(c.classicSource).not.toMatch(
        /AstroDatabank|AA级|AA 级|Birth Certificate|出生记录|教区|洗礼|官方认证/
      );
      // 必须显式标注为示例命例/未经核验
      expect(c.classicSource).toMatch(/示例|未核验/);
      expect(c.rodden).toBe("示例");
    }

    // 全库不得再出现 AA/A 级 Rodden 权威断言
    expect(
      cases.some((c) => (["AA", "A"] as string[]).includes(String(c.rodden)))
    ).toBe(false);

    // 渲染层：先贤案例卡片不得再出现 "Rodden AA" 徽标
    const activeProfile = getActiveProfile();
    render(
      <ProfileCenter
        session={null}
        generation={1}
        onLogin={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        activeProfile={activeProfile}
        defaultTab="sages"
      />
    );
    expect(screen.queryByText(/Rodden AA/)).toBeNull();
  });
});
