import React from "react";
import { beforeEach, expect, it, vi, afterEach } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readLiuyaoCaseSettings } from "../src/platform/liuyao/caseSettings";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });

it("已支持的规则口径可回放，未知口径保留为无效事盘", () => {
  const valid = { yongOverride: "世", fushen: "all", bianyaoScope: "blind", yuepoMode: "always", shishen: "lichunfeng" };
  expect(readLiuyaoCaseSettings(valid)).toMatchObject({status:"valid", settings:valid});
  expect(readLiuyaoCaseSettings({yongOverride:""})).toMatchObject({status:"valid", settings:{yongOverride:""}});
  for (const [key, value] of Object.entries(valid)) {
    const raw = JSON.stringify({version:1, settings:{[key]:`${value}-future`}});
    expect(readLiuyaoCaseSettings(raw)).toEqual({status:"invalid", raw});
  }
});

it("未知规则不生成快照或可保存事盘，确认恢复默认后才重新计算", async () => {
  const raw = JSON.stringify({version:1, settings:{yuepoMode:"future"}});
  const onSaveParams = vi.fn();
  const chart = {kind:"guazhan", params:{date:"2026-10-17", time:"12:00:00", zone:"+08:00", options:{
    castMode:"manual", lines:"1,1,1,0,0,0", moving:"2", liuyaoSettings:raw,
  }}};
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams}/>);
  expect(screen.getAllByText(/事盘设置无效/).length).toBeGreaterThan(0);
  await waitFor(() => {
    expect(onSaveParams.mock.lastCall?.[0]).toBeNull();
    expect(resolveTechniqueSnapshot("sixyao")).toBeNull();
  });
  fireEvent.click(screen.getByRole("button", {name:"恢复默认设置"}));
  fireEvent.click(within(screen.getByRole("dialog", {name:"恢复默认断卦设置？"})).getByRole("button", {name:"恢复默认"}));
  await waitFor(() => {
    expect(JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoSettings).settings.yuepoMode).toBe("inMonth");
    expect(resolveTechniqueSnapshot("sixyao")).not.toBeNull();
  });
});
