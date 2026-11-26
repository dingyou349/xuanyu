import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { AstrodataView } from "../src/database/AstrodataView";
import { readRoute, routeHash, APP_PAGES } from "../src/routes/appRoute";
import { AppSidebar } from "../src/components/AppSidebar";
import { AppHeader } from "../src/components/AppHeader";
import { SageCasesSection } from "../src/profile/SageCasesSection";
import { ProfileCenter } from "../src/profile/ProfileCenter";
import {
  getActiveProfile,
  getStoredProfiles,
  saveStoredProfiles,
  DEFAULT_PROFILES,
} from "../src/profile/profileManager";

describe("Astrodata Celebrity Database Transplant & Integration Test Suite", () => {
  beforeEach(() => {
    localStorage.clear();
    saveStoredProfiles([...DEFAULT_PROFILES]);
    window.location.hash = "";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("1. Route Management & Hash Resolution", () => {
    it("recognizes astrodata in APP_PAGES set", () => {
      expect(APP_PAGES.has("astrodata")).toBe(true);
    });

    it("resolves #astrodata to page 'astrodata'", () => {
      window.location.hash = "#astrodata";
      const route = readRoute();
      expect(route.page).toBe("astrodata");
      expect(route.step).toBe("input");
      expect(routeHash(route)).toBe("#astrodata");
    });

    it("resolves #database alias to page 'astrodata'", () => {
      window.location.hash = "#database";
      const route = readRoute();
      expect(route.page).toBe("astrodata");
      expect(route.step).toBe("input");
    });
  });

  describe("2. AstrodataView Component Lifecycle & Iframe Hosting", () => {
    it("renders AstrodataView with Apple HIG frosted bar and iframe", () => {
      const handleBack = vi.fn();
      render(
        <AstrodataView
          theme="obsidian"
          onNavigateBack={handleBack}
          onProfileImported={vi.fn()}
        />
      );

      // 验证无障碍区域与标题
      const region = screen.getByRole("region", { name: "名人星盘数据库" });
      expect(region).toBeDefined();
      expect(region).toHaveAttribute("data-theme", "obsidian");

      // 验证 iframe 嵌入及主题参数
      const iframe = screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement;
      expect(iframe).toBeDefined();
      expect(iframe.src).toContain("/astrodata/index.html?theme=obsidian");

      // 点击返回按钮
      const backBtn = screen.getByRole("button", { name: "‹ 返回首页" });
      fireEvent.click(backBtn);
      expect(handleBack).toHaveBeenCalledTimes(1);
    });

    it("adapts iframe source theme to light for light themes", () => {
      render(
        <AstrodataView
          theme="suxue"
          onNavigateBack={vi.fn()}
        />
      );

      const iframe = screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement;
      expect(iframe.src).toContain("/astrodata/index.html?theme=moonlit");
    });
  });

  describe("3. Bidirectional postMessage Protocol & Chart Importation", () => {
    it("handles astrodata:importChart message, converts chart to UserProfile, and saves to database", async () => {
      const onImported = vi.fn();
      const onNotice = vi.fn();

      render(
        <AstrodataView
          theme="obsidian"
          onProfileImported={onImported}
          notice={onNotice}
        />
      );

      // 模拟 iframe 发来爱因斯坦星盘数据 (Albert Einstein)
      const mockChart = {
        cid: 101,
        name: "Albert Einstein",
        name_zh: "阿尔伯特·爱因斯坦",
        birth: "1879-03-14 11:30:00",
        zone: 1, // +1 时区
        lat: 48.401,
        lon: 9.987,
        pos: "Ulm, Germany",
        pos_zh: "德国乌尔姆",
        gender: 1, // 男
        group: ["Astrodatabank", "AA"],
        memo: "著名物理学家，相对论提出者",
      };

      act(() => {
        window.dispatchEvent(
          new MessageEvent("message", {
            source: (screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement)
              .contentWindow as any,
            data: {
              type: "astrodata:importChart",
              chart: mockChart,
            },
          })
        );
      });

      // 验证保存与激活
      await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1));
      const importedProf = onImported.mock.calls[0][0];
      expect(importedProf.id).toBe("astrodata-101");
      expect(importedProf.name).toBe("阿尔伯特·爱因斯坦 (Albert Einstein)");
      expect(importedProf.gender).toBe("male");
      expect(importedProf.category).toBe("名人数据库");
      expect(importedProf.date).toBe("1879-03-14");
      expect(importedProf.time).toBe("11:30:00");
      expect(importedProf.zone).toBe("+01:00");
      expect(importedProf.latitude).toBeCloseTo(48.401);
      expect(importedProf.longitude).toBeCloseTo(9.987);
      expect(importedProf.cityName).toBe("德国乌尔姆");
      expect(importedProf.notes).toContain("AstroDatabank AA级");

      // 验证活跃档案已被切换为此名人
      const activeProf = getActiveProfile();
      expect(activeProf.id).toBe("astrodata-101");

      // 验证已存入本地档案库
      const stored = getStoredProfiles();
      expect(stored.some((p) => p.id === "astrodata-101")).toBe(true);

      // 验证提示消息
      expect(onNotice).toHaveBeenCalledWith(
        expect.stringContaining("已成功导入名人【阿尔伯特·爱因斯坦 (Albert Einstein)】")
      );
    });

    it("correctly handles female gender, negative fractional timezones, and gps coordinates", async () => {
      const onImported = vi.fn();

      render(
        <AstrodataView
          theme="obsidian"
          onProfileImported={onImported}
        />
      );

      // 模拟居里夫人 (Marie Curie) 或 复杂时区/女性数据 (gender=0, zone=-5.5, gpsLat/Lon)
      const mockChart = {
        cid: 202,
        name: "Marie Curie",
        name_zh: "居里夫人",
        birth: "1867-11-07 12:00",
        zone: -5.5, // 负半小时区 -05:30
        lat: 52.23,
        lon: 21.01,
        gpsLat: 52.2297,
        gpsLon: 21.0122,
        pos: "Warsaw, Poland",
        gender: 0, // 女性 (0)
        group: ["Astrodatabank", "AA"],
      };

      act(() => {
        window.dispatchEvent(
          new MessageEvent("message", {
            source: (screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement)
              .contentWindow as any,
            data: {
              type: "astrodata:importChart",
              chart: mockChart,
            },
          })
        );
      });

      await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1));
      const prof = onImported.mock.calls[0][0];
      expect(prof.gender).toBe("female");
      expect(prof.time).toBe("12:00:00");
      expect(prof.zone).toBe("-05:30");
      expect(prof.latitude).toBeCloseTo(52.2297);
      expect(prof.longitude).toBeCloseTo(21.0122);
    });

    it("accurately parses DMS string coordinates ('46n22', '12s03', '77w03') and normalizes seconds in timezones ('+01:00:00', '+00:25:26')", async () => {
      const onImported = vi.fn();
      const profileEventSpy = vi.fn();
      window.addEventListener("horosa:active_profile_changed", profileEventSpy);

      render(
        <AstrodataView
          theme="obsidian"
          onProfileImported={onImported}
        />
      );

      // 模拟 SQLite 原始 DMS 经纬度格式（南纬西经带秒数时区）
      const dmsChart = {
        cid: "sqlite-sample-3",
        name: "A. Chal",
        name_en: "A. Chal",
        birth: "1986-5-30 21:2:00", // 未补齐的前置 0
        zone: "-05:00:00", // 带秒数
        lat: "12s03", // 12度3分南纬 -> -12.05
        lon: "77w03", // 77度3分西经 -> -77.05
        pos: "Lima, Peru",
        gender: 1,
        group: ["Astrodatabank", "AA"],
      };

      act(() => {
        window.dispatchEvent(
          new MessageEvent("message", {
            source: (screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement)
              .contentWindow as any,
            data: {
              type: "astrodata:importChart",
              chart: dmsChart,
            },
          })
        );
      });

      await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1));
      const prof = onImported.mock.calls[0][0];
      expect(prof.date).toBe("1986-05-30");
      expect(prof.time).toBe("21:02:00");
      expect(prof.zone).toBe("-05:00"); // 规范化消除秒数
      expect(prof.latitude).toBeCloseTo(-12.05, 2);
      expect(prof.longitude).toBeCloseTo(-77.05, 2);

      // 验证广播事件触发
      expect(profileEventSpy).toHaveBeenCalled();
      window.removeEventListener("horosa:active_profile_changed", profileEventSpy);
    });

    it("handles astrodata:openExternal by delegating to the external-url opener", () => {
      // 实现经 openExternalUrl：浏览器侧用 <a target=_blank rel=noopener> 点击打开
      // （绕过弹窗拦截），Tauri 侧走 opener 插件；不再直接调用 window.open。
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(() => {});

      render(<AstrodataView theme="obsidian" />);

      act(() => {
        window.dispatchEvent(
          new MessageEvent("message", {
            source: (screen.getByTitle("Astrodata 名人星盘数据库") as HTMLIFrameElement)
              .contentWindow as any,
            data: {
              type: "astrodata:openExternal",
              url: "https://en.wikipedia.org/wiki/Albert_Einstein",
            },
          })
        );
      });

      expect(clickSpy).toHaveBeenCalledTimes(1);
      const anchor = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement;
      expect(anchor.href).toBe("https://en.wikipedia.org/wiki/Albert_Einstein");
      expect(anchor.target).toBe("_blank");
      expect(anchor.rel).toBe("noopener noreferrer");
      clickSpy.mockRestore();
    });
  });

  describe("4. Navigation Integration in Sidebar, Header & Profile Sections", () => {
    it("renders '数据库' navigation item in AppSidebar", () => {
      const onNav = vi.fn();
      render(
        <AppSidebar
          sidebarCollapsed={false}
          onToggleSidebar={vi.fn()}
          page="astrodata"
          onNavigate={onNav}
          appVersion="1.0.0"
        />
      );

      const dbBtn = screen.getByText("数据库");
      expect(dbBtn).toBeDefined();

      fireEvent.click(dbBtn);
      expect(onNav).toHaveBeenCalledWith("astrodata");
    });

    it("renders '名人星盘数据库' in AppHeader breadcrumb when page is astrodata", () => {
      const activeProf = getActiveProfile();
      render(
        <AppHeader
          sidebarCollapsed={false}
          onToggleSidebar={vi.fn()}
          page="astrodata"
          techniqueHovered={false}
          techniqueDismissed={false}
          onMouseEnterTechnique={vi.fn()}
          onMouseLeaveTechnique={vi.fn()}
          onKeyDownTechnique={vi.fn()}
          onCloseTechniqueHover={vi.fn()}
          modules={[]}
          kind="astrology"
          theme="obsidian"
          hasChart={false}
          customShortcuts={[]}
          onSaveCustomShortcuts={vi.fn()}
          onOpenMobileSecondary={vi.fn()}
          onSelectTechnique={vi.fn()}
          onKindChange={vi.fn()}
          activeProfile={activeProf}
          onOpenProfileModal={vi.fn()}
          onThemeChange={vi.fn()}
          session={null}
          onNavigate={vi.fn()}
          onOpenAuth={vi.fn()}
        />
      );

      expect(screen.getByText("名人星盘数据库")).toBeDefined();
    });

    it("renders database entrance button in SageCasesSection header", () => {
      const onOpenDb = vi.fn();
      render(
        <SageCasesSection
          onSelectForChart={vi.fn()}
          onSetAsActiveProfile={vi.fn()}
          onImportToMyProfiles={vi.fn()}
          onOpenDatabase={onOpenDb}
        />
      );

      const dbBtn = screen.getByText("5.9万+ 名人星盘数据库 ❯");
      expect(dbBtn).toBeDefined();

      fireEvent.click(dbBtn);
      expect(onOpenDb).toHaveBeenCalledTimes(1);
    });

    it("renders the current database link from ProfileCenter", () => {
      const activeProf = getActiveProfile();
      render(
        <ProfileCenter
          session={null}
          generation={1}
          onLogin={vi.fn()}
          onLogout={vi.fn().mockResolvedValue(undefined)}
          onOpen={vi.fn()}
          onSave={vi.fn()}
          activeProfile={activeProf}
          defaultTab="sages"
        />
      );

      expect(screen.getByRole("tab", { name: "先贤案例" })).toBeDefined();
      const dbPill = screen.getByText("名人数据库 (5.9万+) ↗");
      fireEvent.click(dbPill);
      expect(window.location.hash).toBe("#astrodata");
    });
  });
});
