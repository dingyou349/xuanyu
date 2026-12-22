import { closeAiTechniqueDetails, openAiTechniqueDetails } from "./helpers/aiWorkspaceNavigation";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AIPanel } from "../src/AIPanel";
import { saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from "../src/aiModelService";
import { sourceSignature } from "../src/ai/sourceIdentity";

const { getLocal, listLocal } = vi.hoisted(() => ({ getLocal: vi.fn(), listLocal: vi.fn() }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { getLocal, listLocal } }));
vi.mock("../src/aiModelService", async (original) => ({ ...await original<typeof import("../src/aiModelService")>(), streamChatCompletion: vi.fn(async () => "双盘回答") }));

describe("v3.12 双盘实际发送", () => {
  it("星运来源 AI 锁定当前盘，普通 AI 的双盘选择不受影响", async () => {
    localStorage.clear();
    listLocal.mockResolvedValue([{ id: "old", name: "旧盘", recordType: "chart", chart: { kind: "astrology" } }]);
    const chart = { kind: "astrology", name: "当前星运盘", calculationId: "now", params: { date: "1990-05-18", time: "10:00:00" }, result: { objects: [] } };
    render(<AIPanel session={null} currentChart={chart as any} requiredSourceSignature={sourceSignature(chart)} />);
    const sheet = await openAiTechniqueDetails(false, "source");
    await within(within(sheet).getByLabelText("本人命盘")).findByRole("option", { name: /旧盘/ });
    expect(within(sheet).getByLabelText("本人命盘")).toBeDisabled();
    expect(within(sheet).getByLabelText("合盘对方")).toBeDisabled();
    expect(within(sheet).getByText(/使用当前星运盘/)).toBeInTheDocument();
  });

  it("加载对方完整存档后预览和请求一致，卸载对方回到单盘", async () => {
    localStorage.clear();
    setStoredAiMode("custom");
    saveStoredCustomConfig({ providerPreset: "custom", endpoint: "https://example.test/v1", apiKey: "sk-test", model: "test", temperature: 0.7, maxTokens: 2048 });
    const self = { id: "self", kind: "astrology", name: "张三", params: { date: "1990-05-18", time: "10:00:00" }, result: { objects: { Sun: { sign: "Aries", lon: 10 } } } };
    const partner = { ...self, id: "other", name: "李四", params: { date: "1992-03-07", time: "08:30:00" }, result: { objects: { Moon: { sign: "Taurus", lon: 35 } } } };
    listLocal.mockResolvedValue([{ id: "other", name: "李四", recordType: "chart", chart: { kind: "astrology" } }]);
    getLocal.mockResolvedValue({ id: "other", name: "李四", recordType: "chart", chart: partner });
    render(<AIPanel session={null} currentChart={self as any} />);
    const sheet = await openAiTechniqueDetails(false, "source");
    await within(within(sheet).getByLabelText("合盘对方")).findByRole("option", { name: /本机.*李四/ });
    fireEvent.change(within(sheet).getByLabelText("合盘对方"), { target: { value: "local:other" } });
    await waitFor(() => expect(within(sheet).getByText(/对方：/)).toHaveTextContent("李四"));
    await closeAiTechniqueDetails();
    fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "比较我们两人的星盘" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).not.toBeDisabled(), { timeout: 6000 });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalled());
    const messages = vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].messages;
    expect(JSON.stringify(messages)).toContain("本人「张三」与对方「李四」");
    expect(JSON.stringify(messages)).toContain("1992-03-07 08:30:00");
    expect(JSON.stringify(messages)).toContain("不能自动重算");
    expect(JSON.stringify(messages)).not.toContain("金牛座");
    expect(getLocal).toHaveBeenCalledWith("other");
    const sheet2 = await openAiTechniqueDetails(false, "source");
    fireEvent.change(within(sheet2).getByLabelText("合盘对方"), { target: { value: "" } });
    await waitFor(() => expect(within(sheet2).queryByText(/对方：/)).toBeNull());
  });
});
