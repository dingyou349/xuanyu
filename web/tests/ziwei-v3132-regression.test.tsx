import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { detectPatterns, opToText } from "../src/renderers/ziwei/ziweiPatterns";
import { detectPatterns as detectZeriPatterns } from "../src/platform/zeri/ziweiPatterns.js";
import { getFlowStars } from "../src/renderers/ziwei/ziweiLuck";
import { getFlowStars as getSnapshotFlowStars } from "../src/ai/original/eastern/ziweiVerbatim/ZiWeiHelper";
import { ZiWeiGridMatrix } from "../src/renderers/ziwei/ZiWeiGridMatrix";
import { ZiWeiSettingsSidebar } from "../src/renderers/ziwei/ZiWeiSettingsSidebar";
import { ZIWEI_CONDITION_TYPES, makeZiweiZeriEvalCtx } from "../src/platform/zeri/ziweiZeriConditionTypes.js";

const branches = [..."子丑寅卯辰巳午未申酉戌亥"];
function chart(ming: string, yearGan: string, gender?: string, male?: boolean) {
  const lifeHouseIndex = branches.indexOf(ming);
  const houses = branches.map((zhi) => ({
    ganzi: `甲${zhi}`, starsMain: [] as {name: string}[], starsAssist: [], starsEvil: [],
    starsOthersGood: [], starsOthersBad: [], starsSmall: [],
  }));
  houses[lifeHouseIndex].starsMain = [{name:"天机"},{name:"巨门"}];
  return { lifeHouseIndex, yearGan, gender, male, houses };
}

describe("星阙 3.13.1 紫微修正", () => {
  it.each([["庚", "卯"], ["辛", "寅"], ["壬", "子"]])("%s 干的流曲在 %s，页面与快照一致", (gan, zhi) => {
    expect(getFlowStars(gan).find((star) => star.name === "流曲")?.zhi).toBe(zhi);
    expect(getSnapshotFlowStars(gan, "子", undefined).find((star: any) => star.name === "流曲")?.zhi).toBe(zhi);
  });
  it.each([detectPatterns, detectZeriPatterns])("巨机按命宫、年干和性别分别判格", (detect) => {
    const names = (c: any) => detect(c).map((p: any) => p.name);
    for (const gan of ["乙", "辛", "己", "丙"]) {
      expect(names(chart("卯", gan, "Male"))).toContain("巨机同临");
      expect(names(chart("卯", gan, "Male"))).not.toContain("巨机破荡(女命)");
    }
    expect(names(chart("卯", "甲", "Male"))).not.toContain("巨机同临");
    expect(names(chart("卯", "乙", "Male"))).not.toContain("巨机居酉");
    expect(names(chart("酉", "乙", "Male"))).toContain("巨机居酉");
    for (const zhi of ["卯", "酉"]) {
      expect(names(chart(zhi, "乙", "Female"))).toContain("巨机破荡(女命)");
      expect(names(chart(zhi, "乙", undefined, false))).toContain("巨机破荡(女命)");
    }
    expect(opToText({op:"yearGan", gans:["乙", "辛"]} as any)).toContain("乙");
    expect(opToText({op:"female"})).toBe("女命");
  });
  it("四化盘禁用对宫线；三合盘保留开关并按选择画线", () => {
    const c = chart("卯", "乙", "Male");
    const display: any = { showTips:true,showOthers:true,showSmall:true,showStarLight:true,showLaiyin:true,showBodyPalace:true,showSfszLine:true,zihuaAlways:true,sixEvilBlack:false,showMingSihua:true,showDaySihua:false,showYearAges:true,showXiaoxianAges:true,centerContent:"clean" };
    const school: any = {timeAlg:1,chartType:1,sihuaSchool:"common",brightnessSource:"zi_jian",yearBoundary:"lunar_1_1",lateZi:"zi_zheng",leapMonth:"mid_split",tianmaBasis:"month"};
    const props: any = { chartData:c, houseByZi:new Map(c.houses.map((h,i)=>[i,h])), selectedZi:3,onSelectZi:vi.fn(),selectedLimitIdx:null,sangheDuiGong:{dui:9,san1:7,san2:11},centerPos:{x:10,y:10},duiPos:{x:20,y:20},san1Pos:{x:30,y:30},san2Pos:{x:40,y:40},birthYearGan:"乙",getStarHuaBadges:()=>[] };
    const view = (mode: number, enabled: boolean) => <><ZiWeiSettingsSidebar displayOptions={{...display,showSfszLine:enabled}} onUpdateDisplayOptions={vi.fn()} schoolOptions={{...school,chartType:mode}} onUpdateSchoolOptions={vi.fn()} /><ZiWeiGridMatrix {...props} chartType={mode} showSfszLine={enabled} /></>;
    const {container, rerender} = render(view(1, true));
    expect(screen.getByRole("checkbox",{name:/三合盘对宫虚线/})).toHaveAttribute("aria-disabled", "true");
    expect(container.querySelector(".ziwei-aspect-lines-svg")).toBeNull();
    rerender(view(0, true));
    expect(screen.getByRole("checkbox",{name:"三合盘对宫虚线"})).not.toHaveAttribute("aria-disabled", "true");
    expect(container.querySelector(".ziwei-aspect-lines-svg")).not.toBeNull();
    rerender(view(0, false));
    expect(container.querySelector(".ziwei-aspect-lines-svg")).toBeNull();
  });
  it("紫微择日旧方案的巨机卯酉按拆分后的两类破格判定", () => {
    const check = (c: any, mode: string) => ZIWEI_CONDITION_TYPES.geju_hit.evaluate(
      c, { values: ["巨机卯酉"], mode, broken: "any" }, makeZiweiZeriEvalCtx(c, null),
    ).pass;
    expect(check(chart("酉", "乙", "Male"), "with")).toBe(true);
    expect(check(chart("卯", "乙", "Female"), "with")).toBe(true);
    expect(check(chart("卯", "乙", "Male"), "with")).toBe(false);
    expect(check(chart("卯", "乙", "Male"), "without")).toBe(true);
    expect(check(chart("酉", "乙", "Male"), "without")).toBe(false);
    expect(ZIWEI_CONDITION_TYPES.geju_hit.label).toBe("格局命中(53 格)");
  });
});
