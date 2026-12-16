import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LingQiJingBoard } from "../src/renderers/lingqi/LingQiJingBoard";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: vi.fn(),
  calculateChartNative: vi.fn().mockResolvedValue({ result: { liureng: {} } }),
}));

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {} unobserve() {} disconnect() {}
  } as unknown as typeof ResizeObserver;
});
beforeEach(() => {
  vi.mocked(invokeUniversalBackendRpc).mockReset();
  localStorage.removeItem("horosa.lingqi.settings.v1");
});
afterEach(() => {
  localStorage.removeItem("horosa.lingqi.settings.v1");
  vi.unstubAllGlobals();
});

const reading = {
  source: "Original StarQue Lingqi Jing public-domain 125-reading corpus",
  seed: "123", counts: [2, 2, 1],
  faces: [[false, true, true, false], [false, false, true, true], [true, false, false, false]],
  index: 21, name: "戒貪", pattern: "上2中2下1", xiang: "神耗", attr: "二陰反位震雷正東",
  yaoci: "真实繇辞", yanzhu: "颜注原文", hezhu: "何注原文", chenjie: "", liuzhu: "", keduan: "真实课断", duanshi: "真实断诗",
};
const chart = {
  kind: "lingqijing", name: "合成盘", id: "lingqi-test", coreVersion: "test", calculatedAt: "2026-01-01",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
  result: { available: false, waitingForCast: true },
};

describe("灵棋经参考工作台", () => {
  it("跨新盘保留显示偏好，手动种子和棋面不进入全局设置", () => {
    const first = render(<LingQiJingBoard chart={chart} />);
    fireEvent.click(screen.getByRole("radio", { name: "时间" }));
    fireEvent.click(screen.getByRole("radio", { name: "四库原文" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "颜注" }));
    fireEvent.click(screen.getByRole("combobox", { name: "问类" }));
    const career = screen.getByRole("option", { name: "仕途" });
    fireEvent.pointerDown(career, { pointerType: "mouse" });
    fireEvent.click(career);
    expect(screen.getByRole("combobox", { name: "问类" })).toHaveTextContent("仕途");
    fireEvent.click(screen.getByRole("radio", { name: "手动" }));
    fireEvent.change(screen.getByLabelText("手动种子"), { target: { value: "private seed" } });
    first.unmount();

    render(<LingQiJingBoard chart={{ ...chart, params: { ...chart.params, date: "1990-01-02" } }} />);
    expect(screen.getByRole("radio", { name: "时间" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "四库原文" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "颜注" })).not.toBeChecked();
    expect(screen.getByRole("combobox", { name: "问类" })).toHaveTextContent("仕途");
    expect(screen.queryByLabelText("手动种子")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("尚未起卦");
    const stored = localStorage.getItem("horosa.lingqi.settings.v1") || "";
    expect(stored).not.toContain("private seed");
    expect(stored).not.toMatch(/manualSeed|manualMode|counts|faces/);
  });

  it("事盘口径优先且载入不会污染全局偏好", () => {
    const first = render(<LingQiJingBoard chart={chart} />);
    fireEvent.click(screen.getByRole("radio", { name: "时间" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "何注" }));
    first.unmount();
    const saved = { ...reading, lingqiWorkspace: { seedMode: "manual", manualSeed: "saved seed", textMode: "original",
      visible: { yan: false, he: true, chen: true, liu: true, ke: true, shi: true }, category: "wealth" } };
    const loaded = render(<LingQiJingBoard chart={{ ...chart, result: saved }} />);
    expect(screen.getByRole("radio", { name: "手动" })).toBeChecked();
    expect(screen.getByLabelText("手动种子")).toHaveValue("saved seed");
    expect(screen.getByRole("radio", { name: "四库原文" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "颜注" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "何注" })).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "陈解" }));
    loaded.unmount();
    render(<LingQiJingBoard chart={{ ...chart, params: { ...chart.params, date: "1990-01-02" } }} />);
    expect(screen.getByRole("radio", { name: "时间" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "简体" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "颜注" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "何注" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "陈解" })).not.toBeChecked();
  });

  it("旧版事盘中缺失的偏好使用出厂值", () => {
    const first = render(<LingQiJingBoard chart={chart} />);
    fireEvent.click(screen.getByRole("radio", { name: "时间" }));
    fireEvent.click(screen.getByRole("radio", { name: "四库原文" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "何注" }));
    first.unmount();
    const saved = { ...reading, lingqiWorkspace: { visible: { yan: false } } };
    const loaded = render(<LingQiJingBoard chart={{ ...chart, result: saved }} />);
    expect(screen.getByRole("radio", { name: "随机" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "简体" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "颜注" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "何注" })).toBeChecked();
    loaded.unmount();
    render(<LingQiJingBoard chart={{ ...chart, result: reading }} />);
    expect(screen.getByRole("radio", { name: "随机" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "简体" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "何注" })).toBeChecked();
  });

  it("读取参考端旧版全局设置并在修改时迁移", () => {
    localStorage.setItem("horosa.lingqi.settings.v1", JSON.stringify({
      seedMode: "time_seed", display: "orig", category: "career", zhuVisible: { yan: false },
    }));
    const first = render(<LingQiJingBoard chart={chart} />);
    expect(screen.getByRole("radio", { name: "时间" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "四库原文" })).toBeChecked();
    expect(screen.getByRole("combobox", { name: "问类" })).toHaveTextContent("仕途");
    expect(screen.getByRole("checkbox", { name: "颜注" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "何注" }));
    first.unmount();
    render(<LingQiJingBoard chart={{ ...chart, params: { ...chart.params, date: "1990-01-02" } }} />);
    expect(screen.getByRole("radio", { name: "时间" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "四库原文" })).toBeChecked();
    expect(screen.getByRole("combobox", { name: "问类" })).toHaveTextContent("仕途");
    expect(screen.getByRole("checkbox", { name: "颜注" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "何注" })).not.toBeChecked();
  });

  it("简体按问类高亮注文，原文保留完整文本并取消高亮", () => {
    const saved = { ...reading, hezhu: "仕宦髙遷", lingqiWorkspace: { category: "career", textMode: "simplified" } };
    const { container } = render(<LingQiJingBoard chart={{ ...chart, result: saved }} />);
    fireEvent.click(screen.getByRole("tab", { name: "注解" }));
    const marks = Array.from(container.querySelectorAll("mark"));
    expect(marks.map(mark => mark.textContent)).toEqual(["仕", "高迁"]);
    expect(marks.map(mark => [mark.getAttribute("data-hant-word"), mark.getAttribute("data-hant-idx")]))
      .toEqual([["仕宦高迁", "0"], ["仕宦高迁", "2"]]);
    fireEvent.click(screen.getByRole("radio", { name: "四库原文" }));
    expect(container.querySelectorAll("mark")).toHaveLength(0);
    expect(screen.getByText("仕宦髙遷")).toBeVisible();
  });

  it("繇辞页显示断诗与又曰，断诗开关关闭时给出提示", () => {
    const saved = { ...reading, shiEx: "第二首诗", lingqiWorkspace: {} };
    render(<LingQiJingBoard chart={{ ...chart, result: saved }} />);
    fireEvent.click(screen.getByRole("tab", { name: "繇辞" }));
    expect(screen.getByText("真实断诗")).toBeVisible();
    expect(screen.getByText("第二首诗")).toBeVisible();
    fireEvent.click(screen.getByRole("checkbox", { name: "断诗" }));
    expect(screen.queryByText("真实断诗")).toBeNull();
    expect(screen.getByText("断诗显示已在参数中关闭。")).toBeVisible();
  });

  it("接受文本种子，冻结真实棋面并把问事与时地交给保存流程", async () => {
    const changed = vi.fn();
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({ ResultCode: 0, Result: reading });
    render(<LingQiJingBoard chart={chart} onWorkspaceChange={changed} />);
    expect(screen.getByRole("tab", { name: "仪轨" })).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: "手动" }));
    fireEvent.change(screen.getByLabelText("手动种子"), { target: { value: "123" } });
    fireEvent.change(screen.getByLabelText("所问之事"), { target: { value: "测试事项" } });
    fireEvent.click(screen.getByRole("button", { name: "掷 棋 起 卦" }));
    await waitFor(() => expect(screen.getAllByText("戒贪卦")[0]).toBeVisible());
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("lingqijing/pan", expect.objectContaining({ seed: "123", date: "1990-01-01" }));
    await waitFor(() => expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({
      result: expect.objectContaining({ counts: [2, 2, 1], faces: reading.faces,
        lingqiWorkspace: expect.objectContaining({ question: "测试事项", manualSeed: "123" }) }),
    })));
    fireEvent.click(screen.getByRole("button", { name: "锁定复现" }));
    expect(screen.getByLabelText("手动种子")).toHaveValue("123");
  });

  it("重开已保存盘时恢复棋面、问事和种子，不重新掷棋", async () => {
    const restored = { ...reading, lingqiWorkspace: { moment: chart.params, seedMode: "manual", manualSeed: "123", lastSeed: "123",
      textMode: "simplified", activeTab: "overview", question: "保存的问事", category: "career" } };
    render(<LingQiJingBoard chart={{ ...chart, result: restored }} />);
    expect(screen.getByLabelText("手动种子")).toHaveValue("123");
    expect(screen.getByLabelText("所问之事")).toHaveValue("保存的问事");
    expect(screen.getByRole("button", { name: "上位第2枚 · 字面朝上" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "中位第1枚 · 覆" })).toBeDisabled();
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it("卦辞页签双向关联面板，键盘切换保留已保存的棋盘", async () => {
    const restored = { ...reading, lingqiWorkspace: { moment: chart.params, seedMode: "manual", manualSeed: "123", lastSeed: "123",
      textMode: "simplified", activeTab: "overview", question: "保存的问事", category: "career" } };
    render(<LingQiJingBoard chart={{ ...chart, result: restored }} />);
    const list = screen.getByRole("tablist", { name: "灵棋经卦辞" });
    const tabs = within(list).getAllByRole("tab");
    expect(tabs).toHaveLength(5);
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute("aria-controls") || "");
      expect(panel).toHaveAttribute("role", "tabpanel");
      expect(panel).toHaveAttribute("aria-labelledby", tab.id);
      if (tab.getAttribute("aria-selected") === "true") expect(panel).not.toHaveAttribute("hidden");
      else expect(panel).toHaveAttribute("hidden");
    }
    const overview = within(list).getByRole("tab", { name: "概览" });
    const yaoci = within(list).getByRole("tab", { name: "繇辞" });
    overview.focus();
    fireEvent.keyDown(overview, { key: "ArrowRight" });
    await waitFor(() => expect(yaoci).toHaveAttribute("aria-selected", "true"));
    expect(yaoci).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: "繇辞" })).toHaveTextContent("真实繇辞");
    expect(screen.getByLabelText("所问之事")).toHaveValue("保存的问事");
    expect(screen.getByRole("button", { name: "上位第2枚 · 字面朝上" })).toBeDisabled();
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it("快速调整手摆棋数时只接受最后一次回包", async () => {
    const faces = (n: number) => [[0,1,2,3].map(i => i < n), [false,false,false,false], [false,false,false,false]];
    const response = (n: number) => ({ ResultCode: 0, Result: { ...reading, seed: undefined, counts: [n,0,0], faces: faces(n) } });
    let first!: (value: any) => void, second!: (value: any) => void;
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce(response(0))
      .mockImplementationOnce(() => new Promise(resolve => { first = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { second = resolve; }));
    const changed = vi.fn();
    render(<LingQiJingBoard chart={chart} onWorkspaceChange={changed} />);
    fireEvent.click(screen.getByRole("switch", { name: "手动摆棋" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "上位第1枚 · 覆" })).toBeEnabled());
    fireEvent.change(screen.getByLabelText("上棋数"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("上棋数"), { target: { value: "2" } });
    expect(changed).toHaveBeenLastCalledWith(null);
    await act(async () => second(response(2)));
    await waitFor(() => expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ result: expect.objectContaining({ counts: [2,0,0] }) })));
    await act(async () => first(response(1)));
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ result: expect.objectContaining({ counts: [2,0,0] }) }));
  });

  it("手机棋盘可直接起卦，参数与卦辞抽屉保留状态并支持手动摆棋", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (_path, input: any = {}) => {
      if (!input.faces) return { ResultCode: 0, Result: reading };
      return { ResultCode: 0, Result: { ...reading, seed: undefined, faces: input.faces, counts: input.counts } };
    });
    render(<LingQiJingBoard chart={chart} />);
    expect(screen.getByRole("main", { name: "灵棋盘" })).toBeVisible();
    expect(screen.queryByRole("complementary", { name: "灵棋经设置" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "灵棋经参数" }));
    let settings = screen.getByRole("dialog", { name: "灵棋经参数" });
    fireEvent.click(within(settings).getByRole("radio", { name: "手动" }));
    fireEvent.change(within(settings).getByLabelText("手动种子"), { target: { value: "123" } });
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "掷棋起卦" }));
    await waitFor(() => expect(screen.getByRole("main", { name: "灵棋盘" })).toHaveTextContent("戒贪卦"));
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("lingqijing/pan", expect.objectContaining({ seed: "123" }));

    fireEvent.click(screen.getByRole("button", { name: "灵棋经判读" }));
    let details = screen.getByRole("dialog", { name: "灵棋经判读" });
    expect(within(details).getByRole("button", { name: "复制结论" })).toBeEnabled();
    fireEvent.click(within(details).getByRole("tab", { name: "繇辞" }));
    expect(within(details).getByText("真实繇辞")).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "灵棋经判读" }));
    details = screen.getByRole("dialog", { name: "灵棋经判读" });
    expect(within(details).getByRole("tab", { name: "繇辞" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));

    fireEvent.click(screen.getByRole("button", { name: "灵棋经参数" }));
    settings = screen.getByRole("dialog", { name: "灵棋经参数" });
    expect(within(settings).getByLabelText("手动种子")).toHaveValue("123");
    fireEvent.click(within(settings).getByRole("switch", { name: "手动摆棋" }));
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    expect(screen.getByRole("button", { name: "掷棋起卦" })).toBeDisabled();
    const coin = screen.getByRole("button", { name: "上位第1枚 · 覆" });
    expect(coin).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(coin);
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith("lingqijing/pan", expect.objectContaining({ counts: [3, 2, 1] })));
    await waitFor(() => expect(screen.getByRole("button", { name: "上位第1枚 · 字面朝上" })).toHaveAttribute("aria-pressed", "true"));
  });
});
