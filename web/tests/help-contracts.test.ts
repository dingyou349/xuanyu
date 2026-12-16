/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HELP_DOC_BY_KEY, HELP_UNMAPPED_KINDS, getHelpDoc, getHelpTitle } from "../src/renderers/help/helpRegistry";
import { HELP_PAGE_KEYS, resolveHelpKey } from "../src/renderers/help/helpKeys";
import { helpBookToText, helpElementToText } from "../src/renderers/help/helpBookText";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import { contractKinds } from "./helpers/contractCatalog";
import oracle from "./fixtures/help-books-v314.json";

describe("help-coverage", () => {
/**
 * 帮助手册覆盖率：契约 40 kind 必须全覆盖，且「漏登记集合」必须等于登记的白名单。
 * 空白名单是目标值；未来契约新增 kind 而手册没跟上时，这里先红，不会静默空态。
 */
describe("help coverage — 契约 kind 全覆盖", () => {
  const contract = contractKinds();

  it("reads the 40-kind contract catalog from rust", () => {
    expect(contract).toHaveLength(40);
  });

  it("registers a manual for every contract kind", () => {
    const uncovered = contract.filter((kind) => getHelpDoc(kind) === null);
    expect(uncovered).toEqual([...HELP_UNMAPPED_KINDS]);
    expect(HELP_UNMAPPED_KINDS).toEqual([]);
  });

  it("never silently returns null for a contract kind (explicit failure mode stays for unknown keys)", () => {
    for (const kind of contract) {
      expect(getHelpDoc(kind), `契约 kind ${kind} 缺手册`).not.toBeNull();
      expect(getHelpTitle(kind)).not.toBe("");
    }
    expect(getHelpDoc("not-a-real-kind")).toBeNull();
    expect(getHelpDoc(undefined)).toBeNull();
  });

  it("covers every menu-reachable kind (menu.kind ∪ subtab.kind)", () => {
    const kinds = new Set<string>();
    for (const menu of TECHNIQUE_MENU) {
      if (menu.kind) kinds.add(menu.kind);
      for (const tab of menu.subtabs ?? []) if (tab.kind) kinds.add(tab.kind);
    }
    const missing = [...kinds].filter((kind) => getHelpDoc(kind) === null).sort();
    expect(missing).toEqual([]);
  });

  it("gives Chinese titles to kinds that have no TECHNIQUE_METADATA entry", () => {
    for (const kind of ["guice", "xiaoliuren", "feigong"]) {
      const title = getHelpTitle(kind);
      expect(title).not.toBe(kind);
      expect(title).toMatch(/[\u4e00-\u9fa5]/);
    }
  });
});

describe("help key resolution — 页面键优先于残留 kind", () => {
  it("uses the page key on AI / 数据库 / 玄学史 / 典籍 / 验证 pages", () => {
    expect(HELP_PAGE_KEYS).toEqual(["ai", "astrodata", "xuanshi", "dianji", "verify"]);
    expect(resolveHelpKey("ai", "astrology")).toBe("ai");
    expect(resolveHelpKey("astrodata", "bazi")).toBe("astrodata");
    expect(resolveHelpKey("xuanshi", "ziwei")).toBe("xuanshi");
    expect(resolveHelpKey("dianji", "bazi")).toBe("dianji");
    expect(resolveHelpKey("verify", "qimen")).toBe("verify");
    expect(getHelpTitle("dianji")).toBe("典籍");
    expect(getHelpTitle("verify")).toBe("验证");
  });

  it("falls back to the technique kind on every other page", () => {
    expect(resolveHelpKey("chart", "bazi")).toBe("bazi");
    expect(resolveHelpKey("home", null)).toBe("home");
    expect(resolveHelpKey("chart", null)).toBe("");
    expect(resolveHelpKey(undefined, "jinkou")).toBe("jinkou");
  });

  it("keeps page keys registered in the manual registry", () => {
    for (const key of HELP_PAGE_KEYS) expect(HELP_DOC_BY_KEY[key]).toBeTruthy();
  });
});
});

describe("help-books-fidelity", () => {
  const manuals = import.meta.glob("../src/renderers/help/*HelpDoc.tsx", { eager: true, import: "default" }) as Record<string, any>;
  afterEach(() => cleanup());

  it("matches every v3.14 book title, group, and chapter hierarchy cleanly in DOM & text", () => {
    const adaptedLabel = (docName: string, key: string, label: string) =>
      docName === "AIAnalysisHelpDoc"
        ? (key === "provider" ? "模型与接入" : key === "context" ? "关联盘面与参考资料" : key === "mount" ? "技法选用设置" : label)
        : label;

    for (const expected of oracle.documents) {
      const localName = expected.name === "LiurengHelpDoc" ? "LiuRenHelpDoc" : expected.name;
      const Doc = manuals[`../src/renderers/help/${localName}.tsx`];
      expect(Doc?.book, `${expected.name} missing HELP_BOOK`).toBeDefined();
      expect(Doc.book.title, expected.name).toBe(expected.title);

      const summary = Doc.book.groups.map((group: any) => ({
        key: group.key,
        label: group.label,
        chapters: group.chapters.map((chapter: any) => ({ key: chapter.key, label: chapter.label })),
      }));
      expect(summary).toEqual(
        expected.groups.map((group) => ({
          key: group.key,
          label: group.label,
          chapters: group.chapters.map((chapter) => ({
            key: chapter.key,
            label: adaptedLabel(expected.name, chapter.key, chapter.label),
          })),
        })),
      );

      expect(helpBookToText(Doc.book).length, expected.name).toBeGreaterThan(200);
      for (const chapter of Doc.book.groups.flatMap((group: any) => group.chapters)) {
        const node = chapter.render();
        const markup = renderToStaticMarkup(node);
        expect(markup.length, `${expected.name}/${chapter.key} markup`).toBeGreaterThan(20);
        expect(helpElementToText(node).trim().length, `${expected.name}/${chapter.key} text`).toBeGreaterThan(10);
      }

      const view = render(React.createElement(Doc));
      expect(view.container.textContent?.trim().length, `${expected.name} DOM`).toBeGreaterThan(100);
      view.unmount();
    }
  });
});
