/**
 * 各技法「操作手册（帮助弹窗）」移植护栏。
 *
 * 内容真值：本仓 src/renderers/help/** 由原版 PC 应用 components/help/**（及 components/guolao/GuoLaoHelpDoc.js）
 * **逐字移植**（只改 import / JSX 宿主：antd Tabs → 共享页签，antd 弹窗 → 本仓 HelpSheet），
 * 文案与判据一字未改。故本文件的三类判据都落在「渲染出来的文本」上：
 *   ① 注册表每个 key 都能渲染出该技法的标题（逐字比对手册首行标题）与足量正文；
 *   ② HelpSheet 打开 / 关闭（底部抽屉：标题 + 滚动正文 + 关闭）；
 *   ③ 抽查 3 个技法的关键判据文案逐字存在（断言字符串从原版文件原样抄来）；
 *   ④ 未注册 kind 显示「该技法暂无操作手册」——不伪造、不回落成别的技法手册。
 *
 * 渲染口径：class 组件直调 render() 取整篇元素树（跨全部页签，含惰性 groups[].items[].render），
 * 再各自 DOM 渲染一次冒烟（共享页签只在 DOM 渲染时才会真正按选中项裁正文）。
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import {helpTextOf,helpBookToText,helpElementToText} from "../src/renderers/help/helpText";
import reference from "./fixtures/help-books-v314.json";
import { fireEvent, render } from "@testing-library/react";
import {
  HELP_DOC_BY_KEY,
  getHelpDoc,
  getHelpTitle,
} from "../src/renderers/help/helpRegistry";
import { HELP_SHEET_EMPTY_TEXT, HelpSheet } from "../src/renderers/help/HelpSheet";

/** Full chapter text, shared with the read-only help resource. */
const fullDocText = (Comp: React.ComponentType) => {
  const book=(Comp as any).book;
  return book?helpBookToText(book):helpElementToText(React.createElement(Comp));
};
const flatDocText=(Comp:React.ComponentType)=>fullDocText(Comp).replace(/\n/g, "");
const manuals=import.meta.glob('../src/renderers/help/*HelpDoc.tsx',{eager:true,import:'default'}) as Record<string,React.ComponentType>;
const alias:Record<string,string>={LiurengHelpDoc:'LiuRenHelpDoc'};
const expectedTitles=new Map<React.ComponentType,string>(reference.documents.map(doc=>[manuals[`../src/renderers/help/${alias[doc.name]??doc.name}.tsx`],doc.title]));
expectedTitles.set(HELP_DOC_BY_KEY.acg,'占星地图 · 操作手册');
expectedTitles.set(HELP_DOC_BY_KEY.mundane,'世俗盘 · 操作手册');
expectedTitles.set(HELP_DOC_BY_KEY.babylon,'巴比伦 · 操作手册');
expectedTitles.set(HELP_DOC_BY_KEY.dianji,'典籍 · 操作手册');
expectedTitles.set(HELP_DOC_BY_KEY.verify,'验证 · 操作手册');

describe("技法操作手册 · 注册表", () => {
  it("注册表非空，且每个 key 都有对应的标题与组件", () => {
    const keys = Object.keys(HELP_DOC_BY_KEY);
    expect(keys.length).toBeGreaterThanOrEqual(29);
    keys.forEach((key) => {
      expect([key, typeof HELP_DOC_BY_KEY[key]]).toEqual([key, "function"]);
    });
    for(const key of keys)expect(expectedTitles.has(HELP_DOC_BY_KEY[key]),key).toBe(true);
  });

  it("① 每个 kind 都能渲染出对应标题与足量正文（不抛、不空壳）", () => {
    Object.keys(HELP_DOC_BY_KEY).forEach((key) => {
      const Comp = HELP_DOC_BY_KEY[key];
      let text = "";
      expect(() => {
        text = fullDocText(Comp);
      }).not.toThrow();
      // 空壳手册（只有标题没有内容）同样算不合格
      expect([key, text.length > 400]).toEqual([key, true]);
      expect([key, text.indexOf(expectedTitles.get(Comp)!) >= 0]).toEqual([key, true]);
    });
  });

  it("① DOM 渲染冒烟：每个 kind 都能挂载，且首屏（默认页签）已是该技法手册", () => {
    Object.keys(HELP_DOC_BY_KEY).forEach((key) => {
      const Comp = HELP_DOC_BY_KEY[key];
      const view = render(<Comp />);
      const shown = view.container.textContent || "";
      expect([key, shown.indexOf(expectedTitles.get(Comp)!) >= 0]).toEqual([key, true]);
      expect([key, shown.length > 200]).toEqual([key, true]);
      view.unmount();
    });
  });

  it("三式合一 / 择日的手册按真实 kind 接通（不再因为是菜单 id 而落成空态）", () => {
    ["sanshi", "zeri"].forEach((key) => {
      expect([key, typeof HELP_DOC_BY_KEY[key]]).toEqual([key, "function"]);
      expect([key, fullDocText(HELP_DOC_BY_KEY[key]).length > 400]).toEqual([key, true]);
      expect([key, getHelpDoc(key)]).toEqual([key, HELP_DOC_BY_KEY[key]]);
    });
    expect(getHelpTitle("sanshi")).toBe("三式合一");
    expect(getHelpTitle("zeri")).toBe("择日");
    // Canonical page keys and legacy kind aliases share one complete book.
    expect(getHelpDoc("sanshiunited")).toBe(getHelpDoc("sanshi"));
  });

  it("④ 未注册 kind 取不到手册（不回落、不伪造）", () => {
    expect(getHelpDoc("nope-not-a-kind")).toBeNull();
    expect(getHelpDoc(null)).toBeNull();
    expect(getHelpDoc(undefined)).toBeNull();
    expect(getHelpDoc("")).toBeNull();
  });

  it("标题取自本仓技法名（TECHNIQUE_METADATA 单一真值源），未知 key 回落 key 本身", () => {
    expect(getHelpTitle("astrology")).toBe("占星星盘");
    expect(getHelpTitle("qimen")).toBe("奇门遁甲");
    expect(getHelpTitle("nope-not-a-kind")).toBe("nope-not-a-kind");
  });
});

describe("技法操作手册 · HelpSheet（移动端底部抽屉）", () => {
  it("② 打开：渲染标题 + 正文；关闭：点关闭钮回调 onClose", () => {
    let closed = 0;
    const view = render(
      <HelpSheet open kind="bazi" onClose={() => { closed += 1; }} />,
    );
    const sheet = view.getByRole("dialog");
    expect(sheet.textContent).toContain("四柱八字 · 操作手册");
    expect(sheet.textContent).toContain("八字以出生的");
    fireEvent.click(view.getByRole("button", { name: "关闭" }));
    expect(closed).toBe(1);
  });

  it("② 关闭态（open=false）不渲染任何内容", () => {
    const view = render(<HelpSheet open={false} kind="bazi" onClose={() => {}} />);
    expect(view.container.textContent).toBe("");
    expect(view.queryByRole("dialog")).toBeNull();
  });

  it("② 点遮罩关闭（抽屉本体上的点击不穿透）", () => {
    let closed = 0;
    const view = render(
      <HelpSheet open kind="tarot" onClose={() => { closed += 1; }} />,
    );
    fireEvent.click(view.getByRole("dialog"));
    expect(closed).toBe(0);
    fireEvent.click(view.getByTestId("help-sheet-backdrop"));
    expect(closed).toBe(1);
  });

  it("④ 未注册 kind：显示「该技法暂无操作手册」，不冒充别的技法手册", () => {
    const view = render(<HelpSheet open kind="nope-not-a-kind" onClose={() => {}} />);
    const sheet = view.getByRole("dialog");
    expect(sheet.textContent).toContain(HELP_SHEET_EMPTY_TEXT);
    expect(HELP_SHEET_EMPTY_TEXT).toBe("该技法暂无操作手册");
    expect(sheet.textContent).not.toContain("· 操作手册");
  });
});

describe("技法操作手册 · 抽查关键判据逐字存在（断言串照抄原版文件）", () => {
  it("八字：四柱口径与「会触发重新排盘只有五项」", () => {
    const text = flatDocText(HELP_DOC_BY_KEY.bazi);
    // 原版 BaziHelpDoc.js 总览段原文
    expect(text).toContain("八字以出生的年、月、日、时四组天干地支（四柱八字）为本，配上胎元、命宫、身宫等三元，再排五行力量、格局用神、神煞与大运流年，综合断命。");
    expect(text).toContain("「口径」里的起盘口径、长生、神煞查法和天医口径也会重新取数。主用流派切换主标注与专属判读。");
  });

  it("奇门遁甲：定局与「值符随时干、值使随时辰」", () => {
    const text = flatDocText(HELP_DOC_BY_KEY.qimen);
    // 原版 DunjiaHelpDoc.js 总览段原文
    expect(text).toContain("奇门遁甲以求测的时间 + 地点定出干支与节气，先定局（阴阳遁、几局），再把三奇六仪布入九宫地盘，依值符随时干、值使随时辰转出天盘，并叠加九星、八门、八神，最后据用神落宫的旺衰、格局、生克来断事。");
    expect(text).toContain("同一时刻因传承不同，定局与排法存在分歧（如节气定局四法、转盘/飞盘、置闰天数、晚子换日等）。本页把这些差异做成可选项：默认取通行口径，需要时逐项切换。");
  });

  it("紫微斗数：四化流派改的是四颗化星取谁", () => {
    const text = flatDocText(HELP_DOC_BY_KEY.ziwei);
    // 原版 ZiweiHelpDoc.js 总览段原文
    expect(text).toContain("四化流派(用表)改的是四颗化星取谁:本命与各级运限的四化标注、格局判定、以及叠层里用到四化的部分(气数位回照等)都随之变化。");
    expect(text).toContain("同一生辰因传承不同,排法存在多处分歧(如火铃起宫、闰月归月、晚子时换日、定年界线、空劫命名、天伤天使、四化用表等)。本页把这些差异做成可选项:默认取通行排法,需要时逐项切换或用「流派预设」一键套用。");
  });

  it("🔴 保密：渲染文案零章节号、零外部软件名、零内部文件标识（原版手册同款判据）", () => {
    const SECTION = /§\s*\d/;
    const INTERNAL = /\b[A-Za-z][A-Za-z0-9_]*\.(js|jsx|py|java)\b|\bperpredict\b|\bperchart\b|astrostudy(boot|cn|srv)?\b/;
    const bad: string[] = [];
    Object.keys(HELP_DOC_BY_KEY).forEach((key) => {
      const text = flatDocText(HELP_DOC_BY_KEY[key]);
      const section = SECTION.exec(text);
      const internal = INTERNAL.exec(text);
      if (section) {
        bad.push(`${key}:章节号 ${section[0]}`);
      }
      if (internal) {
        bad.push(`${key}:内部标识 ${internal[0]}`);
      }
    });
    expect(bad).toEqual([]);
  });

  it("🔴 阅读帮助不写浏览器存储", () => {
    const writes=[vi.spyOn(Storage.prototype,'setItem'),vi.spyOn(Storage.prototype,'removeItem'),vi.spyOn(Storage.prototype,'clear')];
    try {
      for(const key of Object.keys(HELP_DOC_BY_KEY)) {
        expect(helpTextOf(key).length,key).toBeGreaterThan(400);
        const view=render(React.createElement(HELP_DOC_BY_KEY[key]));
        view.unmount();
      }
      for(const write of writes)expect(write).not.toHaveBeenCalled();
    } finally {for(const write of writes)write.mockRestore();}
  });

  it("文案零 HTML 标签字面量（kv 值写成字符串里的 <b> 会原样显示给用户）", () => {
    const TAGS = /<\/?(?:b|strong|i|em|code|br|span|div|u|small)\b[^>]*>/i;
    const bad: string[] = [];
    Object.keys(HELP_DOC_BY_KEY).forEach((key) => {
      fullDocText(HELP_DOC_BY_KEY[key])
        .split("\n")
        .forEach((line) => {
          const m = TAGS.exec(line);
          if (m) {
            bad.push(`${key}: ${m[0]} … ${line.trim().slice(0, 48)}`);
          }
        });
    });
    expect(bad).toEqual([]);
  });
});
