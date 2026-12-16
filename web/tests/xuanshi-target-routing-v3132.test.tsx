import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import App from "../src/App";

const mocks = vi.hoisted(() => ({ trigger: vi.fn(), epoch: { current: 0 } }));
const profile = { id: "synthetic-history", name: "合成天象", date: "1054-07-04", time: "12:00:00", zone: "+08:00", latitude: 34, longitude: 109, gender: "male", cityName: "测试地点", createdAt: 1, updatedAt: 1 };
vi.mock("../src/xuanshi/XuanShiView", () => ({
  XuanShiView: ({ onProfileImported }: any) => <div>
    <button onClick={() => onProfileImported(profile, "astrochart")}>打开占星</button>
    <button onClick={() => onProfileImported(profile, "guolao")}>打开七政</button>
    <button onClick={() => onProfileImported(profile, "planetarium")}>打开天文馆</button>
  </div>,
}));
vi.mock("../src/pages/planetarium/PlanetariumPage", () => ({
  PlanetariumPage: ({ activeProfile }: any) => <div data-testid="sky-profile">{activeProfile.date} {activeProfile.cityName}</div>,
}));
vi.mock("../src/hooks/useTechniqueCalculation", () => ({
  useTechniqueCalculation: () => ({
    calculating: false, setCalculating: vi.fn(), formError: "", setFormError: vi.fn(),
    calculateEpoch: mocks.epoch, triggerTechnique: mocks.trigger,
  }),
}));

describe("玄学史目标路由", () => {
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear(); mocks.trigger.mockReset(); mocks.epoch.current = 0;
    history.replaceState(null, "", "/#xuanshi");
    vi.stubGlobal("fetch", async () => Response.json([]));
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([["打开占星", "astrology", "astrochart"], ["打开七政", "qizhengkin", "guolao"]])(
    "%s 使用所选技法和历史记录的时地", async (button, expectedKind, expectedMenu) => {
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: button }));
      expect(mocks.trigger).toHaveBeenCalledWith(expectedKind, expect.objectContaining({
        date: profile.date, time: profile.time, zone: profile.zone, latitude: profile.latitude, longitude: profile.longitude,
      }), profile.name, expect.any(Object));
      expect(history.state.xuanyu).toMatchObject({ page: "chart", menu: expectedMenu, mode: "natal" });
    },
  );

  it("天文馆使用同一记录并使先前排盘请求失效", async () => {
    render(<App />);
    const priorEpoch = mocks.epoch.current;
    fireEvent.click(await screen.findByRole("button", { name: "打开天文馆" }));
    expect(await screen.findByTestId("sky-profile")).toHaveTextContent("1054-07-04 测试地点");
    expect(history.state.xuanyu.page).toBe("planetarium");
    expect(mocks.epoch.current).toBeGreaterThan(priorEpoch);
    expect(mocks.trigger).not.toHaveBeenCalled();
  });
});
