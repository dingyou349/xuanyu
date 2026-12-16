import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { BaziZeriPanel } from "../src/renderers/zeri/BaziZeriPanel";

vi.mock("../src/renderers/zeri/ZeriScanWorkbench", async (importOriginal) => ({
  ...(await importOriginal()),
  ZeriScanWorkbench: ({ onPreviewMoment }: any) => <button onClick={() => onPreviewMoment("2026-02-08 10:00:00", {
    options: { timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, godKeyPos: "年", tianyiSchool: "xieji" },
    geo: { zone: "-04:00" },
  })}>模拟已冻结结果</button>,
}));

describe("八字择日冻结口径", () => {
  it("更改天医后打开旧结果，预览仍使用该次扫描的口径", () => {
    render(<BaziZeriPanel dateStr="2026-02-08" timeStr="10:00:00" zone="+08:00" />);
    chooseSelectValue("天医口径", "ziping");
    const dayRow = () => screen.getByText("日柱").parentElement!;
    expect(within(dayRow()).getByText(/天医/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "模拟已冻结结果" }));
    expect(dayRow().textContent).not.toContain("天医");
    expect(screen.getByText("时间").parentElement!.textContent).toContain("-04:00");
    fireEvent.click(screen.getByRole("button", { name: "返回当前时刻" }));
    expect(dayRow().textContent).toContain("天医");
    expect(screen.getByText("时间").parentElement!.textContent).toContain("+08:00");
  });
});
