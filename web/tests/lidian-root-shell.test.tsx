import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SOLAR_TERMS } from "../src/design/solarTerms";
import { loadDianjiState } from "../src/dianji/dianjiState";
import { currentScriptMode, setScriptMode } from "../src/locale/scriptMode.js";
import { excerptBySentence } from "../src/pages/lidian/lidianData";
import { getPentadGloss } from "../src/pages/lidian/pentadGlosses";
import { LidianRootShell, normalizeLidianTab } from "../src/pages/lidian/LidianRootShell";

beforeEach(async () => {
  localStorage.clear();
  await setScriptMode("hans");
});

describe("历典一级主场", () => {
  it("归一化未知栏目到节气通书", () => {
    expect(normalizeLidianTab("xuanshi")).toBe("xuanshi");
    expect(normalizeLidianTab("dianji")).toBe("dianji");
    expect(normalizeLidianTab("verify")).toBe("verify");
    expect(normalizeLidianTab(undefined)).toBe("tongshu");
    expect(normalizeLidianTab("not-a-tab")).toBe("tongshu");
  });

  it("六栏目都有真实去向，节气通书走黄历技法", () => {
    const onSelectTab = vi.fn();
    const onOpenTongshu = vi.fn();
    const onOpenXuanshi = vi.fn();
    const onOpenAstrodata = vi.fn();
    const onOpenPlanetarium = vi.fn();
    const onOpenDianji = vi.fn();
    const onOpenVerify = vi.fn();
    render(
      <LidianRootShell
        activeTab="tongshu"
        onSelectTab={onSelectTab}
        onOpenTongshu={onOpenTongshu}
        onOpenXuanshi={onOpenXuanshi}
        onOpenAstrodata={onOpenAstrodata}
        onOpenPlanetarium={onOpenPlanetarium}
        onOpenDianji={onOpenDianji}
        onOpenVerify={onOpenVerify}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /节气通书/ }));
    fireEvent.click(screen.getByRole("button", { name: /玄学史略/ }));
    fireEvent.click(screen.getByRole("button", { name: /名人星盘/ }));
    fireEvent.click(screen.getByRole("button", { name: /浑天星象/ }));
    fireEvent.click(screen.getByRole("button", { name: /术数典籍/ }));
    fireEvent.click(screen.getByRole("button", { name: /实证检验/ }));
    expect(onOpenTongshu).toHaveBeenCalledOnce();
    expect(onOpenXuanshi).toHaveBeenCalledOnce();
    expect(onOpenAstrodata).toHaveBeenCalledOnce();
    expect(onOpenPlanetarium).toHaveBeenCalledOnce();
    expect(onOpenDianji).toHaveBeenCalledOnce();
    expect(onOpenVerify).toHaveBeenCalledOnce();
    // 六个去向都由调用方接管，不应再回落到只改 subtab 的弱路径。
    expect(onSelectTab).not.toHaveBeenCalled();
  });

  it("缺省去向时回落到栏目切换，栏目仍可用", () => {
    const onSelectTab = vi.fn();
    render(<LidianRootShell activeTab="tongshu" onSelectTab={onSelectTab} />);
    fireEvent.click(screen.getByRole("button", { name: /玄学史略/ }));
    expect(onSelectTab).toHaveBeenCalledWith("xuanshi");
  });

  it("时令卷首显示当前日期，栏目入口只出现一次", () => {
    render(<LidianRootShell onSelectTab={vi.fn()} />);
    const today = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric" }).format(new Date());
    expect(screen.getByText(today)).toBeVisible();
    expect(screen.getAllByRole("button", { name: /节气通书/ })).toHaveLength(1);
    expect(screen.queryByRole("tablist", { name: "历典栏目" })).not.toBeInTheDocument();
  });

  it("当日日课支持切日、点选十二时辰并触发跨页联动回调", () => {
    const onOpenAlmanacDate = vi.fn();
    const onCastDate = vi.fn();
    const onAskDay = vi.fn();
    render(
      <LidianRootShell
        onSelectTab={vi.fn()}
        onOpenAlmanacDate={onOpenAlmanacDate}
        onCastDate={onCastDate}
        onAskDay={onAskDay}
      />,
    );
    const almanac = screen.getByRole("region", { name: "当日实时日课通书台" });
    fireEvent.click(within(almanac).getByRole("button", { name: "次日" }));
    expect(within(almanac).getByRole("button", { name: /回今日/ })).toBeVisible();
    fireEvent.click(within(almanac).getByRole("button", { name: /回今日/ }));
    expect(within(almanac).queryByRole("button", { name: /回今日/ })).not.toBeInTheDocument();

    const hoursGroup = within(almanac).getByRole("group", { name: "选择时辰查看宜忌" });
    const hourButtons = within(hoursGroup).getAllByRole("button");
    expect(hourButtons).toHaveLength(12);
    fireEvent.click(hourButtons[5]);
    expect(hourButtons[5]).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(within(almanac).getByRole("button", { name: /查看该日老黄历/ }));
    expect(onOpenAlmanacDate).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), expect.any(Number), "huangli");
    fireEvent.click(within(almanac).getByRole("button", { name: /以此日时起奇门局/ }));
    expect(onCastDate).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), expect.any(Number));
    fireEvent.click(within(almanac).getByRole("button", { name: /问策该日/ }));
    expect(onAskDay).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), expect.any(String));
  });

  it("二十四节气典录支持四季切换、三候白话释义、驻留品鉴与交节日跳转", () => {
    const onOpenAlmanacDate = vi.fn();
    render(<LidianRootShell onSelectTab={vi.fn()} onOpenAlmanacDate={onOpenAlmanacDate} />);
    fireEvent.click(screen.getByRole("button", { name: /春 · 木/ }));
    fireEvent.click(screen.getByRole("button", { name: /立春/ }));
    const folio = screen.getByRole("article", { name: "立春节气详签" });
    expect(folio).toHaveTextContent("东风解冻");
    expect(folio).toHaveTextContent("春风送暖，河面冻冰初融");
    expect(folio).toHaveTextContent("交节时刻：");

    fireEvent.click(within(folio).getByRole("button", { name: /查看交节日通书/ }));
    expect(onOpenAlmanacDate).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-02-0[345]$/), expect.any(Number), "huangli");

    fireEvent.click(within(folio).getByRole("button", { name: /驻留品鉴此节气/ }));
    expect(within(folio).getByRole("button", { name: /恢复随节气流转/ })).toBeVisible();
    fireEvent.click(within(folio).getByRole("button", { name: /恢复随节气流转/ }));
    expect(within(folio).getByRole("button", { name: /驻留品鉴此节气/ })).toBeVisible();
  });

  it("七十二候白话释义全覆盖且自然句截断不拦腰斩断引号", () => {
    for (const term of SOLAR_TERMS) {
      for (const pentad of term.pentads) {
        expect(getPentadGloss(pentad).length).toBeGreaterThanOrEqual(6);
      }
    }
    const sample = "这是第一句完整的历史解读。这是第二句补充说明。第三句引入「跨代传承的典籍脉络」继续展开分析。";
    const result = excerptBySentence(sample, 30);
    expect(result.truncated).toBe(true);
    expect(result.preview.endsWith("。")).toBe(true);
    expect(result.preview).not.toContain("「跨");
  });

  it("典籍今日一读支持切换栏目、换一篇、展开全文与双入口，近期吉日支持事项筛选并跳转老黄历", async () => {
    const onOpenAlmanacDate = vi.fn();
    const onOpenDianji = vi.fn();
    render(
      <LidianRootShell
        onSelectTab={vi.fn()}
        onOpenDianji={onOpenDianji}
        onOpenAlmanacDate={onOpenAlmanacDate}
      />,
    );
    const reading = await screen.findByRole("article", { name: "典籍今日一读" });
    const firstTitle = reading.querySelector("h3")?.textContent;
    fireEvent.click(within(reading).getByRole("button", { name: /换一篇/ }));
    expect(reading.querySelector("h3")?.textContent).not.toBe(firstTitle);

    const expandBtn = within(reading).queryByRole("button", { name: /展开全文/ });
    if (expandBtn) {
      fireEvent.click(expandBtn);
      expect(within(reading).getByRole("button", { name: /收起正文/ })).toBeVisible();
      fireEvent.click(within(reading).getByRole("button", { name: /收起正文/ }));
    }

    fireEvent.click(within(reading).getByRole("button", { name: /翻阅古籍书库/ }));
    expect(onOpenDianji).toHaveBeenCalledOnce();

    fireEvent.click(within(reading).getByRole("button", { name: "术数谱系" }));
    expect(reading).toHaveTextContent("传统术数谱系");
    fireEvent.click(within(reading).getByRole("button", { name: "天象占辞" }));
    expect(reading).toHaveTextContent("天文志占辞");

    const auspicious = screen.getByRole("complementary", { name: "近十四日通书吉日速递" });
    const moveFilter = within(auspicious).getByRole("button", { name: "搬家入宅" });
    fireEvent.click(moveFilter);
    expect(moveFilter).toHaveAttribute("aria-pressed", "true");
    expect(auspicious).toHaveTextContent("近三十日「搬家入宅」吉日");

    fireEvent.click(within(auspicious).getByRole("button", { name: "全部" }));
    const dayRow = within(auspicious).getAllByRole("button").find((btn) => /日/.test(btn.textContent || "") && !/更多吉日/.test(btn.textContent || ""));
    if (dayRow) {
      fireEvent.click(dayRow);
      expect(onOpenAlmanacDate).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 12, "huangli");
    }
  });

  it("卷首默认简体字形，切换简繁同步全局模式与典籍书房", async () => {
    render(<LidianRootShell onSelectTab={vi.fn()} />);
    const toggle = screen.getByRole("group", { name: "历典简繁字形切换" });
    const hansBtn = within(toggle).getByRole("button", { name: "简体" });
    const hantBtn = within(toggle).getByRole("button", { name: "繁體" });

    expect(currentScriptMode()).toBe("hans");
    expect(hansBtn).toHaveAttribute("aria-pressed", "true");
    expect(hantBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(hantBtn);
    await waitFor(() => expect(currentScriptMode()).toBe("hant"));
    expect(loadDianjiState().scriptDisplay).toBe("hant");
    expect(hantBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(hansBtn);
    await waitFor(() => expect(currentScriptMode()).toBe("hans"));
    expect(loadDianjiState().scriptDisplay).toBe("hans");
    expect(hansBtn).toHaveAttribute("aria-pressed", "true");
  });
});
