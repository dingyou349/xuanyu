import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as ts from "typescript";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AI_BRAND_NAME,
  AI_SHORT_NAME,
  CANONICAL_THEMES,
  CANONICAL_THEME_NAMES,
  CANONICAL_THEME_SLASH_LABEL,
  EXPORT_ACTION_LABEL,
  formatCanonicalThemeList,
  formatTechniqueCountLabel,
  formatWanxiangIntentCardsSummary,
  getTechniqueCount,
  getWanxiangIntentTitles,
} from "../src/design/uiCopy";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import { WANXIANG_INTENT_CARDS } from "../src/pages/technique/wanxiangPlainGuide";
import {
  PUBLIC_LICENSE_URLS,
  clearBundledLicenseCache,
  loadBundledLicenseText,
  resolveBundledLicenseUrl,
} from "../src/components/about/bundledLicenses";
import HelpBook, { type HelpBookData } from "../src/renderers/help/HelpBook";
import { HelpSheet } from "../src/renderers/help/HelpSheet";
import { buildDianjiHtmlExport } from "../src/dianji/dianjiExport";
import { certificateIntegrity, runFromCertificate } from "../src/verify/certMatch";

const SAMPLE_BOOK: HelpBookData = {
  title: "测试术数 · 操作手册",
  groups: [
    {
      key: "basics",
      label: "基础入门",
      chapters: [
        {
          key: "intro",
          label: "排盘总览",
          render: () => <p>支持真太阳时校准与离线本地排盘，结果可保存至个人档案。</p>,
        },
        {
          key: "themes",
          label: "外观与阅读",
          render: () => <p>内置松墨、宣纸与素白三种外观，护眼清晰。</p>,
        },
      ],
    },
    {
      key: "advanced",
      label: "进阶应用",
      chapters: [
        {
          key: "export",
          label: "导出与分享",
          render: () => <p>通过分享与导出生成离线文档或跨端二维码链接。</p>,
        },
      ],
    },
  ],
};

function extractUserFacingTextLiterals(fileRelFromWeb: string): string[] {
  const abs = resolve(process.cwd(), fileRelFromWeb);
  const src = readFileSync(abs, "utf8");
  const kind = fileRelFromWeb.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(abs, src, ts.ScriptTarget.Latest, true, kind);
  const out: string[] = [];

  const visit = (node: ts.Node) => {
    if (
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isTypeNode(node)
    ) {
      return;
    }
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const isPropKey = ts.isPropertyAssignment(node.parent) && node.parent.name === node;
      if (!isPropKey) out.push(node.text);
      return;
    }
    if (ts.isJsxText(node)) {
      const txt = node.getText(sf);
      if (txt.trim()) out.push(txt);
      return;
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return out;
}

afterEach(() => {
  cleanup();
  clearBundledLicenseCache();
  vi.restoreAllMocks();
});

describe("Wave 3 · Canonical Single-Source UI Lexicon (uiCopy.ts)", () => {
  it("locks canonical AI brand, export label, and 3-theme order & subtitles", () => {
    expect(AI_BRAND_NAME).toBe("灵枢问策");
    expect(AI_SHORT_NAME).toBe("问策");
    expect(EXPORT_ACTION_LABEL).toBe("分享与导出");
    expect(CANONICAL_THEME_NAMES).toEqual(["松墨", "宣纸", "素白"]);
    expect(CANONICAL_THEME_SLASH_LABEL).toBe("松墨 / 宣纸 / 素白");
    expect(formatCanonicalThemeList()).toBe("「松墨」「宣纸」「素白」");
    expect(CANONICAL_THEMES.map((t) => [t.label, t.subtitle])).toEqual([
      ["松墨", "深邃玄黑 · 护眼观星"],
      ["宣纸", "温润宣纸 · 经典雅致"],
      ["素白", "纯净素白 · 明澈简净"],
    ]);
  });

  it("auto-derives technique counts and Wanxiang intent card titles from live sources", () => {
    expect(getTechniqueCount()).toBe(TECHNIQUE_MENU.length);
    expect(formatTechniqueCountLabel()).toBe(`${TECHNIQUE_MENU.length} 门术数`);
    expect(getWanxiangIntentTitles()).toEqual(WANXIANG_INTENT_CARDS.map((c) => c.title));
    const summary4 = formatWanxiangIntentCardsSummary(4);
    for (const card of WANXIANG_INTENT_CARDS.slice(0, 4)) {
      expect(summary4).toContain(`「${card.title}」`);
    }
  });
});

describe("Wave 3 · HelpBook In-Manual Search & HelpSheet Sync", () => {
  it("filters chapters by keyword across title & body, displays match count, and resets cleanly", async () => {
    render(<HelpBook book={SAMPLE_BOOK} />);
    const searchInput = screen.getByRole("searchbox", { name: "搜索手册章节与正文" });
    expect(searchInput).toBeInTheDocument();

    // Search body term unique to the 3rd chapter ("二维码")
    fireEvent.change(searchInput, { target: { value: "二维码" } });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("命中 1 / 3 章"));
    expect(screen.getByRole("heading", { level: 2, name: "导出与分享" })).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "手册章节" });
    expect(within(nav).getByRole("button", { name: "导出与分享" })).toBeInTheDocument();
    expect(within(nav).queryByRole("button", { name: "排盘总览" })).toBeNull();
    expect(screen.getByRole("note", { name: "本章匹配片段" })).toHaveTextContent("二维码");

    // Non-matching query displays empty state and clear button
    fireEvent.change(searchInput, { target: { value: "不存在的术语XYZ" } });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("未找到包含「不存在的术语XYZ」的章节"));
    fireEvent.click(screen.getAllByRole("button", { name: "清除搜索" })[0]!);
    expect((searchInput as HTMLInputElement).value).toBe("");
    expect(within(nav).getByRole("button", { name: /排盘总览/ })).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "外观与阅读" })).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "导出与分享" })).toBeInTheDocument();
  });

  it("HelpSheet derives live Wanxiang card titles, canonical themes (no 银灰), and touch-aware shortcut hints", () => {
    const techView = render(<HelpSheet open kind="techniques" onClose={vi.fn()} />);
    for (const card of WANXIANG_INTENT_CARDS.slice(0, 4)) {
      expect(screen.getByText(new RegExp(card.title))).toBeInTheDocument();
    }
    expect(screen.queryByText(/看性格与天赋|看感情合盘|遇事求测|查老黄历/)).toBeNull();
    expect(document.querySelector(".help-sheet-kbd-hint")).not.toBeNull();
    expect(document.querySelector(".help-sheet-touch-hint")).not.toBeNull();
    techView.unmount();

    render(<HelpSheet open kind="profile" onClose={vi.fn()} />);
    expect(screen.getByText(/松墨 \/ 宣纸 \/ 素白/)).toBeInTheDocument();
    expect(screen.queryByText(/银灰/)).toBeNull();
  });
});

describe("Wave 3 · Bundled License Asset Path Resolution", () => {
  it("resolves public license URLs via resolveAssetUrl including under /app/ subpaths", async () => {
    const base = document.createElement("base");
    base.href = "https://example.com/app/index.html";
    document.head.appendChild(base);
    try {
      expect(resolveBundledLicenseUrl("motion")).toBe("https://example.com/app/licenses/motion.txt");
      expect(resolveBundledLicenseUrl("bsc5")).toBe(
        "https://example.com/app/data/planetarium/bsc5-LICENSE.txt",
      );
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response("MIT License text", { status: 200 }));
      const text = await loadBundledLicenseText("motion");
      expect(text).toBe("MIT License text");
      expect(fetchSpy).toHaveBeenCalledWith("https://example.com/app/licenses/motion.txt");
    } finally {
      base.remove();
    }
    for (const url of Object.values(PUBLIC_LICENSE_URLS)) {
      expect(url).toBeTruthy();
    }
  });
});

describe("Wave 3 · Dianji Export & Verify Copy Hygiene", () => {
  it("dianji HTML export emits canonical data-theme='paper' + data-xuanyu-tone and 松墨/宣纸/素白 without 银灰", () => {
    const html = buildDianjiHtmlExport({
      book: {
        id: "demo",
        title: "渊海子平",
        category: "子平命理",
        author: "徐升",
        dynasty: "宋",
        era: "宋",
        completeness: "complete",
        completenessLabel: "完整",
        charCount: 100,
        chapterCount: 1,
        provider: "kanripo",
        source: {
          provider: "kanripo",
          name: "漢籍リポジトリ (Kanripo)",
          url: "https://www.kanripo.org/text/KR5c0001",
          license: "CC BY-SA 4.0",
          licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
          retrieved: "2026-01-01",
        },
        edition: null,
        editionNote: null,
        caveats: [],
        readingStatus: "punctuated",
        punctuationStatus: "modern",
        figureCount: 0,
        missingFigureCount: 0,
        layout: "horizontal",
        headCount: 0,
        scanPages: 0,
        chapters: [{ idx: 0, title: "卷一", charCount: 100 }],
      },
      layer: "reading",
      scope: "book",
      chapters: [{ idx: 0, title: "卷一", charCount: 100, paragraphs: ["正文测试。"] }],
    });
    expect(html).toContain('<html lang="zh-Hans" data-theme="paper" data-xuanyu-tone="xuan">');
    expect(html).toContain('html[data-theme="paper"][data-xuanyu-tone="snow"]');
    expect(html).toContain("setTheme('ink')\">松墨");
    expect(html).toContain("setTheme('xuan')\">宣纸");
    expect(html).toContain("setTheme('snow')\">素白");
    expect(html).not.toContain("银灰");
    expect(html).not.toContain('data-theme="xuan"');
    expect(html).not.toContain('data-theme="snow"');
  });

  it("verify certMatch scrubs 凭据 while preserving integrity & recomputation error reporting", () => {
    const errInvalid = certificateIntegrity(null);
    expect(errInvalid).toContain("校验证明");
    expect(errInvalid).not.toContain("凭据");

    const record = runFromCertificate(
      {
        format: "horosa-verify-certificate/1",
        cases: { count: 10 },
        statements: [],
        definitions: [],
        fingerprints: { claim: "abc", statements: "def" },
      },
      "abc",
    );
    expect(record.note).toContain("校验证明");
    expect(record.note).not.toContain("凭据");
  });
});

describe("Wave 3 · Zero Forbidden User-Facing Copy in All Owned Modules", () => {
  const OWNED_MODULES = [
    "src/design/uiCopy.ts",
    "src/components/module-form/completeModuleDirectory.ts",
    "src/components/module-form/moduleConstants.ts",
    "src/database/AstrodataView.tsx",
    "src/shell/GlobalSettingsDialog.tsx",
    "src/app/AppWorkbenchStage.tsx",
    "src/dianji/DianJiCloudLibrary.tsx",
    "src/dianji/DianJiWorkspace.tsx",
    "src/dianji/dianjiExport.ts",
    "src/verify/certMatch.ts",
    "src/verify/VerifyResults.tsx",
    "src/verify/VerifyWorkspace.tsx",
    "src/renderers/help/HelpBook.tsx",
    "src/renderers/help/HelpSheet.tsx",
    "src/renderers/help/AIAnalysisHelpDoc.tsx",
    "src/renderers/help/AstroHelpDoc.tsx",
    "src/renderers/help/CalendarHelpDoc.tsx",
    "src/renderers/help/DianjiHelpDoc.tsx",
    "src/renderers/help/FengshuiHelpDoc.tsx",
    "src/renderers/help/GuazhanHelpDoc.tsx",
    "src/renderers/help/PlanetariumHelpDoc.tsx",
    "src/renderers/help/VerifyHelpDoc.tsx",
  ];

  const FORBIDDEN_TERMS = [
    "您",
    "接口",
    "凭据",
    "未取数",
    "PC 宿主",
    "PC 快照",
    "PC端",
    "银灰",
    "Gong12Helper",
    "BSC5",
    "cnyibu/",
    "QI_METHODS",
    "择日九宿主",
    "影子副本",
    "全量备份(zip)",
    "存储健康",
  ];

  it("contains zero forbidden internal/protocol/legacy terms across all modified user-facing modules", () => {
    const offenders: string[] = [];
    for (const file of OWNED_MODULES) {
      const literals = extractUserFacingTextLiterals(file);
      for (const text of literals) {
        for (const term of FORBIDDEN_TERMS) {
          if (text.includes(term)) {
            offenders.push(`${file} [${term}]: ${text.replace(/\s+/g, " ").trim().slice(0, 80)}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
