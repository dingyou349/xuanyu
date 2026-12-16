import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QiMenSettingsSidebar } from "../src/renderers/qimen/QiMenSettingsSidebar";
import { chooseSelectValue } from "./helpers/select";

describe("奇门传本 6 项内联设置（合并至流派与叠层分区）", () => {
  it("置闰天数、八神取神、中宫寄宫、暗干五法、暗支、词条全名全部可即时配置并透传重算", () => {
    const onRecalculate = vi.fn();
    render(
      <QiMenSettingsSidebar
        chartParams={{ date: "2026-10-04", time: "18:36:00", zone: "+08:00", options: { paiPanType: 3 } }}
        onRecalculate={onRecalculate}
        viewMode="pro"
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "流派" }));
    chooseSelectValue("置闰天数", "10");
    chooseSelectValue("八神取神", "gouchen_zhuque");
    chooseSelectValue("中宫寄宫", "siwei");
    expect(onRecalculate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          zhirunLeapDays: 10,
          godsPreset: "gouchen_zhuque",
          jiGongMode: "siwei",
        }),
      }),
    );

    fireEvent.click(screen.getByRole("tab", { name: "叠层" }));
    chooseSelectValue("暗干", "manpan_fei");
    chooseSelectValue("暗支（随暗干）", "1");
    chooseSelectValue("词条标题全名", "1");
    expect(onRecalculate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          anGanMode: "manpan_fei",
          showAnZhi: true,
          fullNameTips: true,
        }),
      }),
    );
  });
});
