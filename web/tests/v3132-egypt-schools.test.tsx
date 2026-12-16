import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { isopsephy } from "../src/renderers/astroEgypt/egyptianData.js";
import * as Yanqin from "../src/platform/yanqin/yanqinSchools.js";
import * as Liuyao from "../src/platform/liuyao/liuyaoSchools.js";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { XianQinPanel } from "../src/renderers/xianqin/XianQinPanel";
import { chooseSelectValue } from "./helpers/select";
import { setYanqinSchool } from "../src/platform/yanqin/yanqinStore.js";

beforeEach(() => localStorage.clear());

describe("3.13.2 数字占和流派恢复", () => {
  it("希腊名字的重音、气息符及古字母在核心算法下一致", () => {
    for (const calculate of [isopsephy]) {
      expect(calculate("αλεξανδρος")).toBe(521);
      expect(calculate("Αλέξανδρος")).toBe(521);
      expect(calculate("ἈΛΈΞΑΝΔΡΟΣ")).toBe(521);
      expect(calculate("ϝϙ")).toBe(96);
      expect(calculate("abc 123")).toBe(0);
    }
  });

  it("演禽保留旧参筹档案，但选择器合并到江西派", () => {
    expect(Yanqin.YANQIN_SCHOOL_OPTIONS.map((x: any) => x.value)).not.toContain("canchou");
    const legacy = Yanqin.applyPreset("canchou");
    const jiangxi = Yanqin.applyPreset("jiangxi");
    expect({ ...legacy, school: "jiangxi" }).toEqual(jiangxi);
    const changed = Yanqin.setOption(legacy, "xunOffset", false);
    expect(changed).toMatchObject({ school: "custom", schoolBase: "canchou" });
    expect(Yanqin.setOption(changed, "xunOffset", true)).toEqual(legacy);
    const differentPreset = Yanqin.setOption(Yanqin.setOption(jiangxi, "woBi", "shi"), "sansuo", "both");
    expect(differentPreset.school).toBe("custom");
  });

  it("六爻设置改回时恢复原流派，非流派设置不影响匹配", () => {
    const initial = Liuyao.applyPreset("default", null);
    const changed = Liuyao.setOption(initial, "tuChangsheng", "fire");
    expect(changed).toMatchObject({ school: "custom", schoolBase: "default" });
    const restored = Liuyao.setOption(changed, "tuChangsheng", initial.tuChangsheng);
    expect(restored.school).toBe("default");
    expect(restored.schoolBase).toBeUndefined();
  });

  it("六爻嵌套神煞设置可跨保存恢复基准流派", () => {
    const initial = Liuyao.applyPreset("yiyin", null);
    const changed = Liuyao.setOption(initial, "shensha", { on: false });
    expect(changed).toMatchObject({ school: "custom", schoolBase: "yiyin" });
    Liuyao.persistLiuyaoSettings(Liuyao.setOption(changed, "askType", "wealth"));
    const restored = Liuyao.setOption(Liuyao.loadPersistedLiuyaoSettings(), "shensha", { on: true });
    expect(restored.school).toBe("yiyin");
    expect(restored.schoolBase).toBeUndefined();
    expect(restored.askType).toBe("wealth");
    expect(restored.shensha.set).toEqual(initial.shensha.set);
  });

  it("演禽页面兼容旧参筹流派并能在改回后恢复", () => {
    setYanqinSchool("canchou");
    render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" />);
    const school = screen.getByRole("combobox", { name: "流派" });
    expect(school).toHaveAttribute("data-value", "canchou");
    fireEvent.click(screen.getByRole("button", { name: /高级/ }));
    chooseSelectValue("时禽旬头位移", "false");
    expect(school).toHaveAttribute("data-value", "custom");
    chooseSelectValue("时禽旬头位移", "true");
    expect(school).toHaveAttribute("data-value", "canchou");
  });

  it("六爻页面的下拉选项实际使用流派匹配并可恢复", async () => {
    render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: {} }} />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研卦" }));
    const openSettings = screen.queryByRole("button", { name: "打开六爻起卦与流派设置" });
    if (openSettings) fireEvent.click(openSettings);
    const school = await screen.findByRole("combobox", { name: "六爻流派预设" });
    const option = screen.getByRole("combobox", { name: "六爻土长生口径" });
    const initial = option.getAttribute("data-value")!;
    expect(initial).toBe("water");
    chooseSelectValue("六爻土长生口径", "fire");
    expect(school).toHaveAttribute("data-value", "custom");
    chooseSelectValue("六爻土长生口径", initial);
    expect(school).toHaveAttribute("data-value", "default");
  });
});
