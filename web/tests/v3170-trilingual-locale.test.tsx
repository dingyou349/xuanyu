import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  __resetScriptModeForTest,
  __setConverterForTest,
  __setEnConverterForTest,
  __setEnHelpLoaderForTest,
  applyScriptMode,
  currentScriptMode,
  EN_KEEP_CLASS,
  isEnglishActive,
  isHantActive,
  SCRIPT_HANS,
  SCRIPT_HANT,
  UI_EN,
  withOriginalScript,
} from "../src/locale/scriptMode.js";
import { toEn } from "../src/locale/scriptConvert/enConverter.js";
import { softHyphenate, __setHyphenHelpForTest, hyphenForControl } from "../src/locale/winEnglishHyphen";
import { userNameClass, enOrdinal } from "../src/locale/uiEnglish";
import { LanguageControl } from "../src/locale/LanguageControl";
import { LidianScriptToggle } from "../src/pages/lidian/LidianScriptToggle";

describe("v3.17.0 trilingual locale engine (简体 / 繁體 / English)", () => {
  beforeEach(() => {
    __resetScriptModeForTest();
    __setEnHelpLoaderForTest(async () => ({}));
    __setEnConverterForTest(toEn);
    __setConverterForTest((text: string) =>
      text
        .replace(/历/g, "曆")
        .replace(/典/g, "典")
        .replace(/问/g, "問")
        .replace(/盘/g, "盤")
        .replace(/体/g, "體")
        .replace(/设/g, "設")
        .replace(/置/g, "置"),
    );
    document.body.innerHTML = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("data-xuanyu-script");
  });

  afterEach(() => {
    __resetScriptModeForTest();
    __setConverterForTest(null);
    __setEnConverterForTest(null);
    __setEnHelpLoaderForTest(null);
    __setHyphenHelpForTest(null);
    document.body.innerHTML = "";
  });

  it("translates Xuanyu overlay terms and preserves classical texts and personal names with zero-trace roundtrip", async () => {
    document.body.innerHTML = `
      <div id="app">
        <nav>
          <span id="brand">玄语</span>
          <span id="nav-oracle">问策</span>
          <span id="nav-charts">排盘</span>
          <span id="nav-lidian">历典</span>
          <span id="nav-settings">设置</span>
          <span id="opt-frame">交节比较</span>
          <span id="opt-ai">AI 照话操作当前页</span>
        </nav>
        <article id="classic" class="xuanyu-script-classic">谨案李虚中命书三卷</article>
        <strong id="person" class="${EN_KEEP_CLASS}">王木</strong>
        <span id="keep" class="xuanyu-script-keep">简体</span>
      </div>
    `;

    // 1. Switch to Traditional
    await applyScriptMode(SCRIPT_HANT);
    expect(currentScriptMode()).toBe("hant");
    expect(isHantActive()).toBe(true);
    expect(isEnglishActive()).toBe(false);
    expect(document.documentElement.getAttribute("lang")).toBe("zh-Hant");
    expect(document.documentElement.getAttribute("data-xuanyu-script")).toBe("hant");
    expect(document.getElementById("nav-oracle")?.textContent).toBe("問策");
    expect(document.getElementById("nav-lidian")?.textContent).toBe("曆典");
    expect(document.getElementById("keep")?.textContent).toBe("简体");

    // 2. Switch to English
    await applyScriptMode(UI_EN);
    expect(currentScriptMode()).toBe("en");
    expect(isEnglishActive()).toBe(true);
    expect(document.documentElement.getAttribute("lang")).toBe("en");
    expect(document.documentElement.getAttribute("data-xuanyu-script")).toBe("en");
    expect(document.getElementById("brand")?.textContent).toBe("Xuanyu");
    expect(document.getElementById("nav-oracle")?.textContent).toBe("Oracle");
    expect(document.getElementById("nav-charts")?.textContent).toBe("Charts");
    expect(document.getElementById("nav-lidian")?.textContent).toBe("Almanac");
    expect(document.getElementById("nav-settings")?.textContent).toBe("Settings");
    expect(document.getElementById("opt-frame")?.textContent).toBe("Solar-Term Basis");
    expect(document.getElementById("opt-ai")?.textContent).toBe("AI In-Page Control");
    // Classical text & user personal name MUST remain untouched
    expect(document.getElementById("classic")?.textContent).toBe("谨案李虚中命书三卷");
    expect(document.getElementById("person")?.textContent).toBe("王木");
    expect(document.getElementById("keep")?.textContent).toBe("简体");

    // 3. Export / clipboard protection via withOriginalScript temporarily restores Simplified Chinese
    const rootEl = document.getElementById("app")!;
    const captured = await withOriginalScript(
      () => ({
        brand: document.getElementById("brand")?.textContent,
        oracle: document.getElementById("nav-oracle")?.textContent,
      }),
      { roots: [rootEl] },
    );
    expect(captured).toEqual({ brand: "玄语", oracle: "问策" });
    // After withOriginalScript completes, English UI is restored
    expect(document.getElementById("brand")?.textContent).toBe("Xuanyu");

    // 4. Switch back to Simplified — zero-trace exact restoration
    await applyScriptMode(SCRIPT_HANS);
    expect(currentScriptMode()).toBe("hans");
    expect(document.documentElement.getAttribute("data-xuanyu-script")).toBe("hans");
    expect(document.documentElement.getAttribute("lang")).toBeNull();
    expect(document.getElementById("brand")?.textContent).toBe("玄语");
    expect(document.getElementById("nav-oracle")?.textContent).toBe("问策");
    expect(document.getElementById("nav-lidian")?.textContent).toBe("历典");
    expect(document.getElementById("classic")?.textContent).toBe("谨案李虚中命书三卷");
    expect(document.getElementById("person")?.textContent).toBe("王木");
  });

  it("soft-hyphenates long English words on narrow Windows buttons without altering short/regular words", () => {
    expect(softHyphenate("Transformations")).toBe("Trans\u00ADforma\u00ADtions");
    expect(softHyphenate("Correspondences")).toBe("Correspon\u00ADdences");
    expect(softHyphenate("Superior")).toBe("Superior");

    const btn = document.createElement("button");
    document.body.appendChild(btn);
    __setHyphenHelpForTest(true);
    expect(hyphenForControl("Transformations", btn)).toBe("Trans\u00ADforma\u00ADtions");
    __setHyphenHelpForTest(false);
    expect(hyphenForControl("Transformations", btn)).toBe("Transformations");
  });

  it("protects user names and formats English ordinals cleanly", () => {
    expect(userNameClass("王木")).toBe(EN_KEEP_CLASS);
    expect(userNameClass("内圈：本命")).toBeNull();
    expect(userNameClass("")).toBeNull();
    expect(enOrdinal(1)).toBe("1st");
    expect(enOrdinal(2)).toBe("2nd");
    expect(enOrdinal(3)).toBe("3rd");
    expect(enOrdinal(11)).toBe("11th");
    expect(enOrdinal(22)).toBe("22nd");
  });

  it("renders 3-way language switchers in LanguageControl and LidianScriptToggle", async () => {
    const { unmount } = render(<LanguageControl />);
    expect(screen.getByRole("radio", { name: "简体" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "繁體" })).toBeTruthy();
    const enRadio = screen.getByRole("radio", { name: "English" });
    fireEvent.click(enRadio);
    await waitFor(() => expect(currentScriptMode()).toBe("en"));
    unmount();

    render(<LidianScriptToggle />);
    expect(screen.getByRole("button", { name: "简体" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "繁體" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "English" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "简体" }));
    await waitFor(() => expect(currentScriptMode()).toBe("hans"));
  });
});
