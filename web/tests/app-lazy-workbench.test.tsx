import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import { streamChatCompletion } from "../src/aiModelService";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { prepareAiWorkspace } from "./helpers/prepare-ai-workspace";

const loads = vi.hoisted(() => ({ result: 0, direction: 0, auxiliary: 0, acg: 0, dice: 0, shusuan: 0 }));
const divinationLoads = vi.hoisted(() => ({ jinkou: 0, wangji: 0 }));
vi.mock("../src/ResultPanel", () => {
  loads.result++;
  return { ResultPanel: ({ chart, onOpenAi }: any) => <>
    <div data-testid="loaded-result">{chart.result.marker}</div>
    <button type="button" onClick={() => onOpenAi()}>研判此盘</button>
  </> };
});
vi.mock("../src/direction/AstroDirectBoard", () => {
  loads.direction++;
  return { AstroDirectBoard: () => <div data-testid="loaded-direction">星运工作台</div> };
});
vi.mock("../src/renderers/AuxiliaryChartBoard", () => {
  loads.auxiliary++;
  return { AuxiliaryChartBoard: () => null };
});
vi.mock("../src/renderers/acg/AcgPanel", () => {
  loads.acg++;
  return { AcgPanel: () => null };
});
vi.mock("../src/renderers/auxiliary/AuxiliaryDicePanel", () => {
  loads.dice++;
  return { AuxiliaryDicePanel: () => null };
});
vi.mock("../src/renderers/ShuSuanBoard", () => {
  loads.shusuan++;
  return { ShuSuanBoard: () => null };
});
vi.mock("../src/renderers/JinKouBoard", () => {
  divinationLoads.jinkou++;
  return { JinKouBoard: () => null };
});
vi.mock("../src/renderers/mundane/WangJiBoard", () => {
  divinationLoads.wangji++;
  return { WangJiBoard: () => null };
});
vi.mock("../src/aiModelService", async (original) => ({
  ...await original<typeof import("../src/aiModelService")>(),
  streamChatCompletion: vi.fn(),
}));

beforeAll(prepareAiWorkspace, 120_000);
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.mocked(streamChatCompletion).mockReset();
  history.replaceState(null, "", "/#home");
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
    if (url.endsWith("/calculate")) return Response.json({ ...JSON.parse(String(init?.body)),
      result: { marker: "新盘结果" }, coreVersion: "test", calculatedAt: "2026-11-05T00:00:00Z" });
    return Response.json([]);
  });
});
afterEach(() => vi.unstubAllGlobals());

function navigate(label: string) {
  const nav = screen.getByRole("navigation", { name: "主导航" });
  fireEvent.click(within(nav).getByRole("button", { name: label }));
}

function openLocation(hash: string) {
  act(() => {
    history.pushState(null, "", hash);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}

function setViewport(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => {
    const boundary = /(min|max)-width: (\d+)px/.exec(query);
    const matches = boundary ? (boundary[1] === "min" ? width >= Number(boundary[2]) : width <= Number(boundary[2])) : false;
    return { media: query, matches, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  });
}

it.each([1366, 390])("在 %ipx 主导航间切换时保留搜索、问策草稿、个人中心页签和历典地址", async (width) => {
  setViewport(width);
  render(<App />);

  navigate("万象");
  const search = await screen.findByRole("searchbox", { name: "搜索排盘技法" });
  fireEvent.change(search, { target: { value: "四柱" } });

  navigate("问策");
  const draft = await screen.findByRole("textbox", { name: "输入研判问题" });
  fireEvent.change(draft, { target: { value: "下次继续编辑的问题" } });

  openLocation("#lidian/xuanshi");
  expect(await screen.findByRole("heading", { name: "历典栏目" })).toBeVisible();
  expect(screen.queryByRole("textbox", { name: "输入研判问题" })).toBeNull();

  navigate("我的");
  fireEvent.click(await screen.findByRole("tab", { name: "设置" }));
  navigate("万象");
  expect(await screen.findByRole("searchbox", { name: "搜索排盘技法" })).toHaveValue("四柱");
  expect(within(screen.getByRole("region", { name: "技法库" })).getByRole("button", { name: "八字" })).toBeVisible();
  navigate("问策");
  expect(await screen.findByRole("textbox", { name: "输入研判问题" })).toHaveValue("下次继续编辑的问题");
  navigate("我的");
  expect(await screen.findByRole("tab", { name: "设置", selected: true })).toBeVisible();
  navigate("历典");
  expect(location.hash).toBe("#lidian/xuanshi");
});

it.each([1366, 390])("在 %ipx 按两页主导航分工，支持章节跳转并保留万象搜索", async (width) => {
  setViewport(width);
  render(<App />);

  expect(screen.queryByRole("heading", { name: "以星为镜，知时而行。" })).toBeNull();
  expect(screen.getByRole("region", { name: "个人档案" })).toBeVisible();
  expect(within(screen.getByRole("main")).queryByRole("button", { name: "打开万象" })).toBeNull();
  navigate("万象");
  const directory = await screen.findByRole("region", { name: "技法库" });
  const directoryHeading = within(directory).getByRole("heading", { name: "技法库", level: 2 });
  expect(location.hash).toBe("#techniques");
  const seasonal = screen.getByRole("region", { name: "以星为镜，知时而行。" });
  expect(seasonal).toBeVisible();
  expect(within(seasonal).queryByRole("button", { name: /切换档案|进入排盘工作台|新排盘/ })).toBeNull();
  const featured = screen.getByRole("region", { name: "常用技法" });
  expect(within(featured).getAllByRole("button")).toHaveLength(8);
  if (width < 1024) {
    const almanac = screen.getByRole("region", { name: "历典博物" });
    expect(within(almanac).getByRole("button", { name: "节气通书" })).toBeVisible();
    expect(within(seasonal).queryByRole("button", { name: "通书" })).toBeNull();
    expect(within(featured).queryByRole("button", { name: "遁甲" })).toBeNull();
  } else {
    expect(screen.getByRole("region", { name: "今日历象" })).toBeVisible();
    expect(screen.getByRole("button", { name: "打开 AI 导师" })).toBeVisible();
    fireEvent.click(within(featured).getByRole("button", { name: "浏览辅盘子技法" }));
    expect(location.hash).toBe("#techniques");
    expect(directoryHeading).toHaveFocus();
    expect(within(directory).getByRole("searchbox")).toHaveValue("辅盘");
    expect(within(within(directory).getByRole("group", { name: "辅盘子技法" })).getAllByRole("button")).toHaveLength(14);
  }
  fireEvent.click(screen.getByRole("button", { name: "浏览全部技法" }));
  expect(directoryHeading).toHaveFocus();
  expect(location.hash).toBe("#techniques");
  expect(screen.queryByRole("region", { name: "我的常用" })).toBeNull();
  const chapter = within(directory).getByRole("button", { name: /命盘与推运/ });
  fireEvent.click(chapter);
  expect(chapter).toHaveAttribute("aria-current", "location");
  expect(within(directory).getByRole("heading", { name: "命盘与推运", level: 3 })).toHaveFocus();
  fireEvent.change(within(directory).getByRole("searchbox"), { target: { value: "八字" } });

  navigate("观象");
  expect(screen.getByRole("region", { name: "我的常用" })).toBeVisible();
  expect(screen.queryByRole("searchbox", { name: "搜索排盘技法" })).toBeNull();
  navigate("万象");
  const returned = await screen.findByRole("region", { name: "技法库" });
  expect(within(returned).getByRole("searchbox")).toHaveValue("八字");
  expect(within(returned).getByRole("button", { name: "八字" })).toBeVisible();
});

it("离开问策时正在生成的回复可以完成，返回后显示完整对话", async () => {
  let finish!: (text: string) => void;
  const reply = new Promise<string>((resolve) => { finish = resolve; });
  const stream = vi.mocked(streamChatCompletion).mockReturnValueOnce(reply);
  render(<App />);

  navigate("问策");
  fireEvent.change(await screen.findByRole("textbox", { name: "输入研判问题" }), { target: { value: "正在研判的问题" } });
  fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() => expect(stream).toHaveBeenCalledTimes(1));
  const signal = stream.mock.calls[0][0].signal;

  navigate("历典");
  expect(signal?.aborted).toBe(false);
  await act(async () => { finish("切页后生成的回答"); });
  navigate("问策");
  expect(await screen.findByText("切页后生成的回答")).toBeVisible();
  expect(stream).toHaveBeenCalledTimes(1);
});

it("历史导航离开问策时隐藏对话抽屉，返回时恢复", async () => {
  render(<App />);
  navigate("问策");
  fireEvent.click(await screen.findByRole("button", { name: "打开对话历史" }));
  expect(await screen.findByRole("dialog", { name: "对话历史" })).toBeVisible();

  openLocation("#lidian");
  expect(screen.queryByRole("dialog", { name: "对话历史" })).toBeNull();
  expect(await screen.findByRole("heading", { name: "历典栏目" })).toBeVisible();
  openLocation("#ai");
  expect(await screen.findByRole("dialog", { name: "对话历史" })).toBeVisible();
});

it("再次打开已访问的问策时，仍可使用排盘传入的预设提问", async () => {
  const stream = vi.mocked(streamChatCompletion).mockResolvedValueOnce("预设问题的回答");
  render(<App />);
  navigate("问策");
  await screen.findByRole("textbox", { name: "输入研判问题" });
  navigate("历典");
  localStorage.setItem("horosa-pending-ai-prompt", "请解读当前命盘");

  navigate("问策");
  expect(await screen.findByText("预设问题的回答")).toBeVisible();
  expect(stream).toHaveBeenCalledTimes(1);
  expect(stream.mock.calls[0][0].messages).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: "user", content: "请解读当前命盘" }),
  ]));
  expect(localStorage.getItem("horosa-pending-ai-prompt")).toBeNull();
});

it("首页和输入页不加载结果或星运，进入对应工作台时才加载", async () => {
  render(<App />);
  expect(await screen.findByRole("button", { name: "新排盘" })).toBeVisible();
  expect(loads).toEqual({ result: 0, direction: 0, auxiliary: 0, acg: 0, dice: 0, shusuan: 0 });

  act(() => {
    history.pushState(null, "", "/#chart/input/auxchart/hellenastro");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(await screen.findByRole("button", { name: "开始排盘" })).toBeVisible();
  expect(loads).toEqual({ result: 0, direction: 0, auxiliary: 0, acg: 0, dice: 0, shusuan: 0 });

  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  expect(await screen.findByTestId("loaded-result")).toHaveTextContent("新盘结果");
  await waitFor(() => expect(loads).toEqual({ result: 1, direction: 0, auxiliary: 1, acg: 0, dice: 0, shusuan: 0 }));

  act(() => {
    history.pushState(null, "", "/#chart/direction");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(await screen.findByTestId("loaded-direction")).toBeVisible();
  await waitFor(() => expect(loads).toEqual({ result: 1, direction: 1, auxiliary: 1, acg: 0, dice: 0, shusuan: 0 }));
});

it("主导航返回问策保留来源，从排盘发起研判时改用该盘", async () => {
  setViewport(1366);
  render(<App />);
  navigate("问策");
  expect(await screen.findByLabelText("本人命盘")).toHaveValue("");
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "继续通用问答" } });

  openLocation("#chart/input/auxchart/hellenastro");
  fireEvent.click(await screen.findByRole("button", { name: "开始排盘" }));
  await screen.findByTestId("loaded-result");
  const resultState = history.state;
  const resultHash = location.hash;
  navigate("问策");
  expect(await screen.findByLabelText("本人命盘")).toHaveValue("");

  act(() => {
    history.pushState(resultState, "", resultHash);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  fireEvent.click(await screen.findByRole("button", { name: "研判此盘" }));
  expect(await screen.findByLabelText("本人命盘")).toHaveValue("current");
  expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveValue("继续通用问答");
});

it("万象的遁甲此刻起局按当前档案时区取时间", async () => {
  const requests = vi.spyOn(globalThis, "fetch");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-19T18:07:32Z"));
  try {
    render(<App />);
    navigate("万象");
    fireEvent.click(await screen.findByRole("button", { name: "遁甲 · 此刻起局" }));
    await waitFor(() => expect(requests.mock.calls
      .filter(([input, init]) => String(input).endsWith("/predict/native") && init?.body)
      .map(([, init]) => JSON.parse(String(init?.body)))
    ).toContainEqual(expect.objectContaining({
      endpoint: "nongli/time",
      params: expect.objectContaining({ date: "2026-11-20", time: "02:07:32", zone: "+08:00" }),
    })));
  } finally {
    vi.useRealTimers();
    requests.mockRestore();
  }
});

it("从万象打开占星地图时，辅盘和地图组件在排盘返回前一起加载", async () => {
  const originalFetch = globalThis.fetch;
  let complete!: (response: Response) => void;
  const calculation = new Promise<Response>(resolve => { complete = resolve; });
  const cast = vi.fn(() => calculation);
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).endsWith("/pc/operations") ? cast() : originalFetch(input, init));
  render(<App />);
  navigate("万象");
  const tools = await screen.findByRole("group", { name: "辅盘子技法" });
  expect([loads.acg, loads.dice]).toEqual([0, 0]);

  fireEvent.click(within(tools).getByRole("button", { name: "占星地图" }));
  try {
    await waitFor(() => expect(cast).toHaveBeenCalledTimes(1));
    await waitFor(() => expect([loads.auxiliary, loads.acg, loads.dice]).toEqual([1, 1, 0]));
  } finally {
    await act(async () => complete(Response.json({
      response: { ResultCode: 0, Result: { midpoints: [], marker: "地图宿主" } },
      coreVersion: "test",
      receivedAt: "2026-11-05T00:00:00Z",
    })));
  }
  expect(await screen.findByTestId("loaded-result")).toHaveTextContent("地图宿主");

  openLocation("#techniques");
  const returnedTools = await screen.findByRole("group", { name: "辅盘子技法" });
  fireEvent.click(within(returnedTools).getByRole("button", { name: "骰子" }));
  await waitFor(() => expect([loads.auxiliary, loads.acg, loads.dice]).toEqual([1, 1, 1]));
});

it("从万象打开数算子技法时，在结果返回前加载共用工作台", async () => {
  const originalFetch = globalThis.fetch;
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  const cast = vi.fn(() => waiting);
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith("/charts/calculate") && JSON.parse(String(init?.body)).kind === "shaozi") {
      await cast();
    }
    return originalFetch(input, init);
  });
  render(<App />);
  navigate("万象");
  const techniques = await screen.findByRole("group", { name: "数算子技法" });
  expect(loads.shusuan).toBe(0);
  fireEvent.click(within(techniques).getByRole("button", { name: "邵子神数" }));

  try {
    await waitFor(() => expect(cast).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(loads.shusuan).toBe(1));
  } finally {
    await act(async () => release());
  }
  expect(await screen.findByTestId("loaded-result")).toHaveTextContent("新盘结果");
});

it("从万象打开金口诀时，在起课结果返回前只加载所选易卜工作台", async () => {
  const originalFetch = globalThis.fetch;
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  const cast = vi.fn((_body: unknown) => waiting);
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith("/charts/calculate")) {
      const body = JSON.parse(String(init?.body));
      if (body.kind === "jinkou") await cast(body);
    }
    return originalFetch(input, init);
  });
  render(<App />);
  navigate("万象");
  const techniques = await screen.findByRole("region", { name: "技法库" });
  expect(divinationLoads).toEqual({ jinkou: 0, wangji: 0 });
  fireEvent.click(within(techniques).getByRole("button", { name: "金口诀" }));

  try {
    await waitFor(() => expect(cast).toHaveBeenCalledTimes(1));
    expect(cast).toHaveBeenCalledWith(expect.objectContaining({
      params: expect.objectContaining({ options: expect.objectContaining({ difen: "auto" }) }),
    }));
    await waitFor(() => expect(divinationLoads).toEqual({ jinkou: 1, wangji: 0 }));
  } finally {
    await act(async () => release());
  }
  expect(await screen.findByTestId("loaded-result")).toHaveTextContent("新盘结果");
});
