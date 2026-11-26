import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { AboutModal } from "../src/components/AboutModal";
import { ProfileCenter } from "../src/profile/ProfileCenter";
import { XuanShiView } from "../src/xuanshi/XuanShiView";
import { AstrodataView } from "../src/database/AstrodataView";
import { getActiveProfile } from "../src/profile/profileManager";

describe("Open-Source Attribution & Credits (星阙 XingQue) & Legal Compliance", () => {
  const GITHUB_REPO_URL = "https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows";
  const GITHUB_LEGAL_URL = "https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows/tree/main/docs/legal";

  beforeEach(() => {
    localStorage.clear();
  });

  describe("1. AboutModal Component - Open-Source Tab & Navigation", () => {
    it("renders modal content with XingQue attributions, repository link, and upstream licenses when open", () => {
      const handleClose = vi.fn();
      render(<AboutModal isOpen={true} onClose={handleClose} appVersion="0.3.0" />);

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByText(/ABOUT · 开源致谢与项目渊源/i)).toBeInTheDocument();
      expect(screen.getByText(/星阙 \(XingQue\) 开源项目引用与致谢/i)).toBeInTheDocument();

      // Check GitHub repository link
      const repoLink = screen.getByRole("link", { name: /Horace-Maxwell\/Horosa-Web-App-comprehensively-improved-Windows ↗/i });
      expect(repoLink).toBeInTheDocument();
      expect(repoLink).toHaveAttribute("href", GITHUB_REPO_URL);

      // Check author and founder acknowledgments
      expect(screen.getByText(/郑大哥/i)).toBeInTheDocument();
      expect(screen.getByText(/荀爽-Herakleios/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Horace-Maxwell/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/kentang2017/i)).toBeInTheDocument();

      // Check module details
      expect(screen.getByText(/中国玄学史 \(XuanShi\) 完整移植/i)).toBeInTheDocument();
      expect(screen.getByText(/7,921 条重大玄学事件/i)).toBeInTheDocument();
      expect(screen.getByText(/27,196 条历代天象记录/i)).toBeInTheDocument();
      expect(screen.getByText(/3,469 位先贤宗师列传/i)).toBeInTheDocument();

      // Check Astrodata details
      expect(screen.getByText(/名人星盘数据库 \(Astrodata\)/i)).toBeInTheDocument();
      expect(screen.getByText(/59,199 份权威名人星盘档案/i)).toBeInTheDocument();

      // Check Calculation Models
      expect(screen.getByText(/多技法排盘与数理模型借鉴/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Swiss Ephemeris/i).length).toBeGreaterThanOrEqual(2);

      // Check upstream academic licenses
      expect(screen.getByText(/Astro-Databank \/ Astrodienst AG/i)).toBeInTheDocument();
      expect(screen.getByText(/GNU AGPL-3.0/i)).toBeInTheDocument();
      expect(screen.getByText(/d3-celestial/i)).toBeInTheDocument();
      expect(screen.getByText(/BSD 3-Clause License/i)).toBeInTheDocument();
      expect(screen.getByText(/Wikipedia \(维基百科\)/i)).toBeInTheDocument();
      expect(screen.getByText(/CC BY-SA 4.0/i)).toBeInTheDocument();
      fireEvent.click(screen.getByText("Liquid Glass OSS"));
      expect(screen.getByText(/Copyright \(c\) 2026 Liquid Glass OSS contributors/)).toBeVisible();
      expect(screen.getByText(/Copyright \(c\) 2026 Liquid Glass OSS contributors/)).toHaveTextContent(/The above copyright notice and this permission notice/);
      fireEvent.click(screen.getByText("Glassy UI"));
      expect(screen.getByText(/Copyright \(c\) 2026 Glassy UI contributors/)).toBeVisible();
      fireEvent.click(screen.getByText("shadcn/ui"));
      expect(screen.getByText(/Copyright \(c\) 2023 shadcn/)).toBeVisible();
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
    it("switches to Legal & Privacy tab and renders disclaimers and privacy guarantees", () => {
      render(<AboutModal isOpen={true} onClose={vi.fn()} appVersion="0.3.0" />);

      // Click on the tab button
      const legalTabBtn = screen.getByRole("button", { name: /法律声明与隐私政策/i });
      fireEvent.click(legalTabBtn);

      // Verify disclaimer section
      expect(screen.getByText(/传统文化研学与重大免责声明 \(Disclaimer\)/i)).toBeInTheDocument();
      expect(screen.getByText(/文化研学与娱乐性质/i)).toBeInTheDocument();
      expect(screen.getByText(/绝对非专业建议/i)).toBeInTheDocument();
      expect(screen.getByText(/决策自负与理性认知/i)).toBeInTheDocument();

      // Verify Local-First privacy section
      expect(screen.getByText(/本地优先与隐私安全保障 \(Local-First Privacy\)/i)).toBeInTheDocument();
      expect(screen.getByText(/本地驻留与零中心化收集/i)).toBeInTheDocument();
      expect(screen.getByText(/零追踪、零埋点、无广告/i)).toBeInTheDocument();
      expect(screen.getByText(/用户自备 AI Key \(BYOK\) 安全隔离/i)).toBeInTheDocument();
      expect(screen.getByText(/100% 离线脱机支持/i)).toBeInTheDocument();

      // Verify docs matrix items
      expect(screen.getByText(/最终用户许可协议与服务条款/i)).toBeInTheDocument();
      expect(screen.getByText(/隐私政策 \(Privacy Policy\)/i)).toBeInTheDocument();
      expect(screen.getByText(/安全架构与防护说明/i)).toBeInTheDocument();
      expect(screen.getByText(/网络与数据传输说明/i)).toBeInTheDocument();
      expect(screen.getByText(/开源与第三方组件声明/i)).toBeInTheDocument();

      // Verify legal link to GitHub
      const legalLink = screen.getByRole("link", { name: /GitHub 文档库 ↗/i });
      expect(legalLink).toBeInTheDocument();
      expect(legalLink).toHaveAttribute("href", GITHUB_LEGAL_URL);
    });

    it("opens directly to legal tab when defaultTab='legal'", () => {
      render(<AboutModal isOpen={true} onClose={vi.fn()} defaultTab="legal" />);

      expect(screen.getByText(/传统文化研学与重大免责声明 \(Disclaimer\)/i)).toBeInTheDocument();
      expect(screen.getByText(/本地优先与隐私安全保障 \(Local-First Privacy\)/i)).toBeInTheDocument();
    });

    it("can navigate from about tab quick button to legal tab", () => {
      render(<AboutModal isOpen={true} onClose={vi.fn()} defaultTab="about" />);

      const quickBtn = screen.getByRole("button", { name: /查看完整法律免责与隐私规范 →/i });
      fireEvent.click(quickBtn);

      expect(screen.getByText(/传统文化研学与重大免责声明 \(Disclaimer\)/i)).toBeInTheDocument();
    });
  });

  describe("3. ProfileCenter Integration & Legal Disclaimer", () => {
    it("renders XingQue open-source attribution card with repo link and legal disclaimer banner in ProfileCenter", () => {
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

      const repoLink = screen.getByRole("link", { name: /访问开源项目 GitHub 仓库/i });
      expect(repoLink).toBeInTheDocument();
      expect(repoLink).toHaveAttribute("href", GITHUB_REPO_URL);

      // Check legal disclaimer notice in ProfileCenter
      expect(screen.getByText(/免责与隐私规范/i)).toBeInTheDocument();
      const legalDocsLink = screen.getByRole("link", { name: /查看官方法律文档 \(Docs Legal\) ↗/i });
      expect(legalDocsLink).toBeInTheDocument();
      expect(legalDocsLink).toHaveAttribute("href", GITHUB_LEGAL_URL);
    });
  });

  describe("4. Sub-views Attribution Badges & Direct Links", () => {
    it("preserves XuanShiView 1:1 authentic header layout with attribution externalized to About & Profile", async () => {
      render(<XuanShiView />);

      expect(screen.getByRole("heading", {name:"玄学史"})).toBeInTheDocument();
      expect(screen.getByText("CHINESE METAPHYSICS HISTORY")).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/考索史实、天象、宗师…/i)).toBeInTheDocument();
      // 致谢开源项目已按规范移至模块外部 (关于弹窗与个人中心)，玄学史保持 1:1 界面视觉
      expect(screen.queryByRole("link", { name: /致谢开源项目「星阙」/i })).toBeNull();
    });

    it("renders the XingQue open-source badge with repo link in AstrodataView header", () => {
      render(<AstrodataView />);

      const badge = screen.getByRole("link", { name: /致谢开源项目「星阙」/i });
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveAttribute("href", GITHUB_REPO_URL);
    });
  });

  describe("5. Documentation & Repository Legal Integrity", () => {
    it("verifies OPEN_SOURCE_NOTICES.md exists and contains accurate attribution, repo URL, and legal doc index", () => {
      const filePath = path.resolve(__dirname, "../../OPEN_SOURCE_NOTICES.md");
      expect(fs.existsSync(filePath)).toBe(true);

      const content = fs.readFileSync(filePath, "utf-8");
      expect(content).toContain("星阙 (XingQue");
      expect(content).toContain("Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows");
      expect(content).toContain("郑大哥");
      expect(content).toContain("荀爽-Herakleios");
      expect(content).toContain("kentang2017");
      expect(content).toContain("中国玄学史 (XuanShi) 完整移植");
      expect(content).toContain("7,921 条重大玄学事件");
      expect(content).toContain("27,196 条历代天象记录");
      expect(content).toContain("3,469 位历代名家人物名册");
      expect(content).toContain("59,199 份权威名人案例库");
      expect(content).toContain("Swiss Ephemeris");
      expect(content).toContain("Astro-Databank");
      expect(content).toContain("AGPL-3.0");
      expect(content).toContain("法律合规与隐私保护文档体系");
      expect(content).toContain("docs/legal/README.md");
    });

    it("verifies README.md mentions XingQue attribution section and legal docs", () => {
      const readmePath = path.resolve(__dirname, "../../README.md");
      expect(fs.existsSync(readmePath)).toBe(true);

      const content = fs.readFileSync(readmePath, "utf-8");
      expect(content).toContain("开源项目引用与致谢 (Open-Source Attribution & Credits)");
      expect(content).toContain("Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows");
      expect(content).toContain("郑大哥");
      expect(content).toContain("荀爽-Herakleios");
      expect(content).toContain("kentang2017");
      expect(content).toContain("OPEN_SOURCE_NOTICES.md");
      expect(content).toContain("docs/legal/README.md");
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

      // Verify Terms of Service content
      const eula = fs.readFileSync(path.join(legalDir, "最终用户许可协议与服务条款.md"), "utf-8");
      expect(eula).toContain("AGPL-3.0");
      expect(eula).toContain("传统文化研学");
      expect(eula).toContain("绝不构成任何专业建议");
      expect(eula).toContain("医学");
      expect(eula).toContain("投资理财");

      // Verify Privacy Policy content
      const privacy = fs.readFileSync(path.join(legalDir, "隐私政策.md"), "utf-8");
      expect(privacy).toContain("本地优先");
      expect(privacy).toContain("零遥测");
      expect(privacy).toContain("广告 SDK");
      expect(privacy).toContain("API Key");

      // Verify Security content
      const security = fs.readFileSync(path.join(legalDir, "安全说明.md"), "utf-8");
      expect(security).toContain("127.0.0.1");
      expect(security).toContain("混淆");

      // Verify Network content
      const network = fs.readFileSync(path.join(legalDir, "网络与数据传输说明.md"), "utf-8");
      expect(network).toContain("100% 离线脱机支持");
      expect(network).toContain("中国玄学史");
      expect(network).toContain("名人星盘数据库");

      // Verify 3rd party notice content
      const thirdParty = fs.readFileSync(path.join(legalDir, "开源与第三方组件声明.md"), "utf-8");
      expect(thirdParty).toContain("Swiss Ephemeris");
      expect(thirdParty).toContain("d3-celestial");
      expect(thirdParty).toContain("Astro-Databank");
    });
  });
});
