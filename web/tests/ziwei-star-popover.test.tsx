import { describe, test, expect } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { getZiWeiStarInfo } from "../src/renderers/ziwei/ziweiStarInfo";
import { ZiWeiStarPopover } from "../src/renderers/ziwei/ZiWeiStarPopover";
import { ZiWeiGridMatrix } from "../src/renderers/ziwei/ZiWeiGridMatrix";
import type { ZiWeiChartData, ZiWeiHouseData } from "../src/renderers/ziwei/ziweiConstants";

describe("ZiWei Star Information & Hover Popover Tests", () => {
  test("getZiWeiStarInfo 正确提取十四正曜元数据与落宫赋解", () => {
    const info = getZiWeiStarInfo("紫微", "命宫", "庙", [{ type: "权", isSelf: false }]);

    expect(info.name).toBe("紫微");
    expect(info.category).toBe("main");
    expect(info.wuxing).toContain("己土");
    expect(info.huaqi).toContain("尊");
    expect(info.zhu).toContain("官禄主");
    expect(info.currentStarlight).toBe("庙");
    expect(info.brightnessDesc).toContain("帝星当阳");
    expect(info.palaceNote).toContain("领袖气质");
    expect(info.sihuaList).toHaveLength(1);
    expect(info.sihuaList[0].label).toContain("生年化权");
  });

  test("getZiWeiStarInfo 正确识别宫干自化与运限四化联动", () => {
    const info = getZiWeiStarInfo(
      "天机",
      "财帛宫",
      "陷",
      [{ type: "忌", isSelf: true }],
      { hua: "禄" }
    );

    expect(info.name).toBe("天机");
    expect(info.currentStarlight).toBe("陷");
    expect(info.sihuaList).toHaveLength(2);

    // 宫干自化忌
    const selfJi = info.sihuaList.find((s) => s.isSelf);
    expect(selfJi).toBeDefined();
    expect(selfJi?.label).toContain("自化忌 ↷");

    // 运限化禄
    const luckLu = info.sihuaList.find((s) => s.isLuck);
    expect(luckLu).toBeDefined();
    expect(luckLu?.label).toBe("运限化禄");
  });

  test("getZiWeiStarInfo 正确解析辅曜、煞曜及神煞星", () => {
    const wChang = getZiWeiStarInfo("文昌", "官禄宫");
    expect(wChang.category).toBe("assist");
    expect(wChang.wuxing).toContain("辛金");

    const qYang = getZiWeiStarInfo("擎羊", "疾厄宫");
    expect(qYang.category).toBe("evil");
    expect(qYang.huaqi).toContain("刑");

    const cSheng = getZiWeiStarInfo("长生", "命宫");
    expect(cSheng.category).toBe("god");
    expect(cSheng.nature).toContain("生机");
  });

  test("ZiWeiStarPopover 正确渲染星曜悬浮窗 DOM", () => {
    render(
      <ZiWeiStarPopover
        starName="太阳"
        starlight="庙"
        houseName="官禄宫"
        houseGanzi="丙午"
        houseBranch="午"
        sihuaBadges={[{ type: "禄", isSelf: false }]}
        pos={{ x: 300, y: 200 }}
      />
    );

    expect(screen.getByRole("tooltip", { name: "太阳星曜详细信息" })).toBeInTheDocument();
    expect(screen.getByText("太阳")).toBeInTheDocument();
    expect(screen.getByText("落 官禄宫 · 丙午 (午)")).toBeInTheDocument();
    expect(screen.getByText("中天星主 · 光明贵曜")).toBeInTheDocument();
    expect(screen.getByText("丙火 (阳火)")).toBeInTheDocument();
  });

  test("ZiWeiGridMatrix 在鼠标悬浮星曜时弹出视窗，移入释义后可阅读再关闭", async () => {
    const mockHouse: ZiWeiHouseData = {
      name: "命宫",
      ganzi: "甲寅",
      phase: "长生",
      isLife: true,
      isBody: false,
      direction: [2, 11],
      smallDirection: [1],
      starsMain: [{ name: "紫微", starlight: "庙" }],
      starsAssist: [{ name: "左辅" }],
      starsEvil: [],
      starsOthersGood: [],
      starsOthersBad: [],
      starsSmall: [],
    };

    const houseByZi = new Map<number, ZiWeiHouseData>();
    for (let i = 0; i < 12; i++) {
      houseByZi.set(i, { ...mockHouse });
    }

    const mockChart: ZiWeiChartData = {
      birth: "1990-05-15 12:00:00",
      houses: Array.from(houseByZi.values()),
    };

    render(
      <ZiWeiGridMatrix
        chartData={mockChart}
        houseByZi={houseByZi}
        selectedZi={2}
        onSelectZi={() => {}}
        selectedLimitIdx={null}
        sangheDuiGong={{ dui: 8, san1: 6, san2: 10 }}
        centerPos={{ x: 50, y: 50 }}
        duiPos={{ x: 80, y: 80 }}
        san1Pos={{ x: 20, y: 80 }}
        san2Pos={{ x: 80, y: 20 }}
        birthYearGan="甲"
        getStarHuaBadges={() => []}
        showTips={true}
      />
    );

    // 寻找紫微星 DOM 节点
    const ziweiStarNames = screen.getAllByText("紫微");
    expect(ziweiStarNames.length).toBeGreaterThan(0);
    const starElement = ziweiStarNames[0].closest(".star-col");
    expect(starElement).toBeInTheDocument();

    // 鼠标移入：出现悬浮窗
    fireEvent.mouseEnter(starElement!, { clientX: 250, clientY: 180 });
    expect(screen.getByRole("tooltip", { name: "紫微星曜详细信息" })).toBeInTheDocument();

    // 指针经过星曜与释义之间的空隙，进入释义时它应保持打开。
    fireEvent.mouseLeave(starElement!);
    const popup = screen.getByRole("tooltip", { name: "紫微星曜详细信息" });
    fireEvent.mouseEnter(popup);
    await new Promise(resolve => setTimeout(resolve, 180));
    expect(popup).toBeInTheDocument();
    fireEvent.mouseLeave(popup);
    await waitFor(() => expect(screen.queryByRole("tooltip", { name: "紫微星曜详细信息" })).not.toBeInTheDocument());
    fireEvent.mouseEnter(starElement!, { clientX: 250, clientY: 180 });
    expect(screen.getByRole("tooltip", { name: "紫微星曜详细信息" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip", { name: "紫微星曜详细信息" })).not.toBeInTheDocument();
  });
});
