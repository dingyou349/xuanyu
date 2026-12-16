import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { setSession } from "../src/api";
import { archiveRepository } from "../src/archive/repository";
import { saveWorkbenchDraft, saveWorkbenchView } from "../src/routes/workbenchSession";
import { loadRecentTechniqueVisits } from "../src/routes/recentTechniques";
import { clearSubTabMemory, rememberSubTab } from "../src/design/subTabMemory";
import { getActiveProfile } from "../src/profile/profileManager";
import { isCloudSummaries } from "./helpers/cloudArchiveResponses";

vi.mock("../src/ResultPanel", () => ({
  ResultPanel: ({ chart, variant, workspaceView, onOpenSingle, onOpenMulti, onTarotWorkspaceChange, onSanshiOptionsChange, onSave, resultViewIdentity }: any) => (
    <div data-testid="restored-result" data-view-identity={resultViewIdentity} data-workspace-view={workspaceView}
      data-location={JSON.stringify({ cityName: chart.params.cityName, place: chart.params.place })}>
      {chart.name} · {chart.params.date} · {chart.result.marker} · {variant}
      {chart.kind === "jinkou" && <>
        <span data-testid="jinkou-options">{JSON.stringify(chart.params.options)}</span>
        <button onClick={() => onSanshiOptionsChange(chart, {topicKey:"xuntiangang", jinkouBirth:"confirmed-birth", jinkouInfoTab:"topic"})}>修改金口设置</button>
      </>}
      {chart.kind === "tarot" && <button onClick={() => onTarotWorkspaceChange(chart, {nativeSnapshot:{version:1}})}>更新塔罗</button>}
      {chart.kind === "tarot" && <>
        <button onClick={() => onTarotWorkspaceChange(chart, {nativeSnapshot:{version:1,
          context:{castTime:"2026-11-12 10:20:30",lat:"31.25",lon:"121.5",zone:"+09:00",cityName:"新地点",seedMode:"manual"},
          request:{seed:"固定种子"},result:{reading:{draws:[]}}}})}>完成塔罗抽牌</button>
        <button onClick={() => onTarotWorkspaceChange(chart, null)}>塔罗计算中</button>
        <button onClick={onSave}>保存塔罗事盘</button>
      </>}
      {chart.kind === "synastry" && <button onClick={() => onOpenSingle(chart.params)}>打开单盘</button>}
      {chart.kind === "germany" && <button onClick={onOpenMulti}>打开多盘</button>}
    </div>
  ),
}));

let calculations = 0;
let lastCalculation: any;
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  calculations = 0;
  lastCalculation = null;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
    if (url.endsWith("/pc/operations")) {
      lastCalculation = JSON.parse(String(init?.body));
      if (lastCalculation.operation === "astro.germany") {
        calculations++;
        return Response.json({ coreVersion: "test", receivedAt: "2026-11-03T00:00:00Z",
          response: { ResultCode: 0, Result: { midpoints: [] } } });
      }
      return Response.json({ coreVersion: "xuanyu-rust-pc-0.3", receivedAt: "2026-11-03T00:00:00Z", response: { ResultCode: 0, Result: {
        marker: "single-result",
        params: { zodiacal: lastCalculation.params.zodiacal, siderealAyanamsa: lastCalculation.params.siderealAyanamsa },
        chart: { objects: [{ id: "Sun", lon: 20 }] },
      } } });
    }
    if (url.endsWith("/calculate")) {
      const request = JSON.parse(String(init?.body));
      if (request.kind === "india") {
        // Ignore background idle prewarm of India chart (1.2s timer in useTechniqueCalculation).
        return Response.json({
          ...request,
          result: { chart: {}, jyotish: {} },
          coreVersion: "test",
          calculatedAt: "2026-11-03T00:00:00Z",
        });
      }
      calculations++;
      lastCalculation = request;
      return Response.json({
        ...request,
        result: { marker: "computed-result" },
        coreVersion: "test",
        calculatedAt: "2026-11-03T00:00:00Z",
      });
    }
    return Response.json([]);
  });
});

it("从分盘进入多盘时恢复本标签页最近的合盘与子技法", async () => {
  const makeChart = (kind: string, marker: string) => ({ kind, name: marker, coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" }, result: { marker } } as any);
  saveWorkbenchView("previous-relative", { chart: makeChart("synastry", "旧合盘"), provenance: { origin: "anonymous" } });
  saveWorkbenchView("current-aux", { chart: makeChart("germany", "当前辅盘"), provenance: { origin: "anonymous" } });
  rememberSubTab("relativechart", "Marks");
  const route = { page: "chart", step: "result", viewId: "current-aux", menu: "auxchart", subtab: "hellenastro" };
  history.replaceState({ xuanyu: route }, "", "/#chart/result/auxchart/hellenastro");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "打开多盘" }));
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("旧合盘 · marks");
  expect(history.state.xuanyu).toMatchObject({ viewId: "previous-relative", menu: "relativechart", subtab: "Marks" });
  expect(calculations).toBe(0);
});
afterEach(() => {
  clearSubTabMemory("relativechart");
  setSession(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function chooseFormOption(label: string, option: string) {
  fireEvent.click(await screen.findByRole("combobox", { name: label }));
  const item = within(await screen.findByRole("listbox")).getByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

it("临时排盘和档案副本分别保留，实际请求使用当前显示的资料", async () => {
  history.replaceState(null, "", "/#chart/input/astrochart");
  render(<App />);
  const persistedDate = getActiveProfile().date;
  fireEvent.change(screen.getByLabelText("出生日期"), { target: { value: "1987-03-15" } });
  fireEvent.click(screen.getByRole("button", { name: "新命盘" }));
  const source = screen.getByRole("group", { name: "排盘资料来源" });
  expect(within(source).getByRole("button", { name: "临时排盘" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.change(screen.getByLabelText("出生日期"), { target: { value: "2001-05-06" } });
  fireEvent.click(within(source).getByRole("button", { name: "当前档案" }));
  expect(screen.getByLabelText("出生日期")).toHaveValue("1987-03-15");
  expect(screen.getByText("基于档案 · 已修改")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "临时排盘" }));
  expect(screen.getByLabelText("出生日期")).toHaveValue("2001-05-06");
  const details = screen.getByRole("region", { name: "出生资料" });
  expect(within(details).getByText("临时命盘")).toBeVisible();
  expect(within(details).queryByRole("button", { name: "切换当前档案" })).not.toBeInTheDocument();
  expect(getActiveProfile().date).toBe(persistedDate);
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await waitFor(() => expect(lastCalculation?.params?.date).toBe("2001-05-06"));
  expect(lastCalculation?.name).toBe("临时命盘");
  expect(getActiveProfile().date).toBe(persistedDate);
});

it("未命名地点与提交的地点一致，不回退为档案城市", async () => {
  const profile = getActiveProfile();
  const key = JSON.stringify([profile.id, profile.date, profile.time, profile.zone, profile.latitude,
    profile.longitude, profile.gender, profile.cityName, profile.name, profile.isDst]);
  saveWorkbenchDraft("astrology", key, { cityName: "", place: "" });
  history.replaceState(null, "", "/#chart/input/astrochart");
  render(<App />);
  expect(screen.getByText("未命名地点")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  const result = await screen.findByTestId("restored-result");
  expect(result).toHaveAttribute("data-location", JSON.stringify({ cityName: "", place: "" }));
  // The HTTP calculation contract receives coordinates, while display-only names
  // remain attached locally to the returned chart.
  expect(lastCalculation.params).toEqual(expect.objectContaining({ latitude: profile.latitude, longitude: profile.longitude }));
  expect(lastCalculation.params).not.toHaveProperty("cityName");
});

it("直接刷新八字结果时，最近打开只记录已恢复的八字工作台", async () => {
  saveWorkbenchView("restored-bazi", {
    chart: { kind: "bazi", name: "刷新前的八字", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
      result: { marker: "saved" } },
    provenance: { origin: "anonymous" },
  });
  history.replaceState({ xuanyu: { page: "chart", step: "result", viewId: "restored-bazi" } }, "", "/#chart/result");
  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("刷新前的八字");
  expect(loadRecentTechniqueVisits()).toEqual([{ menuId: "bazi" }]);
  expect(calculations).toBe(0);
});

it("本地档案读取期间不记录上一个盘面的默认子技法", async () => {
  const chart = { kind: "germany", name: "调波旧盘", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
    result: { marker: "old" } };
  saveWorkbenchView("old-aux", { chart, provenance: { origin: "anonymous" } });
  history.replaceState({ xuanyu: { page: "chart", step: "result", viewId: "old-aux", menu: "auxchart", subtab: "harmonic" } },
    "", "/#chart/result/auxchart/harmonic");
  let finishLoad!: (record: Awaited<ReturnType<typeof archiveRepository.getLocal>>) => void;
  const load = vi.spyOn(archiveRepository, "getLocal").mockImplementation(() => new Promise(resolve => { finishLoad = resolve; }));
  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("调波旧盘");
  act(() => {
    history.pushState(null, "", "/#chart/local/new-bazi");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(load).toHaveBeenCalledWith("new-bazi");
  expect(loadRecentTechniqueVisits()).toEqual([{ menuId: "auxchart", subtabId: "harmonic" }]);
  await act(async () => {
    finishLoad({ id: "new-bazi", name: "本地八字", chart: { ...chart, kind: "bazi", name: "本地八字" } } as Awaited<ReturnType<typeof archiveRepository.getLocal>>);
  });
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("本地八字");
  expect(loadRecentTechniqueVisits()).toEqual([{ menuId: "bazi" }, { menuId: "auxchart", subtabId: "harmonic" }]);
});

it("技法目录中独立页面也会记入最近打开", async () => {
  history.replaceState(null, "", "/#planetarium");
  render(<App />);
  await waitFor(() => expect(loadRecentTechniqueVisits()).toEqual([{ menuId: "planetarium" }]));
});

it("刷新后恢复匿名结果及所选辅盘子技法，不重算或混入其他命盘", async () => {
  history.replaceState(null, "", "/#chart/input/auxchart/hellenastro");
  const first = render(<App />);
  fireEvent.change(screen.getByLabelText("出生日期"), { target: { value: "1987-03-15" } });
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("1987-03-15 · computed-result · thirteen");
  const viewId = history.state.xuanyu.viewId;
  fireEvent.click(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "十二分盘" }));
  expect(screen.getByTestId("restored-result")).toHaveTextContent("twelve");
  first.unmount();

  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("1987-03-15 · computed-result · twelve");
  expect(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "十二分盘" })).toHaveAttribute("aria-selected", "true");
  expect(history.state.xuanyu.viewId).toBe(viewId);
  expect(calculations).toBe(1);
});

it("从辅盘通过快捷入口切换占星后，刷新不会恢复旧辅盘路由", async () => {
  history.replaceState(null, "", "/#chart/input/auxchart/dwadasamsa");
  const first = render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("twelve");
  act(() => {
    history.pushState(null, "", "/#techniques");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  const shortcuts = await screen.findByRole("region", { name: "择象启盘" });
  fireEvent.click(within(shortcuts).getByRole("button", { name: "占星" }));
  await waitFor(() => expect(calculations).toBe(2));
  await waitFor(() => expect(history.state.xuanyu.menu).not.toBe("auxchart"));
  expect(screen.getByTestId("restored-result")).not.toHaveTextContent("twelve");
  first.unmount();

  render(<App />);
  expect(await screen.findByTestId("restored-result")).not.toHaveTextContent("twelve");
  expect(history.state.xuanyu.menu).not.toBe("auxchart");
});

it("万象搜索量化盘子视图后，排盘和刷新都保留准确的视图", async () => {
  history.replaceState(null, "", "/#techniques");
  const first = render(<App />);
  const library = await screen.findByRole("region", { name: "技法库" });
  fireEvent.change(within(library).getByRole("searchbox"), { target: { value: "90度盘" } });
  fireEvent.click(within(library).getByRole("button", { name: "量化盘 · 90°中点盘" }));
  expect(await screen.findByTestId("restored-result")).toHaveAttribute("data-workspace-view", "dial90");
  expect(window.location.hash).toBe("#chart/result/auxchart/germanytech/dial90");
  expect(lastCalculation.operation).toBe("astro.germany");
  first.unmount();

  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveAttribute("data-workspace-view", "dial90");
  expect(calculations).toBe(1);
});

it.each([
  ["比较盘", "Comp", "第二人出生日期"],
  ["组合盘", "Composite", "第二人出生日期"],
])("万象点击 %s 先进入必填参数页", async (label, subtab, field) => {
  history.replaceState(null, "", "/#techniques");
  render(<App />);
  const library = await screen.findByRole("region", { name: "技法库" });
  fireEvent.click(within(within(library).getByRole("group", { name: "合盘子技法" })).getByRole("button", { name: label }));
  expect(await screen.findByLabelText(field)).toBeVisible();
  expect(history.state.xuanyu).toMatchObject({ page: "chart", step: "input", menu: "relativechart", subtab });
  expect(calculations).toBe(0);
});

it("刷新输入页保留合盘第二人的未提交资料", async () => {
  history.replaceState(null, "", "/#chart/input/relativechart/Composite");
  const first = render(<App />);
  fireEvent.change(await screen.findByLabelText("第二人出生日期"), { target: { value: "1985-04-17" } });
  fireEvent.change(screen.getByLabelText("第二人出生时间"), { target: { value: "08:45" } });
  first.unmount();

  render(<App />);
  await waitFor(() => expect(screen.getByLabelText("第二人出生日期")).toHaveValue("1985-04-17"));
  expect(screen.getByLabelText("第二人出生时间")).toHaveValue("08:45");
  expect(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "组合盘" })).toHaveAttribute("aria-selected", "true");
  expect(calculations).toBe(0);
});

it("仅修改选择项后刷新，保留双方性别", async () => {
  history.replaceState(null, "", "/#chart/input/relativechart/Ashtakoota");
  const first = render(<App />);
  fireEvent.click(within(await screen.findByRole("group", { name: "性别" })).getByRole("button", { name: "女" }));
  await chooseFormOption("第二人性别", "女");
  first.unmount();
  render(<App />);
  const genderGroup = await screen.findByRole("group", { name: "性别" });
  expect(within(genderGroup).getByRole("button", { name: "女" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("combobox", { name: "第二人性别" })).toHaveTextContent("女");
});

it("仅修改复选和流派后刷新，保留两个选项", async () => {
  history.replaceState(null, "", "/#chart/input/astrochart3D");
  const first = render(<App />);
  fireEvent.click(await screen.findByText("高级设置 · 三维星图"));
  fireEvent.click(await screen.findByRole("checkbox", { name: "包含月亮" }));
  await chooseFormOption("坐标中心", "日心");
  first.unmount();
  render(<App />);
  fireEvent.click(await screen.findByText("高级设置 · 三维星图"));
  expect(await screen.findByRole("checkbox", { name: "包含月亮" })).not.toBeChecked();
  expect(screen.getByRole("combobox", { name: "坐标中心" })).toHaveTextContent("日心");
});

it("输入页切换技法后刷新，保留所选技法与草稿", async () => {
  history.replaceState(null, "", "/#chart/input");
  const first = render(<App />);
  await chooseFormOption("排盘模块", "三维星图");
  fireEvent.click(await screen.findByText("高级设置 · 三维星图"));
  await chooseFormOption("坐标中心", "日心");
  first.unmount();
  render(<App />);
  expect(await screen.findByRole("combobox", { name: "排盘模块" })).toHaveTextContent("三维星图");
  fireEvent.click(screen.getByText("高级设置 · 三维星图"));
  expect(screen.getByRole("combobox", { name: "坐标中心" })).toHaveTextContent("日心");
});

it("没有独立菜单的排盘技法刷新后也能恢复", async () => {
  history.replaceState(null, "", "/#chart/input");
  const first = render(<App />);
  await chooseFormOption("排盘模块", "次限与进展");
  fireEvent.change(await screen.findByLabelText("目标日期"), { target: { value: "2026-11-04" } });
  first.unmount();
  render(<App />);
  expect(await screen.findByRole("combobox", { name: "排盘模块" })).toHaveTextContent("次限与进展");
  expect(screen.getByLabelText("目标日期")).toHaveValue("2026-11-04");
});

it("切换技法保留公共时空参数，并分别恢复各技法的选项", async () => {
  history.replaceState(null, "", "/#chart/input");
  const first = render(<App />);
  fireEvent.click(screen.getByText("手动时空参数"));
  fireEvent.change(screen.getByLabelText("纬度"), { target: { value: "0" } });
  await chooseFormOption("排盘模块", "三维星图");
  fireEvent.click(await screen.findByText("高级设置 · 三维星图"));
  await chooseFormOption("坐标中心", "日心");
  await chooseFormOption("排盘模块", "次限与进展");
  fireEvent.change(await screen.findByLabelText("目标日期"), { target: { value: "2026-11-04" } });
  await chooseFormOption("排盘模块", "三维星图");
  fireEvent.click(await screen.findByText("高级设置 · 三维星图"));
  fireEvent.click(screen.getByText("手动时空参数"));
  expect(screen.getByLabelText("纬度")).toHaveValue("0");
  expect(screen.getByRole("combobox", { name: "坐标中心" })).toHaveTextContent("日心");
  await chooseFormOption("排盘模块", "次限与进展");
  expect(await screen.findByLabelText("目标日期")).toHaveValue("2026-11-04");
  first.unmount();
  render(<App />);
  expect(await screen.findByLabelText("目标日期")).toHaveValue("2026-11-04");
  fireEvent.click(screen.getByText("手动时空参数"));
  expect(screen.getByLabelText("纬度")).toHaveValue("0");
});

it("浏览器后退和前进时恢复对应技法的草稿", async () => {
  history.replaceState(null, "", "/#chart/input");
  render(<App />);
  await chooseFormOption("排盘模块", "三维星图");
  fireEvent.click(await screen.findByText("高级设置 · 三维星图"));
  await chooseFormOption("坐标中心", "日心");
  await chooseFormOption("排盘模块", "次限与进展");
  fireEvent.change(await screen.findByLabelText("目标日期"), { target: { value: "2026-11-04" } });
  history.back();
  await waitFor(() => expect(screen.getByRole("combobox", { name: "排盘模块" })).toHaveTextContent("三维星图"));
  fireEvent.click(screen.getByText("高级设置 · 三维星图"));
  expect(screen.getByRole("combobox", { name: "坐标中心" })).toHaveTextContent("日心");
  history.forward();
  await waitFor(() => expect(screen.getByRole("combobox", { name: "排盘模块" })).toHaveTextContent("次限与进展"));
  expect(screen.getByLabelText("目标日期")).toHaveValue("2026-11-04");
});

it("新建命盘后刷新，保留没有独立菜单的当前技法", async () => {
  history.replaceState(null, "", "/#chart/input");
  const first = render(<App />);
  await chooseFormOption("排盘模块", "次限与进展");
  fireEvent.click(screen.getByRole("button", { name: "新命盘" }));
  first.unmount();
  render(<App />);
  expect(await screen.findByRole("combobox", { name: "排盘模块" })).toHaveTextContent("次限与进展");
});

it("打开合盘档案后回到输入页，性别回填与提交内容一致", async () => {
  const chart = {
    kind: "synastry", name: "回填测试盘", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female",
      options: { secondDate: "1985-04-17", secondTime: "08:45:00", secondZone: "+08:00", secondLatitude: 31, secondLongitude: 121, secondGender: "female" } },
    result: { marker: "restore-input" },
  };
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({
    id: "restore-input", name: chart.name, recordType: "chart", notes: "", settings: {}, chart,
  } as any);
  rememberSubTab("relativechart", "Ashtakoota");
  history.replaceState(null, "", "/#chart/local/restore-input");
  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("restore-input");
  act(() => {
    history.pushState(null, "", "/#chart/input/relativechart/Ashtakoota");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  const genderGroup = await screen.findByRole("group", { name: "性别" });
  expect(within(genderGroup).getByRole("button", { name: "女" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("combobox", { name: "第二人性别" })).toHaveTextContent("女");
  const form = screen.getByRole("button", { name: "开始排盘" }).closest("form")!;
  expect(new FormData(form).get("gender")).toBe("female");
  expect(new FormData(form).get("option.secondGender")).toBe("female");
});


it("刷新本地档案时保留历史条目中的子技法", async () => {
  const chart = {
    kind: "synastry", name: "本地合盘", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
    result: { marker: "local-result" },
  };
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({
    id: "local-test", name: chart.name, recordType: "chart", notes: "", settings: {}, chart,
  } as any);
  const route = { page: "chart", step: "result", localId: "local-test", menu: "relativechart", subtab: "Composite" };
  history.replaceState({ xuanyu: route }, "", "/#chart/local/local-test");

  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("local-result · composite");
  expect(history.state.xuanyu).toMatchObject(route);
});

it("从恒星黄道合盘返回单盘时沿用参考端的黄道与宫制", async () => {
  const chart = {
    kind: "synastry", name: "测试合盘", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
      gender: "male", hsys: 0, zodiacal: 1, siderealAyanamsa: "fagan_bradley" },
    result: { marker: "local-result" },
  };
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({
    id: "relative-case", name: chart.name, recordType: "chart", notes: "", settings: {}, chart,
  } as any);
  history.replaceState({ xuanyu: { page: "chart", step: "result", localId: "relative-case", menu: "relativechart", subtab: "Marks" } }, "", "/#chart/local/relative-case");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "打开单盘" }));
  await waitFor(() => expect(lastCalculation?.operation).toBe("astro.chart"));
  expect(lastCalculation.params).toMatchObject({ hsys: 0, zodiacal: 1, siderealAyanamsa: "fagan_bradley" });
  await waitFor(() => expect(screen.getByTestId("restored-result")).toHaveTextContent("single-result"));
});

it("从合盘切到单盘计算期间不显示旧合盘", async () => {
  const chart = {
    kind: "synastry", name: "旧合盘", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
      gender: "male", hsys: 0, zodiacal: 1, siderealAyanamsa: "fagan_bradley" },
    result: { marker: "old-pair" },
  };
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({
    id: "relative-pending", name: chart.name, recordType: "chart", notes: "", settings: {}, chart,
  } as any);
  let finish!: (response: Response) => void;
  vi.stubGlobal("fetch", async (input: string) => {
    if (String(input).endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
    if (String(input).endsWith("/pc/operations")) return new Promise<Response>(resolve => { finish = resolve; });
    return Response.json([]);
  });
  history.replaceState({ xuanyu: { page: "chart", step: "result", localId: "relative-pending", menu: "relativechart", subtab: "Marks" } }, "", "/#chart/local/relative-pending");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "打开单盘" }));
  expect(screen.queryByTestId("restored-result")).not.toBeInTheDocument();
  expect(screen.getByRole("status", { busy: true })).toBeInTheDocument();
  await act(async () => finish(Response.json({ coreVersion: "xuanyu-rust-pc-0.3", receivedAt: "2026-11-03T00:00:00Z",
    response: { ResultCode: 0, Result: { marker: "new-single", params: { zodiacal: 1, siderealAyanamsa: "fagan_bradley" },
      chart: { objects: [{ id: "Sun", lon: 20 }] } } } })));
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("new-single");
});

it("直接打开择日事件盘档案时进入对应辅盘页", async () => {
  const chart = {
    kind: "germany", name: "择日案例", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "2026-11-03", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown" },
    result: { marker: "event-result" },
  };
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({
    id: "local-case", name: chart.name, recordType: "case", notes: "", settings: { schema: "divination-election-v1", module: "election" }, chart,
  } as any);
  history.replaceState(null, "", "/#chart/local/local-case");
  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("event-result · electional");
  expect(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "择日盘" })).toHaveAttribute("aria-selected", "true");
  expect(calculations).toBe(0);
});

it("直接打开世俗事件盘档案时进入对应辅盘页", async () => {
  const chart = {
    kind: "germany", name: "世俗案例", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "1776-07-04", time: "17:10:00", zone: "-05:00", latitude: 39.95, longitude: -75.15, gender: "unknown" },
    result: { marker: "mundane-event" },
  };
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({
    id: "mundane-case", name: chart.name, recordType: "case", notes: "", settings: { schema: "divination-mundane-v1", module: "mundane" }, chart,
  } as any);
  history.replaceState(null, "", "/#chart/local/mundane-case");
  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("mundane-event · mundane");
  expect(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "世俗盘" })).toHaveAttribute("aria-selected", "true");
  expect(calculations).toBe(0);
});

it("直接打开卜卦事件盘档案时进入对应辅盘页", async () => {
  const chart = {
    kind: "germany", name: "卜卦案例", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "2026-11-03", time: "21:24:05", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown" },
    result: { marker: "horary-event" },
  };
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({
    id: "horary-case", name: chart.name, recordType: "case", notes: "", settings: { schema: "divination-horary-v1", module: "horary" }, chart,
  } as any);
  history.replaceState(null, "", "/#chart/local/horary-case");
  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("horary-event · horary");
  expect(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "卜卦盘" })).toHaveAttribute("aria-selected", "true");
  expect(calculations).toBe(0);
});

it("同一云端会话可恢复结果，退出或换账号后不能恢复旧账号结果", async () => {
  const account = (id: string) => ({
    accessToken: `token-${id}`, refreshToken: `refresh-${id}`, expiresIn: 900,
    user: { id, email: `${id}@test.invalid`, displayName: id, role: "USER" as const, status: "ACTIVE" as const },
  });
  const cloud = {
    id: "cloud-1", revision: 0, kind: "astrology", name: "旧账号云盘", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
    result: { marker: "private-result" },
  };
  const { result: _result, ...summary } = cloud;
  setSession(account("A"));
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    const owner = new Headers(init?.headers).get("Authorization") === "Bearer token-A";
    if (isCloudSummaries(url)) return Response.json(owner ? [summary] : []);
    if (url.endsWith("/charts/cloud-1")) return owner
      ? Response.json(cloud)
      : Response.json({ code: "NOT_FOUND" }, { status: 404 });
    if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
    return Response.json([]);
  });
  history.replaceState(null, "", "/#chart/input");
  const first = render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  fireEvent.click(await screen.findByRole("tab", { name: "云端" }));
  fireEvent.click(await screen.findByRole("button", { name: "查看命盘" }));
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("private-result");
  first.unmount();

  const second = render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("private-result");
  second.unmount();
  act(() => { setSession(null); setSession(account("B")); });
  render(<App />);
  expect(screen.queryByTestId("restored-result")).toBeNull();
  expect(screen.queryByText(/旧账号云盘/)).toBeNull();
});

it("从本地档案列表打开择日事件盘时进入对应辅盘页", async () => {
  const chart = {
    kind: "germany", name: "择日列表案例", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "2026-11-03", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown" },
    result: { marker: "archive-event-result" },
  };
  const record = {
    id: "archive-case", name: chart.name, kind: chart.kind, recordType: "case", notes: "", chart,
    settings: { schema: "divination-election-v1", module: "election" },
  };
  vi.spyOn(archiveRepository, "listLocal").mockResolvedValue([record] as any);
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue(record as any);
  history.replaceState(null, "", "/#chart/input");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  const row = (await screen.findByText("择日列表案例")).closest("article")!;
  fireEvent.click(within(row).getByRole("button", { name: "查看命盘" }));
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("archive-event-result · electional");
  expect(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "择日盘" })).toHaveAttribute("aria-selected", "true");
  expect(calculations).toBe(0);
});

it("从本地档案列表打开世俗事件盘时进入对应辅盘页", async () => {
  const chart = {
    kind: "germany", name: "世俗列表案例", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "2026-11-03", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown" },
    result: { marker: "archive-event-result" },
  };
  const record = {
    id: "archive-case", name: chart.name, kind: chart.kind, recordType: "case", notes: "", chart,
    settings: { schema: "divination-mundane-v1", module: "mundane" },
  };
  vi.spyOn(archiveRepository, "listLocal").mockResolvedValue([record] as any);
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue(record as any);
  history.replaceState(null, "", "/#chart/input");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  const row = (await screen.findByText("世俗列表案例")).closest("article")!;
  fireEvent.click(within(row).getByRole("button", { name: "查看命盘" }));
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("archive-event-result · mundane");
  expect(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "世俗盘" })).toHaveAttribute("aria-selected", "true");
  expect(calculations).toBe(0);
});


it("同一生辰的不同塔罗档案分配独立工作台，内部更新保留身份", async () => {
  const chart=(marker: string) => ({kind:"tarot",name:"合成",coreVersion:"test",calculatedAt:"2026-11-03T00:00:00Z",
    params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,gender:"unknown"},result:{marker}} as any);
  saveWorkbenchView("tarot-first",{chart:chart("first"),provenance:{origin:"anonymous"}});
  saveWorkbenchView("tarot-second",{chart:chart("second"),provenance:{origin:"anonymous"}});
  const route={page:"chart",step:"result",viewId:"tarot-first"};
  history.replaceState({xuanyu:route},"","/#chart/result");
  render(<App/>);
  const first=await screen.findByTestId("restored-result");
  const identity=first.getAttribute("data-view-identity");
  fireEvent.click(screen.getByRole("button",{name:"更新塔罗"}));
  await waitFor(()=>expect(screen.getByTestId("restored-result")).toHaveAttribute("data-view-identity",identity));
  act(()=>{
    history.pushState({xuanyu:{...route,viewId:"tarot-second"}},"","/#chart/result");
    window.dispatchEvent(new PopStateEvent("popstate",{state:history.state}));
  });
  await waitFor(()=>expect(screen.getByTestId("restored-result")).toHaveTextContent("second"));
  expect(screen.getByTestId("restored-result").getAttribute("data-view-identity")).not.toBe(identity);
});

it("塔罗快捷保存使用已确认的事盘时地，计算中不能保存旧结果", async () => {
  const chart = { kind:"tarot", name:"合成案例", coreVersion:"test", calculatedAt:"2026-11-03T00:00:00Z",
    params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,gender:"unknown"}, result:{} } as any;
  saveWorkbenchView("tarot-case", {chart, provenance:{origin:"anonymous"}});
  history.replaceState({xuanyu:{page:"chart",step:"result",viewId:"tarot-case"}},"","/#chart/result");
  const saveLocal = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({ id:"test-case" } as any);
  render(<App/>);
  fireEvent.click(await screen.findByRole("button", {name:"完成塔罗抽牌"}));
  fireEvent.click(screen.getByRole("button", {name:"保存塔罗事盘"}));
  expect(await screen.findByRole("heading", {name:"保存档案"})).toBeVisible();
  expect(screen.getByLabelText("记录类型")).toHaveValue("case");
  fireEvent.click(screen.getByRole("button", {name:"保存到本地"}));
  await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
  expect(saveLocal.mock.calls[0][0]).toMatchObject({recordType:"case",params:{date:"2026-11-12",
    time:"10:20:30",zone:"+09:00",latitude:31.25,longitude:121.5,cityName:"新地点"},
    result:{tarot:{nativeSnapshot:{request:{seed:"固定种子"}}}}});
  await screen.findByText(/本地已保存/);
  fireEvent.click(screen.getByRole("button", {name:"关闭保存"}));
  fireEvent.click(await screen.findByRole("button", {name:"塔罗计算中"}));
  fireEvent.click(screen.getByRole("button", {name:"保存塔罗事盘"}));
  expect(screen.queryByRole("heading", {name:"保存档案"})).not.toBeInTheDocument();
  expect(await screen.findByText(/尚未完成抽牌/)).toBeVisible();
});


it("金口诀切到其他子技法再返回，恢复当前课的专题、出生资料和页签", async () => {
  const chart = { kind: "jinkou", name: "原课", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
      gender: "male", options: {} }, result: { marker: "original-jinkou" } } as any;
  saveWorkbenchView("jinkou-case", { chart, provenance: { origin: "anonymous" } });
  history.replaceState({ xuanyu: { page: "chart", step: "result", menu: "cnyibu", subtab: "jinkou", viewId: "jinkou-case" } },
    "", "/#chart/result/cnyibu/jinkou");
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "修改金口设置" }));
  fireEvent.click(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "五兆" }));
  await waitFor(() => expect(screen.getByTestId("restored-result")).toHaveTextContent("computed-result"));
  fireEvent.click(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "金口诀" }));
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("original-jinkou");
  expect(screen.getByTestId("jinkou-options")).toHaveTextContent('"topicKey":"xuntiangang"');
  expect(screen.getByTestId("jinkou-options")).toHaveTextContent('"jinkouBirth":"confirmed-birth"');
  expect(screen.getByTestId("jinkou-options")).toHaveTextContent('"jinkouInfoTab":"topic"');
  expect(calculations).toBe(1);
});


it.each([
  ["zeri-tianxing-v1", "tianxing", "天星择日"],
  ["zeri-qimen-v1", "qimenzeri", "奇门择日"],
])("直接打开 %s 事件档案时进入对应择日分册", async (schema, subtab, label) => {
  const chart = { kind: "zeri", name: "择日事件", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "2026-11-03", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown" },
    result: { marker: "zeri-event" } };
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({ id: "zeri-case", kind: "zeri", name: chart.name,
    recordType: "case", notes: "", settings: { schema, module: subtab }, chart } as any);
  history.replaceState(null, "", "/#chart/local/zeri-case");
  render(<App />);
  expect(await screen.findByTestId("restored-result")).toHaveTextContent(`zeri-event · ${subtab}`);
  expect(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: label })).toHaveAttribute("aria-selected", "true");
  expect(history.state.xuanyu).toMatchObject({ menu: "zeri", subtab });
});

it("从本地列表打开奇门择日事件时切换分册", async () => {
  const chart = { kind: "zeri", name: "奇门列表事件", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
    params: { date: "2026-11-03", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown" },
    result: { marker: "qimen-event" } };
  const record = { id: "zeri-list-case", kind: "zeri", name: chart.name, recordType: "case", notes: "", chart,
    settings: { schema: "zeri-qimen-v1", module: "qimenzeri" } };
  vi.spyOn(archiveRepository, "listLocal").mockResolvedValue([record] as any);
  vi.spyOn(archiveRepository, "getLocal").mockResolvedValue(record as any);
  history.replaceState(null, "", "/#chart/input");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "命盘" }));
  const row = (await screen.findByText("奇门列表事件")).closest("article")!;
  fireEvent.click(within(row).getByRole("button", { name: "查看命盘" }));
  expect(await screen.findByTestId("restored-result")).toHaveTextContent("qimen-event · qimenzeri");
  expect(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "奇门择日" })).toHaveAttribute("aria-selected", "true");
});
