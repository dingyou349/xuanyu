import React from "react";
import { expect, it, vi } from "vitest";
import { fireEvent, render, within } from "@testing-library/react";
import { AstroResultStudio } from "../src/components/result/AstroResultStudio";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/AstroSettingsSidebar";

it("单盘工作台的多盘控制触发跨工作台导航", () => {
  const openMulti = vi.fn(), update = vi.fn();
  const chart = {kind:"astrology", name:"测试", params:{date:"1990-01-01", time:"12:00:00", zone:"+08:00",latitude:30,longitude:120},
    result:{chart:{objects:[{id:"Sun",lon:10}],houses:[]}}} as any;
  const settings = { ...DEFAULT_ASTRO_SETTINGS, orbs: { Venus: 7 }, orbScale: 2 };
  const {container} = render(<AstroResultStudio chart={chart} astroSettings={settings} setAstroSettings={update}
    onOpenMulti={openMulti} showMobileSettingsDrawer={false} setShowMobileSettingsDrawer={vi.fn()}
    astroWorkspaceDims={{panelHeight:600,wheelSize:500,wheelWidth:516}} shown={[{name:"Sun",longitude:10}]}
    planetSymbols={{Sun:"☉"}} names={{Sun:"太阳"}} />);
  const sidebar = container.querySelector(".pc-astro-settings-stage") as HTMLElement;
  fireEvent.click(within(sidebar).getByRole("radio", {name:"多盘"}));
  expect(openMulti).toHaveBeenCalledTimes(1);
  expect(openMulti).toHaveBeenCalledWith(expect.objectContaining({ orbs: { Venus: 7 }, orbScale: 2 }));
  expect(update).not.toHaveBeenCalled();
});
