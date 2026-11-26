import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { saveChatSessions, setStoredAiMode, streamChatCompletion, upsertChatSession } from "../src/aiModelService";
import { DEFAULT_ADVANCED_SETTINGS, saveAdvancedSettings } from "../src/ai/aiWorkspaceStore";

vi.mock("../src/aiModelService", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/aiModelService")>(),
  streamChatCompletion: vi.fn(async () => "摘要结果"),
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(streamChatCompletion).mockClear();
});

it("达到阈值只提醒，主动压缩时保留输入草稿", async () => {
  setStoredAiMode("custom");
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, historyMode: "all", compactReminderTokens: 2000 });
  upsertChatSession({ id: "compact-example", title: "测试会话", createdAt: 1, updatedAt: 1,
    messages: Array.from({ length: 4 }, (_, i) => ({ id: `m${i}`, role: i % 2 ? "assistant" : "user",
      content: "甲".repeat(1800), createdAt: i + 1 })) });
  render(<AIPanel session={null} />);
  const action = await screen.findByRole("button", { name: "压缩当前对话" });
  expect(streamChatCompletion).not.toHaveBeenCalled();
  const input = screen.getByRole("textbox", { name: "输入研判问题" });
  fireEvent.change(input, { target: { value: "尚未发送的草稿" } });
  fireEvent.click(action);
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByRole("button", { name: "压缩当前对话" })).toBeNull());
  expect(input).toHaveValue("尚未发送的草稿");
});

it("默认不提醒，关闭提醒只影响当前会话", async () => {
  const messages = Array.from({ length: 4 }, (_, i) => ({ id: `m${i}`, role: i % 2 ? "assistant" as const : "user" as const,
    content: "乙".repeat(1800), createdAt: i + 1 }));
  saveChatSessions([
    { id: "one", title: "第一段", createdAt: 1, updatedAt: 2, messages },
    { id: "two", title: "第二段", createdAt: 1, updatedAt: 1, messages },
  ]);
  const first = render(<AIPanel session={null} />);
  expect(screen.queryByRole("button", { name: "压缩当前对话" })).toBeNull();
  first.unmount();
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, historyMode: "all", compactReminderTokens: 2000 });
  render(<AIPanel session={null} />);
  fireEvent.click(await screen.findByRole("button", { name: "关闭压缩提醒" }));
  expect(screen.queryByRole("button", { name: "压缩当前对话" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "打开对话历史" }));
  const history = await screen.findByRole("dialog", { name: "对话历史" });
  fireEvent.click(within(history).getByRole("button", { name: "第二段" }));
  expect(await screen.findByRole("button", { name: "压缩当前对话" })).toBeDisabled();
  expect(streamChatCompletion).not.toHaveBeenCalled();
});
