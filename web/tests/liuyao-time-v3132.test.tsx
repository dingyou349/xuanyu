import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { buildLiuyaoNongli } from "../src/platform/liuyao/nongli";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { CLIENT_STANDALONE_MODULES } from "../src/components/moduleForm/moduleConstants";
import { serializeOptions } from "../src/components/moduleForm/ModuleOptions";
import { writeGlobalSettings } from "../src/shell/globalSettings";
import { loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import oracle from "./fixtures/liuyao-time-v3132.json";

describe("六爻农历时间算法与 3.13.2 参考服务", () => {
  afterEach(() => localStorage.removeItem("globalSetup"));
  it("起盘表单提供三个可序列化的独立时间口径", () => {
    const module = CLIENT_STANDALONE_MODULES.find((entry) => entry.kind === "guazhan")!;
    const fields = module.optionFields.filter((field) => ["timeAlg", "after23NewDay", "lateZiHourUseNextDay"].includes(field.key));
    expect(fields.map((field) => field.key)).toEqual(["timeAlg", "after23NewDay", "lateZiHourUseNextDay"]);
    const data = new FormData();
    data.set("option.timeAlg", "3");
    data.set("option.after23NewDay", "0");
    data.set("option.lateZiHourUseNextDay", "1");
    expect(serializeOptions(data, module)).toMatchObject({ timeAlg: 3, after23NewDay: 0, lateZiHourUseNextDay: 1 });
    const inherited = new FormData();
    inherited.set("option.timeAlg", "0");
    expect(serializeOptions(inherited, module)).not.toHaveProperty("after23NewDay");
    expect(serializeOptions(inherited, module)).not.toHaveProperty("lateZiHourUseNextDay");
  });
  it("四档与子时选项按参考样例计算四柱、农历与起课时刻", () => {
    for (const sample of oracle.cases) {
      const actual = buildLiuyaoNongli(sample.input);
      expect(actual, sample.id).not.toBeNull();
      for (const [key, value] of Object.entries(sample.expected)) {
        expect((actual as any)?.[key], `${sample.id}.${key}`).toEqual(value);
      }
    }
  });

  it("表单选项优先并影响时间起卦和分析，不改变手动卦爻", () => {
    const params = { date: "2026-11-06", time: "23:05:00", zone: "+08:00", lon: "116e24", timeAlg: 0 };
    const solar = computeLiuyaoCase(params);
    const mean = computeLiuyaoCase({ ...params, options: { timeAlg: 3 } });
    expect(solar.nongli?.time).toBe("丙子");
    expect(mean.nongli?.time).toBe("乙亥");
    expect(mean.cast).not.toEqual(solar.cast);

    const manual = computeLiuyaoCase({ ...params, options: { timeAlg: 3, castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" } });
    expect(manual.cast?.lines).toEqual([1,1,1,0,0,0]);
    expect(manual.cast?.moving).toEqual([2]);
    expect(manual.context?.dayGan).toBe("甲");
  });

  it("工作台沿用表单内的时间算法和日界选项", async () => {
    const { container } = render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: {
      date: "2026-11-06", time: "23:05:00", zone: "+08:00", lon: "116e24", timeAlg: 0,
      options: { timeAlg: 3, after23NewDay: 1, lateZiHourUseNextDay: 1, castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" },
    } }} />);
    expect(container.querySelector(".xy-ly-timeline")).toHaveTextContent(/四柱：\s*丙午\s*戊戌\s*甲申\s*乙亥/);
    expect(screen.getAllByText(/地天泰/).length).toBeGreaterThan(0);
  });

  it("未单独设置时跟随全局日界，显式选项不被全局修改覆盖", async () => {
    writeGlobalSettings({ dayBoundary: "after24", lateZiHourMode: "today" });
    const params = { date: "2026-11-06", time: "23:05:00", zone: "+08:00", lon: "120e00", timeAlg: 1 };
    expect(computeLiuyaoCase(params).nongli).toMatchObject({ dayGanZi: "甲申", time: "甲子" });
    const { container, rerender } = render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params }} />);
    const timeline = () => container.querySelector(".xy-ly-timeline");
    expect(timeline()).toHaveTextContent(/甲申\s*甲子/);
    act(() => { writeGlobalSettings({ dayBoundary: "after23", lateZiHourMode: "nextDay" }); });
    await waitFor(() => expect(timeline()).toHaveTextContent(/乙酉\s*丙子/));
    await waitFor(() => expect(loadTechniqueSnapshot("sixyao")?.content).toMatch(/四柱：丙午 戊戌 乙酉 丙子/));

    rerender(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: { ...params, options: { after23NewDay: 0, lateZiHourUseNextDay: 0 } } }} />);
    await waitFor(() => expect(timeline()).toHaveTextContent(/甲申\s*甲子/));
    await waitFor(() => expect(loadTechniqueSnapshot("sixyao")?.content).toMatch(/四柱：丙午 戊戌 甲申 甲子/));
    act(() => { writeGlobalSettings({ dayBoundary: "after24", lateZiHourMode: "today" }); });
    act(() => { writeGlobalSettings({ dayBoundary: "after23", lateZiHourMode: "nextDay" }); });
    expect(timeline()).toHaveTextContent(/甲申\s*甲子/);
  });
});
