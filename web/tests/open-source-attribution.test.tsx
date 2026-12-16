import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { AboutModal } from "../src/components/AboutModal";
import { ProfileAttribution } from "../src/pages/profile/ProfileAttribution";
import { XuanShiView } from "../src/xuanshi/XuanShiView";
import { AstrodataView } from "../src/database/AstrodataView";
import {
  ATTRIBUTION_CATEGORIES,
  OPEN_SOURCE_CREDITS,
  OPEN_SOURCE_META,
} from "../../shared/legal/openSourceNotices";

describe("Open-Source Attribution & Credits (星阙 XingQue) & Legal Compliance", () => {
  const GITHUB_REPO_URL = OPEN_SOURCE_META.xingqueRepoUrl;
  const GITHUB_LEGAL_URL = OPEN_SOURCE_META.xingqueLegalUrl;

  beforeEach(() => {
    localStorage.clear();
  });

  describe("1. AboutModal Component - Open-Source Tab, 4-Category Catalog & Interactive Filtering", () => {
    it("renders modal content with XingQue lineage, 4-category catalog, repository link, and inline MIT license texts", () => {
      const handleClose = vi.fn();
      render(<AboutModal isOpen={true} onClose={handleClose} appVersion="0.3.0" />);

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByText(/关于玄语 · 开源致谢与项目渊源/i)).toBeInTheDocument();
      expect(screen.getByText(/星阙 \(XingQue\) 开源项目引用与致谢/i)).toBeInTheDocument();
      expect(screen.getAllByText(/AGPL-3\.0-only/i).length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText(/暂未设立独立公开仓库/i)).toBeInTheDocument();

      // Check GitHub repository link
      const repoLink = screen.getByRole("link", {
        name: /Horace-Maxwell\/Horosa-Windows ↗/i,
      });
      expect(repoLink).toBeInTheDocument();
      expect(repoLink).toHaveAttribute("href", GITHUB_REPO_URL);

      // Check author and founder acknowledgments
      expect(screen.getAllByText(/郑大哥/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/荀爽-Herakleios/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/Horace-Maxwell/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/kentang2017/i).length).toBeGreaterThanOrEqual(2);

      // Check module details
      expect(screen.getByText(/中国玄学史 \(XuanShi\) 完整移植/i)).toBeInTheDocument();
      expect(screen.getByText(/7,921 条重大玄学事件/i)).toBeInTheDocument();
      expect(screen.getByText(/27,196 条历代天象记录/i)).toBeInTheDocument();
      expect(screen.getByText(/3,469 位先贤宗师列传/i)).toBeInTheDocument();

      // Check Astrodata details
      expect(screen.getByText(/名人星盘数据库 \(Astrodata\)/i)).toBeInTheDocument();
      expect(screen.getByText(/59,199 份权威名人星盘档案/i)).toBeInTheDocument();

      // Check Calculation Models & 4 categories
      expect(screen.getByText(/多技法排盘与数理模型借鉴/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Swiss Ephemeris/i).length).toBeGreaterThanOrEqual(2);
      for (const category of ATTRIBUTION_CATEGORIES) {
        expect(screen.getByText(category.labelZh)).toBeInTheDocument();
      }

      // Check key upstream licenses & legal boundaries across all 4 categories
      expect(screen.getByText(/kentang2017 术数算法家族（MIT 6 仓）/i)).toBeInTheDocument();
      expect(screen.getByText(/taixuanshifa \/ jingjue \/ shenyishu/i)).toBeInTheDocument();
      expect(screen.getByText(/上游未声明显式开源许可/i)).toBeInTheDocument();
      expect(screen.getByText(/Astro-Databank \/ Astrodienst AG/i)).toBeInTheDocument();
      expect(screen.getByText(/GNU AGPL-3\.0/i)).toBeInTheDocument();
      expect(screen.getByText(/d3-celestial/i)).toBeInTheDocument();
      expect(screen.getByText(/BSD 3-Clause License/i)).toBeInTheDocument();
      expect(screen.getByText(/BSC5 亮星星表/i)).toBeInTheDocument();
      expect(screen.getByText(/geomagnetism & NOAA\/BGS WMM/i)).toBeInTheDocument();
      expect(screen.getByText(/Wikipedia \(维基百科\)/i)).toBeInTheDocument();
      expect(screen.getByText(/漢籍リポジトリ \(Kanripo\)/i)).toBeInTheDocument();
      expect(screen.getByText(/中文维基文库 \(Wikisource\)/i)).toBeInTheDocument();
      expect(screen.getByText(/维基共享资源 \(Wikimedia Commons\)/i)).toBeInTheDocument();
      expect(screen.getAllByText(/CC BY-SA 4\.0/i).length).toBeGreaterThanOrEqual(3);
      expect(screen.getByText(/Stellarium（天文馆交互灵感致谢）/i)).toBeInTheDocument();
      expect(screen.getByText(/mXparser 4\.4\.2/i)).toBeInTheDocument();
      expect(screen.getByText(/Arm Limited Math Routines/i)).toBeInTheDocument();
      expect(screen.getByText(/AMD win-libm/i)).toBeInTheDocument();
      expect(screen.getByText(/OpenCC \/ opencc-js/i)).toBeInTheDocument();
      expect(screen.getByText(/@ncdai\/react-wheel-picker 1\.2\.3/i)).toBeInTheDocument();
      expect(screen.getByText(/Noto Serif SC \/ Noto Sans SC \/ JetBrains Mono/i)).toBeInTheDocument();
      expect(screen.getByText(/SIL Open Font License 1\.1 \(OFL-1\.1\)/i)).toBeInTheDocument();

      // Check inline full MIT license text disclosures
      fireEvent.click(screen.getByText("Liquid Glass OSS"));
      expect(screen.getByText(/Copyright \(c\) 2026 Liquid Glass OSS contributors/)).toBeVisible();
      expect(screen.getByText(/Copyright \(c\) 2026 Liquid Glass OSS contributors/)).toHaveTextContent(
        /The above copyright notice and this permission notice/,
      );
      fireEvent.click(screen.getByText("Glassy UI"));
      expect(screen.getByText(/Copyright \(c\) 2026 Glassy UI contributors/)).toBeVisible();
      fireEvent.click(screen.getByText("shadcn/ui"));
      expect(screen.getByText(/Copyright \(c\) 2023 shadcn/)).toBeVisible();
      fireEvent.click(screen.getByText("Solid Glass"));
      expect(screen.getByText(/Copyright \(c\) 2026 DeepLethe/, { selector: "pre" })).toBeVisible();
      fireEvent.click(screen.getByText("ReUI Number Field"));
      expect(screen.getByText(/Copyright \(c\) 2025 Keenthemes Inc/, { selector: "pre" })).toBeVisible();
      fireEvent.click(screen.getByText("Primer Octicons"));
      expect(screen.getByText(/Copyright \(c\) 2026 GitHub Inc/, { selector: "pre" })).toBeVisible();
    });

    it("supports live keyword search and category chip filtering in the attribution catalog", () => {
      render(<AboutModal isOpen={true} onClose={vi.fn()} appVersion="0.3.0" />);

      const searchInput = screen.getByRole("searchbox", { name: "筛选开源组件" });
      fireEvent.change(searchInput, { target: { value: "mXparser" } });
      expect(screen.getByText(/mXparser 4\.4\.2/i)).toBeInTheDocument();
      expect(screen.queryByText(/Noto Serif SC/i)).toBeNull();

      // Clear filter restores full list
      fireEvent.click(screen.getByRole("button", { name: "清空筛选" }));
      expect(screen.getByText(/Noto Serif SC/i)).toBeInTheDocument();

      // Filter by category 04 chip
      const uiChip = screen.getByRole("button", { name: /04 前端框架/i });
      fireEvent.click(uiChip);
      expect(uiChip).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByText(/Noto Serif SC/i)).toBeInTheDocument();
      expect(screen.queryByText(/mXparser 4\.4\.2/i)).toBeNull();
    });

    it("triggers onClose callback when clicking the close buttons", () => {
      const handleClose = vi.fn();
      render(<AboutModal isOpen={true} onClose={handleClose} appVersion="0.3.0" />);

      const confirmBtn = screen.getByRole("button", { name: "知悉并关闭" });
      fireEvent.click(confirmBtn);
      expect(handleClose).toHaveBeenCalledTimes(1);

      const crossBtn = screen.getByRole("button", { name: "关闭关于对话框" });
      fireEvent.click(crossBtn);
      expect(handleClose).toHaveBeenCalledTimes(2);
    });

    it("renders null when isOpen is false", () => {
      const { container } = render(<AboutModal isOpen={false} onClose={vi.fn()} />);
      expect(container.firstChild).toBeNull();
    });
  });

  describe("2. AboutModal Component - Legal & Privacy Tab", () => {
    it("switches to Legal & Privacy tab via unified TabsTrigger and renders disclaimers and privacy guarantees", () => {
      render(<AboutModal isOpen={true} onClose={vi.fn()} appVersion="0.3.0" />);

      const legalTab = screen.getByRole("tab", { name: /法律声明与隐私政策/i });
      fireEvent.click(legalTab);

      // Verify disclaimer section
      expect(screen.getByText(/传统文化研学与免责声明/i)).toBeInTheDocument();
      expect(screen.getByText(/文化研学与娱乐性质/i)).toBeInTheDocument();
      expect(screen.getByText(/绝对非专业建议/i)).toBeInTheDocument();
      expect(screen.getByText(/决策自负与理性认知/i)).toBeInTheDocument();

      // Verify Local-First privacy section
      expect(screen.getByText(/本机存储与隐私安全保障/i)).toBeInTheDocument();
      expect(screen.getByText(/数据留在本机、绝不私自上传/i)).toBeInTheDocument();
      expect(screen.getByText(/不追踪使用习惯、不采集设备信息、无广告/i)).toBeInTheDocument();
      expect(screen.getByText(/自定义 AI 密钥仅存于本机/i)).toBeInTheDocument();
      expect(screen.getByText(/核心功能支持完全离线使用/i)).toBeInTheDocument();

      // Verify docs matrix items
      expect(screen.getByText(/用户使用协议与服务条款/i)).toBeInTheDocument();
      expect(screen.getByText(/^隐私政策$/i)).toBeInTheDocument();
      expect(screen.getByText(/安全与防护说明/i)).toBeInTheDocument();
      expect(screen.getByText(/网络与数据传输说明/i)).toBeInTheDocument();
      expect(screen.getByText(/开源与第三方组件声明/i)).toBeInTheDocument();

      // Verify legal link to GitHub
      const legalLink = screen.getByRole("link", { name: /GitHub 文档库 ↗/i });
      expect(legalLink).toBeInTheDocument();
      expect(legalLink).toHaveAttribute("href", GITHUB_LEGAL_URL);
    });

    it("opens directly to legal tab when defaultTab='legal'", () => {
      render(<AboutModal isOpen={true} onClose={vi.fn()} defaultTab="legal" />);

      expect(screen.getByText(/传统文化研学与免责声明/i)).toBeInTheDocument();
      expect(screen.getByText(/本机存储与隐私安全保障/i)).toBeInTheDocument();
    });

    it("can navigate from about tab quick button to legal tab", () => {
      render(<AboutModal isOpen={true} onClose={vi.fn()} defaultTab="about" />);

      const quickBtn = screen.getByRole("button", { name: /查看完整法律免责与隐私规范 →/i });
      fireEvent.click(quickBtn);

      expect(screen.getByText(/传统文化研学与免责声明/i)).toBeInTheDocument();
    });
  });

  describe("3. ProfileAttribution Integration & Legal Disclaimer", () => {
    it("renders XingQue open-source attribution card with AGPL-3.0-only notice, repo link and legal disclaimer", () => {
      render(<ProfileAttribution />);

      const attributionTitle = screen.getByText(/开源项目引用与致谢：星阙 \(XingQue\)/i);
      expect(attributionTitle).toBeInTheDocument();

      const desc = screen.getByText(/深度借鉴、引用并移植了/i);
      expect(desc).toBeInTheDocument();
      expect(desc.textContent).toContain("星阙 (XingQue)");
      expect(desc.textContent).toContain("中国玄学史 (7,921 条重大史实与 27,196 条历代天象)");
      expect(desc.textContent).toContain("名人星盘数据库 (59,199 份权威案例)");
      expect(desc.textContent).toContain("郑大哥");
      expect(desc.textContent).toContain("荀爽-Herakleios");
      expect(desc.textContent).toContain("Horace-Maxwell");
      expect(desc.textContent).toContain("kentang2017");

      expect(screen.getByText(new RegExp(`完整收录 ${OPEN_SOURCE_CREDITS.length} 项`))).toBeInTheDocument();
      expect(screen.getByText(/AGPL-3\.0-only/i)).toBeInTheDocument();

      const repoLink = screen.getByRole("link", { name: /访问开源项目 GitHub 仓库/i });
      expect(repoLink).toBeInTheDocument();
      expect(repoLink).toHaveAttribute("href", GITHUB_REPO_URL);

      expect(screen.getByText(/免责与隐私规范/i)).toBeInTheDocument();
      expect(screen.getByText(/暂未设立独立公开仓库/i)).toBeInTheDocument();
      const legalDocsLink = screen.getByRole("link", { name: /查看完整隐私与服务条款 ↗/i });
      expect(legalDocsLink).toBeInTheDocument();
      expect(legalDocsLink).toHaveAttribute("href", GITHUB_LEGAL_URL);
    });
  });

  describe("4. Sub-views Attribution Badges & Direct Links", () => {
    it("preserves clean XuanShiView header layout without decorative English subtitle and externalizes attribution", async () => {
      render(<XuanShiView />);

      expect(screen.getByRole("heading", { name: "玄学史" })).toBeInTheDocument();
      expect(screen.queryByText("CHINESE METAPHYSICS HISTORY")).toBeNull();
      expect(screen.getByPlaceholderText(/考索史实、天象、宗师…/i)).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /致谢开源项目「星阙」/i })).toBeNull();
    });

    it("renders the XingQue open-source badge with repo link in AstrodataView header", () => {
      render(<AstrodataView />);

      const badge = screen.getByRole("link", { name: /致谢开源项目「星阙」/i });
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveAttribute("href", GITHUB_REPO_URL);
    });
  });

  describe("5. Documentation, Cargo & Official Site Single-Source Integrity", () => {
    it("keeps Cargo.toml unified on AGPL-3.0-only with OPEN_SOURCE_META", () => {
      const cargoPath = path.resolve(__dirname, "../../Cargo.toml");
      const content = fs.readFileSync(cargoPath, "utf-8");
      expect(content).toContain(`license = "${OPEN_SOURCE_META.projectLicense}"`);
      expect(content).not.toContain('license = "AGPL-3.0-or-later"');
    });

    it("verifies OPEN_SOURCE_NOTICES.md contains full 4-category attribution, strict legal boundaries, and legal doc index", () => {
      const filePath = path.resolve(__dirname, "../../OPEN_SOURCE_NOTICES.md");
      expect(fs.existsSync(filePath)).toBe(true);

      const content = fs.readFileSync(filePath, "utf-8");
      const requiredTokens = [
        "星阙 (XingQue",
        "Horace-Maxwell/Horosa-Windows",
        "郑大哥",
        "荀爽-Herakleios",
        "kentang2017",
        "taixuanshifa",
        "上游未声明显式开源许可",
        "中国玄学史 (XuanShi) 完整移植",
        "7,921 条重大玄学事件",
        "27,196 条历代天象记录",
        "3,469 位历代名家人物名册",
        "59,199 份权威名人案例库",
        "Swiss Ephemeris",
        "Astro-Databank",
        "BSC5",
        "geomagnetism",
        "Stellarium",
        "mXparser 4.4.2",
        "AMD win-libm",
        "OpenCC",
        "@ncdai/react-wheel-picker",
        "Noto Serif SC",
        "AGPL-3.0-only",
        "shared/legal/openSourceNotices.ts",
        "法律合规与隐私保护文档体系",
        "docs/legal/README.md",
      ];
      for (const token of requiredTokens) {
        expect(content).toContain(token);
      }
    });

    it("verifies README.md mentions XingQue attribution section, AGPL-3.0-only, and legal docs", () => {
      const readmePath = path.resolve(__dirname, "../../README.md");
      expect(fs.existsSync(readmePath)).toBe(true);

      const content = fs.readFileSync(readmePath, "utf-8");
      expect(content).toContain("开源项目引用与致谢 (Open-Source Attribution & Credits)");
      expect(content).toContain("AGPL-3.0-only");
      expect(content).toContain("Horace-Maxwell/Horosa-Windows");
      expect(content).toContain("郑大哥");
      expect(content).toContain("荀爽-Herakleios");
      expect(content).toContain("kentang2017");
      expect(content).toContain("OPEN_SOURCE_NOTICES.md");
      expect(content).toContain("docs/legal/README.md");
    });

    it("verifies official site zh/en content imports from shared/legal/openSourceNotices", () => {
      const zhContent = fs.readFileSync(path.resolve(__dirname, "../../site/src/content/zh.ts"), "utf-8");
      const enContent = fs.readFileSync(path.resolve(__dirname, "../../site/src/content/en.ts"), "utf-8");
      const siteConfig = fs.readFileSync(path.resolve(__dirname, "../../site/src/config.ts"), "utf-8");

      expect(zhContent).toContain("shared/legal/openSourceNotices");
      expect(zhContent).toContain('getSiteCredits("zh")');
      expect(enContent).toContain("shared/legal/openSourceNotices");
      expect(enContent).toContain('getSiteCredits("en")');
      expect(siteConfig).toContain("shared/legal/openSourceNotices");
    });

    it("verifies all 6 legal and privacy documents exist in docs/legal/ with comprehensive content", () => {
      const legalDir = path.resolve(__dirname, "../../docs/legal");
      expect(fs.existsSync(legalDir)).toBe(true);

      const expectedFiles = [
        "README.md",
        "最终用户许可协议与服务条款.md",
        "隐私政策.md",
        "安全说明.md",
        "网络与数据传输说明.md",
        "开源与第三方组件声明.md",
      ];

      for (const file of expectedFiles) {
        const fullPath = path.join(legalDir, file);
        expect(fs.existsSync(fullPath)).toBe(true);
        const text = fs.readFileSync(fullPath, "utf-8");
        expect(text.length).toBeGreaterThan(200);
      }

      const eula = fs.readFileSync(path.join(legalDir, "最终用户许可协议与服务条款.md"), "utf-8");
      expect(eula).toContain("AGPL-3.0");
      expect(eula).toContain("传统文化研学");
      expect(eula).toContain("绝不构成任何专业建议");
      expect(eula).toContain("医学");
      expect(eula).toContain("投资理财");

      const privacy = fs.readFileSync(path.join(legalDir, "隐私政策.md"), "utf-8");
      expect(privacy).toContain("本地优先");
      expect(privacy).toContain("零遥测");
      expect(privacy).toContain("广告 SDK");
      expect(privacy).toContain("API Key");

      const security = fs.readFileSync(path.join(legalDir, "安全说明.md"), "utf-8");
      expect(security).toContain("127.0.0.1");
      expect(security).toContain("混淆");

      const network = fs.readFileSync(path.join(legalDir, "网络与数据传输说明.md"), "utf-8");
      expect(network).toContain("100% 离线脱机支持");
      expect(network).toContain("中国玄学史");
      expect(network).toContain("名人星盘数据库");

      const thirdParty = fs.readFileSync(path.join(legalDir, "开源与第三方组件声明.md"), "utf-8");
      expect(thirdParty).toContain("AGPL-3.0-only");
      expect(thirdParty).toContain("Swiss Ephemeris");
      expect(thirdParty).toContain("d3-celestial");
      expect(thirdParty).toContain("Astro-Databank");
      expect(thirdParty).toContain("taixuanshifa");
      expect(thirdParty).toContain("BSC5");
      expect(thirdParty).toContain("mXparser 4.4.2");
      expect(thirdParty).toContain("Noto Serif SC");
    });
  });
});
