import { openAiHistory, openAiSettingsTab, closeAiSettings } from "./helpers/aiWorkspaceNavigation";
import { beforeEach, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { getChatSessions, saveChatSessions } from "../src/aiModelService";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it("在 AI 工作区内打开历史对话或新建对话，不丢失本机记录", async () => {
  saveChatSessions([
    { id: "saved", title: "已保存的对话", createdAt: 1, updatedAt: 1,
      messages: [{ id: "answer", role: "assistant", content: "已保存的回答", createdAt: 1 }] },
  ]);
  render(<AIPanel session={null} currentChart={null} />);

  await openAiHistory();
  const history = screen.getByRole("navigation", { name: "本机对话历史" });
  fireEvent.click(within(history).getByRole("button", { name: "已保存的对话" }));
  expect(screen.queryByRole("dialog", { name: "对话历史" })).toBeNull();
  expect(screen.getByRole("textbox", { name: "输入研判问题" })).toBeVisible();
  expect(await screen.findByText("已保存的回答")).toBeVisible();

  await openAiHistory();
  fireEvent.click(within(screen.getByRole("navigation", { name: "本机对话历史" })).getByRole("button", { name: "新对话" }));
  expect(screen.queryByRole("dialog", { name: "对话历史" })).toBeNull();
  expect(screen.getByRole("textbox", { name: "输入研判问题" })).toBeVisible();
  expect(screen.queryByText("已保存的回答")).toBeNull();
  expect(getChatSessions().map(item => item.id)).toEqual(["saved"]);
});

it("切换工作区和模型设置时保留分析问题草稿", async () => {
  render(<AIPanel session={null} currentChart={null} />);
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "我的问题草稿" } });
  await openAiSettingsTab("模型与接口");
  expect(screen.getByRole("radio", { name: /自定义 API/ })).toBeVisible();
  await closeAiSettings();
  expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveValue("我的问题草稿");
});
