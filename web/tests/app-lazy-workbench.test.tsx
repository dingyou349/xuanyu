import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App";
import { loadCustomApiProfiles, saveCustomApiProfiles, setStoredAiMode, streamChatCompletion } from "../src/aiModelService";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";
import { prepareAiWorkspace } from "./helpers/prepare-ai-workspace";

const loads = vi.hoisted(() => ({ result: 0, direction: 0, auxiliary: 0, acg: 0, dice: 0, shusuan: 0 }));
const divinationLoads = vi.hoisted(() => ({ jinkou: 0, wangji: 0 }));
vi.mock("../src/ResultPanel", () => {
  loads.result++;
  return { ResultPanel: ({ chart, onOpenAi, referenceDate }: any) => <>
    <div data-testid="loaded-result" data-date={chart?.params?.date} data-reference-date={referenceDate}>{chart?.result?.marker}</div>
    <button type="button" onClick={() => onOpenAi()}>研判此盘</button>
  </> };
});
vi.mock("../src/direction/AstroDirectBoard", () => {
  loads.direction++;
  return { AstroDirectBoard: () => <div data-testid="loaded-direction">星运工作台</div> };
});
vi.mock("../src/renderers/auxiliary/AuxiliaryChartBoard", () => {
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
vi.mock("../src/renderers/shusuan/ShuSuanBoard", () => {
  loads.shusuan++;
  return { ShuSuanBoard: () => null };
});
vi.mock("../src/renderers/jinkou/JinKouBoard", () => {
  divinationLoads.jinkou++;
  return { JinKouBoard: () => null };
});
vi.mock("../src/renderers/divination/WangJiBoard", () => {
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
    if (url.endsWith("/pc/operations") || url.endsWith("/predict/native")) return Response.json({
      response: { ResultCode: 0, Result: { marker: "新盘结果" } },
      result: { marker: "新盘结果" },
      marker: "新盘结果",
      coreVersion: "test",
      receivedAt: "2026-11-05T00:00:00Z",
    });
    return Response.json([]);
  });
});
afterEach(() => vi.unstubAllGlobals());

/**
 * 主导航（顶部空间导航 / 底部灵枢仪器栏）。
 * 手机端 #home 默认停留在「问策」核时会收起底栏，先切到「星台」露出主导航；
 * 在独立 #ai 页若未显示主导航，点顶栏返回按钮回到主壳后再走主导航。
 */
const NAV_ALIAS: Record<string, string> = {
  观象: "问策",
  万象: "排盘",
  问策: "问策",
  排盘: "排盘",
  历典: "历典",
  我的: "档案",
  档案: "档案",
};

function seedCustomAiModel() {
  const current = loadCustomApiProfiles();
  saveCustomApiProfiles(
    {
      version: 2,
      profiles: [
        {
          id: "wb-prov",
          name: "测试模型",
          config: {
            providerPreset: "deepseek",
            endpoint: "https://api.deepseek.com/v1",
            apiKey: "sk-test-wb",
            model: "deepseek-chat",
            temperature: 0.7,
            maxTokens: 4096,
          },
          models: ["deepseek-chat"],
        },
      ],
      selection: { providerId: "wb-prov", modelId: "deepseek-chat" },
    },
    current.snapshot,
  );
  setStoredAiMode("custom");
}

async function navigate(label: string) {
  const target = NAV_ALIAS[label] ?? label;
  const nav = screen.queryByRole("navigation", { name: "主导航" });
  if (!nav || nav.getAttribute("aria-hidden") === "true") {
    const stageTab = screen.queryByRole("tab", { name: "星台" });
    if (stageTab) {
      fireEvent.click(stageTab);
    } else {
      const backBtn = screen.queryByRole("button", { name: "返回" });
      if (backBtn) fireEvent.click(backBtn);
    }
    await waitFor(() => {
      const currentNav = screen.getByRole("navigation", { name: "主导航" });
      expect(currentNav).toBeVisible();
      expect(currentNav.getAttribute("aria-hidden")).not.toBe("true");
    });
  }
  const current = screen.getByRole("navigation", { name: "主导航" });
  fireEvent.click(within(current).getByRole("button", { name: target }));
  if (target === "问策") {
    const oracleTab = screen.queryByRole("tab", { name: "对话" });
    if (oracleTab && oracleTab.getAttribute("aria-selected") !== "true") {
      fireEvent.click(oracleTab);
    }
  }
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

  await navigate("排盘");
  const search = await screen.findByRole("searchbox", { name: "搜索排盘技法" });
  fireEvent.change(search, { target: { value: "四柱" } });

  await navigate("问策");
  const draft = await screen.findByRole("textbox", { name: "输入研判问题" });
  fireEvent.change(draft, { target: { value: "下次继续编辑的问题" } });

  openLocation("#lidian/xuanshi");
  expect(await screen.findByRole("heading", { name: "典藏卷目" })).toBeVisible();
  expect(screen.queryByRole("textbox", { name: "输入研判问题" })).toBeNull();

  await navigate("档案");
  fireEvent.click(await screen.findByRole("tab", { name: "设置" }));
  await navigate("排盘");
  expect(await screen.findByRole("searchbox", { name: "搜索排盘技法" })).toHaveValue("四柱");
  expect(within(screen.getByRole("region", { name: "技法库" })).getByRole("button", { name: "八字" })).toBeVisible();
  await navigate("问策");
  expect(await screen.findByRole("textbox", { name: "输入研判问题" })).toHaveValue("下次继续编辑的问题");
  await navigate("档案");
  expect(await screen.findByRole("tab", { name: "设置", selected: true })).toBeVisible();
  await navigate("历典");
  expect(location.hash).toBe("#lidian/xuanshi");
});

it.each([1366, 390])("在 %ipx 按空间导航分工，支持章节跳转并保留万象搜索", async (width) => {
  setViewport(width);
  render(<App />);

  expect(screen.queryByRole("region", { name: "择象启盘" })).toBeNull();
  expect(screen.getByRole("region", { name: "灵枢智能体工作舱" })).toBeVisible();
  await navigate("排盘");
  const directory = await screen.findByRole("region", { name: "技法库" });
  const directoryHeading = within(directory).getByRole("heading", { name: "技法库", level: 2 });
  expect(location.hash).toBe("#techniques");
  const hub = screen.getByRole("region", { name: "择象启盘" });
  expect(hub.querySelectorAll(".xy-wx-intent-card")).toHaveLength(6);
  expect(within(hub).getByRole("button", { name: "进入智能问策" })).toBeVisible();
  if (width >= 1024) {
    fireEvent.change(within(directory).getByRole("searchbox"), { target: { value: "辅盘" } });
    expect(within(within(directory).getByRole("group", { name: "辅盘子技法" })).getAllByRole("button")).toHaveLength(14);
    fireEvent.click(within(directory).getByRole("button", { name: "清空搜索" }));
  }
  fireEvent.click(screen.getByRole("button", { name: "浏览全部技法" }));
  expect(directoryHeading).toHaveFocus();
  expect(location.hash).toBe("#techniques");
  const chapter = within(directory).getByRole("button", { name: /命盘与推运/ });
  fireEvent.click(chapter);
  expect(chapter).toHaveAttribute("aria-current", "location");
  expect(within(directory).getByRole("heading", { name: "命盘与推运", level: 3 })).toHaveFocus();
  fireEvent.change(within(directory).getByRole("searchbox"), { target: { value: "八字" } });

  await navigate("问策");
  expect(screen.getByRole("region", { name: "灵枢智能体工作舱" })).toBeVisible();
  expect(screen.queryByRole("searchbox", { name: "搜索排盘技法" })).toBeNull();
  await navigate("排盘");
  const returned = await screen.findByRole("region", { name: "技法库" });
  expect(within(returned).getByRole("searchbox")).toHaveValue("八字");
  expect(within(returned).getByRole("button", { name: "八字" })).toBeVisible();
});

it("离开问策时正在生成的回复可以完成，返回后显示完整对话", async () => {
  seedCustomAiModel();
  let finish!: (text: string) => void;
  const reply = new Promise<string>((resolve) => { finish = resolve; });
  const stream = vi.mocked(streamChatCompletion).mockImplementationOnce(async ({ onChunk }) => {
    const text = await reply;
    onChunk?.(text);
    return text;
  });
  render(<App />);

  openLocation("#ai");
  fireEvent.change(await screen.findByRole("textbox", { name: "输入研判问题" }), { target: { value: "正在研判的问题" } });
  fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() => expect(stream).toHaveBeenCalledTimes(1));
  const signal = stream.mock.calls[0][0].signal;

  await navigate("历典");
  expect(signal?.aborted).toBe(false);
  await act(async () => { finish("切页后生成的回答"); });
  openLocation("#ai");
  expect(await screen.findByText("切页后生成的回答")).toBeVisible();
  expect(stream).toHaveBeenCalledTimes(1);
});

it("历史导航离开问策时隐藏对话抽屉，返回时恢复", async () => {
  render(<App />);
  openLocation("#ai");
  fireEvent.click(await screen.findByRole("button", { name: "历史卷宗" }));
  expect(await screen.findByRole("dialog", { name: "对话历史" })).toBeVisible();

  openLocation("#lidian");
  expect(screen.queryByRole("dialog", { name: "对话历史" })).toBeNull();
  expect(await screen.findByRole("heading", { name: "典藏卷目" })).toBeVisible();
  openLocation("#ai");
  expect(await screen.findByRole("dialog", { name: "对话历史" })).toBeVisible();
});

it("再次打开已访问的问策时，仍可使用排盘传入的预设提问", async () => {
  seedCustomAiModel();
  const stream = vi.mocked(streamChatCompletion).mockImplementationOnce(async ({ onChunk }) => {
    onChunk?.("预设问题的回答");
    return "预设问题的回答";
  });
  render(<App />);
  openLocation("#ai");
  await screen.findByRole("textbox", { name: "输入研判问题" });
  await navigate("历典");
  localStorage.setItem("xuanyu-pending-ai-prompt", "请解读当前命盘");

  openLocation("#ai");
  expect(await screen.findByText("预设问题的回答")).toBeVisible();
  expect(stream).toHaveBeenCalledTimes(1);
  expect(stream.mock.calls[0][0].messages).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: "user", content: expect.stringContaining("请解读当前命盘") }),
  ]));
  expect(localStorage.getItem("xuanyu-pending-ai-prompt")).toBeNull();
});

it("首页和输入页不加载星运工作台，进入对应工作台时才加载", async () => {
  render(<App />);
  expect(await screen.findByRole("button", { name: /全景命盘/ })).toBeVisible();
  expect({ ...loads, result: 0 }).toEqual({ result: 0, direction: 0, auxiliary: 0, acg: 0, dice: 0, shusuan: 0 });

  act(() => {
    history.pushState(null, "", "/#chart/input/auxchart/hellenastro");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(await screen.findByRole("button", { name: "开始排盘" })).toBeVisible();
  expect(loads.direction).toBe(0);

  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await waitFor(() =>
    expect(screen.getAllByTestId("loaded-result").some((el) => el.textContent === "新盘结果")).toBe(true),
  );
  await waitFor(() => expect(loads).toEqual({ result: 1, direction: 0, auxiliary: 1, acg: 0, dice: 0, shusuan: 0 }));

  act(() => {
    history.pushState(null, "", "/#chart/direction");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(await screen.findByTestId("loaded-direction")).toBeVisible();
  await waitFor(() => expect(loads).toEqual({ result: 1, direction: 1, auxiliary: 1, acg: 0, dice: 0, shusuan: 0 }));
});

it("主导航返回问策保留草稿与命主档案，从排盘发起研判时可带着盘面进入问策", async () => {
  setViewport(1366);
  render(<App />);
  openLocation("#ai");
  expect(await screen.findByRole("button", { name: "切换或编辑命主档案" })).toBeVisible();
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "继续通用问答" } });

  openLocation("#chart/input/auxchart/hellenastro");
  fireEvent.click(await screen.findByRole("button", { name: "开始排盘" }));
  await screen.findByTestId("loaded-result");
  const resultState = history.state;
  const resultHash = location.hash;
  openLocation("#ai");
  expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveValue("继续通用问答");

  act(() => {
    history.pushState(resultState, "", resultHash);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  fireEvent.click(await screen.findByRole("button", { name: "研判此盘" }));
  expect(await screen.findByRole("textbox", { name: "输入研判问题" })).toBeInTheDocument();
  expect(location.hash).toBe("#ai");
});

it("万象的遁甲此刻起局按当前档案时区取时间", async () => {
  const requests = vi.spyOn(globalThis, "fetch");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-19T18:07:32Z"));
  try {
    render(<App />);
    await navigate("排盘");
    fireEvent.click(await screen.findByRole("button", { name: "奇门起局" }));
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
  await navigate("排盘");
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
  await navigate("排盘");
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
  await navigate("排盘");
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

it("从历典携带直选日期打开老黄历日课，即使档案缺出生时刻和城市名称", async () => {
  const profile = { ...DEFAULT_PROFILES[0], cityName: undefined, date: "", time: "", zone: "" };
  localStorage.setItem("xuanyu.user_profiles", JSON.stringify([profile]));
  render(<App />);
  await navigate("历典");
  fireEvent.change(await screen.findByLabelText("直选日课日期"), { target: { value: "2027-02-07" } });
  fireEvent.click(screen.getByRole("button", { name: "查看该日老黄历" }));
  const result = await screen.findByTestId("loaded-result");
  expect(result).toHaveAttribute("data-date", "2027-02-07");
  expect(location.hash).toBe("#chart/result/calendar/huangli");
});
