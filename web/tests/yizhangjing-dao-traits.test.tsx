import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import { computeBazi } from "../src/platform/offline/offlineBazi";
import { YIZHANGJING_DATA, buildYizhangjingModel, buildYizhangjingSnapshotText } from "../src/platform/yizhangjing";
import { YiZhangJingPanel } from "../src/renderers/yizhangjing/YiZhangJingPanel";

const birth = {
  date: "1990-05-18", time: "16:30:00", zone: "+08:00", latitude: 39.9,
  longitude: 116.4, lon: 116.4, gender: 1, timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1,
};
const livestock = "有成有败、多起伏、喜怒无常、独断独行、自我意识强，易招挫败。";
const asura = "性刚好斗好胜、难纳建言、智慧能力出众但我执太重、自私。";
const livestockPrevious = "天破＝草食温驯动物；天刃＝肉食动物";
const asuraPrevious = "天奸＝奸诈好斗之修罗；天艺＝技艺出众之修罗";

afterEach(cleanup);

describe("一掌经六道数据键兼容", () => {
  it.each([
    ["gui", "修羅道"],
    ["edao", "阿修羅道"],
  ] as const)("%s 术语下为本盘六道补全原始数据表中的特质和前世", async (daoTerm, asuraLabel) => {
    const bazi = computeBazi(birth).bazi;
    const model = buildYizhangjingModel(bazi, { daoTerm });
    expect(model).toBeTruthy();
    const text = buildYizhangjingSnapshotText(model);
    expect(text).toContain(`畜生道×1：${livestock}　前世：${livestockPrevious}`);
    expect(text).toContain(`${asuraLabel}×1：${asura}　前世：${asuraPrevious}`);

    const mounted = await prepareSingleTechniqueResults({ id: "beijing-dao", params: birth,
      settings: { yizhangjing: { daoTerm } }, result: {} }, ["yizhangjing"]);
    expect(mounted.self.yizhangjing?.status).toBe("ready");
    expect(mounted.self.yizhangjing?.content).toContain(`畜生道×1：${livestock}　前世：${livestockPrevious}`);
    expect(mounted.self.yizhangjing?.content).toContain(`${asuraLabel}×1：${asura}　前世：${asuraPrevious}`);
    expect(YIZHANGJING_DATA.daoTraits["畜生道"]).toBeUndefined();
    expect(YIZHANGJING_DATA.daoTraits["修羅道"]).toBeUndefined();
  });

  it("概览和六道徽章显示同一份已匹配特质", () => {
    const bazi = computeBazi(birth).bazi;
    render(<YiZhangJingPanel chart={{ bazi }} />);
    expect(screen.getByTestId("yizhangjing-pane-overview")).toHaveTextContent(livestock);
    expect(screen.getByTestId("yizhangjing-pane-overview")).toHaveTextContent(asura);
    expect(document.querySelector('[data-dao-badge="畜生道"]')).toHaveAttribute("title", livestock);
    expect(document.querySelector('[data-dao-badge="修羅道"]')).toHaveAttribute("title", asura);
  });
});
