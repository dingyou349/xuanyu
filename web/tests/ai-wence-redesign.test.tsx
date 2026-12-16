import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AIPanel } from "../src/AIPanel";
import { getDefaultCustomConfig, setStoredAiMode, streamChatCompletion } from "../src/aiModelService";
import { RESPONSIVE_QUERIES } from "../src/design/breakpoints";
import { closeAiTechniqueDetails, openAiContextPreview, openAiSettingsTab, closeAiSettings, openAiTechniqueDetails } from "./helpers/aiWorkspaceNavigation";

vi.mock("../src/aiModelService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/aiModelService")>();
  return {
    ...actual,
    streamChatCompletion: vi.fn(async () => "模拟问策答复"),
  };
});

const SAMPLE_CHART = {
  id: "wence-test-chart",
  name: "测试命主",
  kind: "astrology",
  params: {
    date: "1994-05-18",
    time: "14:20:00",
    zone: "+08:00",
    latitude: 30.27,
    longitude: 120.15,
    gender: "female",
  },
  coreVersion: "v1",
  result: {
    planets: [
      { name: "Sun", sign: "Taurus", lon: 57.2 },
      { name: "Moon", sign: "Virgo", lon: 161.4 },
    ],
  },
  calculatedAt: "2026-11-28",
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("xuanyu.ai.mode", "custom");
  localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), endpoint: "https://example.test/v1", model: "test-model" }));
  setStoredAiMode("custom");
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === RESPONSIVE_QUERIES.shellDesktop,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  vi.mocked(streamChatCompletion).mockReset().mockResolvedValue("模拟问策答复");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function sendPrompt(question: string) {
  const input = screen.getByRole("textbox", { name: "输入研判问题" });
  fireEvent.change(input, { target: { value: question } });
  const send = await screen.findByRole("button", { name: "发送消息" });
  await waitFor(() => expect(send).toBeEnabled());
  const previousCalls = vi.mocked(streamChatCompletion).mock.calls.length;
  await act(async () => {
    fireEvent.click(send);
  });
  await waitFor(() => {
    expect(vi.mocked(streamChatCompletion).mock.calls.length).toBeGreaterThan(previousCalls);
  });
  return vi.mocked(streamChatCompletion).mock.calls.at(-1)?.[0];
}

describe("问策板块重构：多技法接入与个性化联动", () => {
  it("支持打开技法策略设置并查看实时发送上下文预览", async () => {
    render(<AIPanel currentChart={SAMPLE_CHART as any} />);
    expect(screen.getByText("测试命主")).toBeVisible();

    const dialog = await openAiTechniqueDetails();
    const baziCheckbox = within(dialog).getByRole("checkbox", { name: "八字" });
    expect(baziCheckbox).toBeChecked();
    await closeAiTechniqueDetails();

    const preview = openAiContextPreview();
    expect(preview.textContent).toContain("测试命主");
  });

  it("未设置个人口径时不侵入系统提示词；配置个人口径后持久化并进入真实请求", async () => {
    render(<AIPanel currentChart={SAMPLE_CHART as any} />);
    const previewBefore = openAiContextPreview().textContent || "";
    expect(previewBefore).not.toContain("【用户采用的个人口径】");

    const settings = await openAiSettingsTab("思考与路由");
    const styleInput = within(settings).getByRole("textbox", { name: "个人口径" });
    fireEvent.change(styleInput, { target: { value: "请先给结论再拆解依据，聚焦行动建议" } });
    const enableToggle = within(settings).getByRole("checkbox", { name: "启用个人口径注入" });
    if (!(enableToggle as HTMLInputElement).checked) fireEvent.click(enableToggle);
    fireEvent.click(within(settings).getByRole("button", { name: "保存个人口径" }));
    await closeAiSettings();

    const sent = await sendPrompt("请结合我的命盘给出下一步行动建议");
    expect(sent?.messages[0]?.content).toContain("请先给结论再拆解依据，聚焦行动建议");
  });

  it("问策模式菜单展示通俗说明，不出现无效回答形式按钮", async () => {
    render(<AIPanel currentChart={SAMPLE_CHART as any} />);
    expect(screen.queryByRole("button", { name: /切换回答形式/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "问策模式" }));
    expect(await screen.findByText("直接围绕当前盘面问答")).toBeVisible();
    expect(screen.getByText("按需读取已挂载资料与排盘详情")).toBeVisible();
    expect(screen.getByText("结合老黄历择吉与术数参考")).toBeVisible();
    expect(screen.getByText("检索已存档案与定时任务")).toBeVisible();
  });

  it("移动端窄屏 (<1024px) 可打开技法与排盘设置弹窗并切换挂载技法", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("max-width: 1023px") || query.includes("max-width: 767px"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    render(<AIPanel currentChart={SAMPLE_CHART as any} />);
    const dialog = await openAiTechniqueDetails();
    expect(dialog).toBeVisible();
    const bazi = within(dialog).getByRole("checkbox", { name: "八字" });
    expect(bazi).toBeChecked();
    await closeAiTechniqueDetails();
  });
});
