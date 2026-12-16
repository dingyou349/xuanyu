import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { TiebanFrameworkPanel } from "../src/renderers/shusuan/TiebanFrameworkPanel";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import GOLDEN from "../src/data/zhengchuanTiebanGolden.json";

/**
 * 铁板正传面板：完整起数 + 条文（条文号/条文/号段/流年），并保留框架层独立视图。
 * 古籍算例一：本命条文 8319/1796/4699/6017/7314；流年 3 岁 3188「童年三四歲…」。
 */
const c: any = (GOLDEN as any).cases[0];
const pillars = { year: c.input.yearGz, month: c.input.monthGz, day: c.input.dayGz, hour: c.input.hourGz };
const opts = {
  gender: c.input.gender,
  lunar: { month: c.input.lunarMonth, day: c.input.lunarDay, leap: c.input.isLeapMonth },
  askGz: c.input.askGz,
  birthYear: 2011,
  school: "south" as const,
  keSystem: "qing8",
  ke: 1,
};

beforeEach(() => __resetAiSnapshots());

describe("数算 · 铁板正传面板（完整条文）", () => {
  it("展示本命推算链、本命条文与条文正文（来自随包条文库）", async () => {
    render(<TiebanFrameworkPanel pillars={pillars} opts={opts} pillarSourceLabel="测试四柱" />);
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel).toHaveTextContent("正传起数 · 本命推算");
    expect(panel).toHaveTextContent("月命数");
    expect(panel).toHaveTextContent("十二辟卦");
    expect(panel).toHaveTextContent("大壯");
    expect(panel).toHaveTextContent("794");
    expect(panel).toHaveTextContent("8319");
    expect(panel).toHaveTextContent("8001–8999 号段");
    // 条文正文异步载入后填入（非示例文案，取自 12000 条条文库）
    expect(await screen.findByText("性秉仁慈無吝嗇,氣存和厚少驕矜")).toBeTruthy();
    expect(screen.getByText("事業不專,進三退四")).toBeTruthy();
  });

  it("流年 1~108 岁全列，古籍未印格显式标原缺", async () => {
    render(<TiebanFrameworkPanel pillars={pillars} opts={opts} />);
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel).toHaveTextContent("流年条文（108 年全）");
    expect(await screen.findByText("童年三四歲,皎皎碧玉枝")).toBeTruthy();
    expect(panel).toHaveTextContent("古籍原缺此格，不外推");
  });

  it("缺农历且无出生年时正传显式未取数，框架层仍独立可看", () => {
    render(<TiebanFrameworkPanel pillars={pillars} opts={{ gender: c.input.gender, school: "south", keSystem: "qing8", ke: 1 }} />);
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel).toHaveTextContent("正传完整起数暂无数据");
    expect(panel).toHaveTextContent("框架层（独立视图）");
    expect(panel).toHaveTextContent("考刻六亲");
  });

  it("缺四柱：整体显式未取数，不补造", () => {
    render(<TiebanFrameworkPanel pillars={null} opts={opts} />);
    expect(screen.getByText(/暂无数据/)).toBeTruthy();
  });

  it("注册 tieban.zhengchuan AI 快照：含完整条文正文；tieban.framework 保留", async () => {
    render(<TiebanFrameworkPanel pillars={pillars} opts={opts} />);
    await waitFor(() => {
      const snap = collectAiSnapshots().find((s) => s.id === "tieban.zhengchuan");
      expect(snap).toBeTruthy();
      expect(snap!.text).toContain("[正传·本命条文]");
      expect(snap!.text).toContain("性秉仁慈無吝嗇,氣存和厚少驕矜");
      expect(snap!.text).toContain("[正传·流年]");
    });
    const fwSnap = collectAiSnapshots().find((s) => s.id === "tieban.framework");
    expect(fwSnap).toBeTruthy();
    expect(fwSnap!.text).toContain("[框架·八卦滚]");
  });
});
