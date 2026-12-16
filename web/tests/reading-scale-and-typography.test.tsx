import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReadingScalePreferenceControl } from "../src/components/workbench/ReadingScalePreferenceControl";
import { ProfileSettings } from "../src/pages/profile/ProfileSettings";
import {
  applyReadingScale,
  READING_SCALE_STORAGE_KEY,
  readReadingScale,
  saveReadingScale,
} from "../src/shell/readingScale";

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const readRepo = (rel: string) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

describe("全局霞鹜文楷字体架构与阅读字号动态缩放", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-reading-scale");
  });

  it("readingScale 默认标准档，支持读写、DOM 标记切换与非法值兜底", () => {
    expect(readReadingScale()).toBe("standard");
    expect(document.documentElement.hasAttribute("data-reading-scale")).toBe(false);

    expect(saveReadingScale("comfortable")).toBe("comfortable");
    expect(window.localStorage.getItem(READING_SCALE_STORAGE_KEY)).toBe("comfortable");
    expect(document.documentElement).toHaveAttribute("data-reading-scale", "comfortable");

    expect(saveReadingScale("large")).toBe("large");
    expect(document.documentElement).toHaveAttribute("data-reading-scale", "large");

    expect(saveReadingScale("standard")).toBe("standard");
    expect(document.documentElement.hasAttribute("data-reading-scale")).toBe(false);

    window.localStorage.setItem(READING_SCALE_STORAGE_KEY, "invalid-value");
    expect(readReadingScale()).toBe("standard");
    applyReadingScale("standard");
    expect(document.documentElement.hasAttribute("data-reading-scale")).toBe(false);
  });

  it("ReadingScalePreferenceControl 三档切换实时写入根属性并可持久化恢复", () => {
    const { unmount } = render(<ReadingScalePreferenceControl />);
    const group = screen.getByRole("radiogroup", { name: "全局阅读字号" });
    const standard = within(group).getByRole("radio", { name: "标准" });
    const comfortable = within(group).getByRole("radio", { name: "舒朗" });
    const large = within(group).getByRole("radio", { name: "大字" });

    expect(standard).toHaveAttribute("aria-checked", "true");
    fireEvent.click(comfortable);
    expect(comfortable).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement).toHaveAttribute("data-reading-scale", "comfortable");

    fireEvent.click(large);
    expect(large).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement).toHaveAttribute("data-reading-scale", "large");

    unmount();
    render(<ReadingScalePreferenceControl />);
    const reloadedGroup = screen.getByRole("radiogroup", { name: "全局阅读字号" });
    expect(within(reloadedGroup).getByRole("radio", { name: "大字" })).toHaveAttribute("aria-checked", "true");
  });

  it("ProfileSettings 外观区挂载阅读字号控件，不影响主题切换", () => {
    render(
      <ProfileSettings
        theme="ink"
        onThemeChange={vi.fn()}
        version="test-version"
        onOpenAbout={vi.fn()}
        onOpenLegal={vi.fn()}
      />,
    );
    const scaleGroup = screen.getByRole("radiogroup", { name: "全局阅读字号" });
    fireEvent.click(within(scaleGroup).getByRole("radio", { name: "舒朗" }));
    expect(document.documentElement).toHaveAttribute("data-reading-scale", "comfortable");
    expect(screen.getByLabelText("字号效果预览")).toBeInTheDocument();
  });

  it("主应用与官网字体令牌、光学抗锯齿、text-scale 与降级规则齐备", () => {
    const webTokens = readRepo("web/src/styles/v2/tokens.css");
    const webBase = readRepo("web/src/styles/v2/base.css");
    const webHtml = readRepo("web/index.html");
    const siteTokens = readRepo("site/src/styles/tokens.css");
    const siteBase = readRepo("site/src/styles/base.css");
    const siteHtml = readRepo("site/index.html");

    expect(webTokens).toContain('"LXGW WenKai Screen"');
    expect(webTokens).toContain("--xy-prose-scale:");
    expect(webTokens).toContain("--xy-ui-scale:");
    expect(webBase).toContain("font-synthesis: none;");
    expect(webBase).toContain("font-size-adjust: from-font;");
    expect(webBase).toContain("@supports not (font-size-adjust: from-font)");
    expect(webHtml).toContain('<meta name="text-scale" content="scale" />');
    expect(webHtml).toContain("xuanyu.reading.scale");

    expect(siteTokens).toContain('"LXGW WenKai Screen"');
    expect(siteBase).toContain("font-synthesis: none;");
    expect(siteBase).toContain("font-size-adjust: from-font;");
    expect(siteHtml).toContain('<meta name="text-scale" content="scale" />');
  });
});
