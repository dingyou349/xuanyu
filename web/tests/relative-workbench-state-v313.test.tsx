import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { DEFAULT_PROFILES, getActiveProfileId, saveStoredProfiles, setActiveProfileId } from "../src/profile/profileManager";
import { readRoute } from "../src/routes/appRoute";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/ResultPanel", () => ({
  ResultPanel: ({ chart, variant, onEditCoordinates, onRecalculate }: any) => (
    <div>
      <div data-testid="calculated-pair">{chart.params.options?.secondDate} · {variant} · {chart.params.secondName || ""}</div>
      <button onClick={onEditCoordinates}>修改资料</button>
      <button onClick={() => onRecalculate({ date: "1975-01-02", time: "06:30:00", zone: "+05:30", latitude: -33.5, longitude: 151.2,
        gender: "female", secondName: "新乙", options: { secondName: "新乙", secondDate: "1980-04-05", secondTime: "07:00:00", secondZone: "+08:00", secondLatitude: 30, secondLongitude: 120, secondGender: "male" } }, "新甲")}>选择双方并排盘</button>
    </div>
  ),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("合盘工作台子页保留同一对资料", () => {
  it("在同一个窗口选择两份档案并排盘，保留当前档案和所选合盘子页", async () => {
    const [active, example] = DEFAULT_PROFILES;
    const first = { ...example, id: "pair-a", name: "选档甲", date: "1975-01-02", time: "06:30:00", zone: "+05:30", latitude: -33.5, longitude: 151.2, cityName: "悉尼" };
    const second = { ...active, id: "pair-b", name: "选档乙", date: "1980-04-05", time: "07:15:00", zone: "-08:00", latitude: 35.2, longitude: -118.5, cityName: "洛杉矶" };
    saveStoredProfiles([active, first, second]);
    setActiveProfileId(active.id);
    const requests: any[] = [];
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
      if (url.endsWith("/calculate")) {
        const request = JSON.parse(String(init?.body));
        requests.push(request);
        return Response.json({ ...request, result: {}, coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z" });
      }
      return Response.json([]);
    });
    window.location.hash = "#chart/input/relativechart/TimeSpace";
    render(<App />);
    const trigger = await screen.findByRole("button", { name: "选择星盘B" });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "星盘查找" });
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "搜索命盘" }), { target: { value: "洛杉矶" } });
    expect(within(dialog).queryByRole("radio", { name: /选档甲/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole("radio", { name: /选档乙/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "为星盘A选档" }));
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "搜索命盘" }), { target: { value: "选档甲" } });
    fireEvent.click(within(dialog).getByRole("radio", { name: /选档甲/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    await waitFor(() => expect(trigger).toHaveTextContent("选档乙"));
    expect(screen.getByRole("button", { name: "选择星盘A" })).toHaveTextContent("选档甲");
    expect(getActiveProfileId()).toBe(active.id);
    expect(requests).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    expect(await screen.findByTestId("calculated-pair")).toHaveTextContent("1980-04-05 · midpoint · 选档乙");
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ kind: "synastry", name: "选档甲", params: {
      date: first.date, time: first.time, zone: first.zone, latitude: first.latitude, longitude: first.longitude, gender: first.gender,
      options: { secondDate: second.date, secondTime: second.time, secondZone: second.zone, secondLatitude: second.latitude, secondLongitude: second.longitude, secondGender: second.gender },
    } });
    expect(requests[0].params.options).not.toHaveProperty("secondName");
    fireEvent.click(screen.getByRole("button", { name: "修改资料" }));
    expect(await screen.findByRole("button", { name: "选择星盘B" })).toHaveTextContent("选档乙");
    expect(screen.getByRole("button", { name: "选择星盘A" })).toHaveTextContent("选档甲");
  });

  it("切换输入页、结果页及返回编辑时保留第二人，并且不重新排盘", async () => {
    let calls = 0;
    const requests: any[] = [];
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
      if (url.endsWith("/calculate")) {
        calls += 1;
        const request = JSON.parse(String(init?.body));
        requests.push(request);
        return Response.json({ ...request, result: {}, coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z" });
      }
      return Response.json([]);
    });
    window.location.hash = "#chart/input/relativechart/Comp";
    render(<App />);
    for (const [label, value] of [
      ["第二人出生日期", "1987-03-15"],
      ["第二人出生时间", "12:00"],
      ["第二人时区", "+08:00"],
      ["第二人纬度", "26.0667"],
      ["第二人经度", "119.3167"],
    ]) fireEvent.change(await screen.findByLabelText(label), { target: { value } });

    chooseSelectOption("第二人性别", "女");
    expect(screen.getByRole("combobox", { name: "第二人性别" })).toHaveTextContent("女");
    const tabs = screen.getByTestId("technique-subtabs");
    fireEvent.click(within(tabs).getByRole("tab", { name: "组合盘" }));
    expect(screen.getByLabelText("第二人出生日期")).toHaveValue("1987-03-15");
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    expect(await screen.findByTestId("calculated-pair")).toHaveTextContent("1987-03-15 · composite");
    expect(requests[0].params.options.secondGender).toBe("female");
    const firstView = window.history.state.xuanyu.viewId;
    expect(firstView).toBeTruthy();
    fireEvent.click(within(tabs).getByRole("tab", { name: "关系量化" }));
    expect(readRoute()).toMatchObject({ step: "result", menu: "relativechart", subtab: "Score" });
    expect(window.history.state.xuanyu.viewId).toBe(firstView);
    expect(screen.getByTestId("calculated-pair")).toHaveTextContent("1987-03-15 · scoring");
    expect(calls).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "修改资料" }));
    await waitFor(() => expect(screen.getByLabelText("第二人出生日期")).toHaveValue("1987-03-15"));
    expect(screen.getByRole("combobox", { name: "第二人性别" })).toHaveTextContent("女");
  });

  it("重新选择双方后保留第二人姓名并沿用当前子页", async () => {
    const requests: any[] = [];
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
      if (url.endsWith("/calculate")) {
        const request = JSON.parse(String(init?.body)); requests.push(request);
        return Response.json({ ...request, result: {}, coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z" });
      }
      return Response.json([]);
    });
    window.location.hash = "#chart/input/relativechart/Comp";
    render(<App />);
    for (const [label, value] of [["第二人出生日期", "1987-03-15"], ["第二人出生时间", "12:00"], ["第二人时区", "+08:00"],
      ["第二人纬度", "26"], ["第二人经度", "119"]])
      fireEvent.change(await screen.findByLabelText(label), { target: { value } });
    chooseSelectOption("第二人性别", "女");
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    await screen.findByTestId("calculated-pair");
    fireEvent.click(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "时空中点盘" }));
    fireEvent.click(screen.getByRole("button", { name: "选择双方并排盘" }));
    await waitFor(() => expect(screen.getByTestId("calculated-pair")).toHaveTextContent("1980-04-05 · midpoint · 新乙"));
    expect(readRoute()).toMatchObject({ menu: "relativechart", subtab: "TimeSpace", step: "result" });
    expect(requests.at(-1).params).toMatchObject({ date: "1975-01-02", latitude: -33.5, options: { secondDate: "1980-04-05" } });
    expect(requests.at(-1).params.options).not.toHaveProperty("secondName");
  });
});
