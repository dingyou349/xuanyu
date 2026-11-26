import { afterEach, beforeEach, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { AiConversationHistory } from "../src/ai/AiConversationHistory";
import { getChatSessions, type ChatSession } from "../src/aiModelService";

const sessions: ChatSession[] = [
  { id: "a", title: "甲的分析", createdAt: 1, updatedAt: 1, messages: [
    { id: "a1", role: "user", content: "问题", createdAt: 1, mountedSources: { self: "甲", partner: "乙" } },
    { id: "a2", role: "assistant", content: "回答", createdAt: 2, modelInfo: { provider: "custom", model: "alpha" } },
  ] },
  { id: "b", title: "丙的分析", createdAt: 1, updatedAt: 1, messages: [
    { id: "b1", role: "user", content: "问题", createdAt: 1, mountedSources: { self: "丙" } },
    { id: "b2", role: "assistant", content: "回答", createdAt: 2, modelInfo: { provider: "server", model: "beta" } },
  ] },
  { id: "old", title: "旧对话", createdAt: 1, updatedAt: 1, messages: [
    { id: "old1", role: "user", content: "旧记录", createdAt: 1 },
  ] },
];

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { localStorage.clear(); sessionStorage.clear(); });

it("filters recorded providers, models and mounted cases without inventing metadata for old conversations", () => {
  render(<AiConversationHistory sessions={sessions} activeId={null} onNew={() => {}} onSelect={() => {}} onSetFlags={() => {}} />);
  const history = within(screen.getByRole("navigation", { name: "本机对话历史" }));
  fireEvent.click(history.getByText("更多筛选"));
  fireEvent.change(history.getByLabelText("接口筛选"), { target: { value: "custom" } });
  expect(history.getByRole("button", { name: "甲的分析" })).toBeInTheDocument();
  expect(history.queryByRole("button", { name: "丙的分析" })).not.toBeInTheDocument();
  expect(history.queryByRole("button", { name: "旧对话" })).not.toBeInTheDocument();
  fireEvent.change(history.getByLabelText("接口筛选"), { target: { value: "" } });
  fireEvent.change(history.getByLabelText("模型筛选"), { target: { value: "beta" } });
  expect(history.getByRole("button", { name: "丙的分析" })).toBeInTheDocument();
  expect(history.queryByRole("button", { name: "甲的分析" })).not.toBeInTheDocument();
  fireEvent.change(history.getByLabelText("模型筛选"), { target: { value: "" } });
  fireEvent.change(history.getByLabelText("案例筛选"), { target: { value: "乙" } });
  expect(history.getByRole("button", { name: "甲的分析" })).toBeInTheDocument();
  expect(history.queryByRole("button", { name: "丙的分析" })).not.toBeInTheDocument();
});

it("records the source and model of a completed local response for future history filters", async () => {
  render(<AIPanel session={null} currentChart={null} />);
  fireEvent.change(screen.getByRole("textbox", { name: /输入/ }), { target: { value: "请说明用法" } });
  fireEvent.click(screen.getByTitle("发送消息"));
  await waitFor(() => expect(getChatSessions()[0]?.messages.some(message => message.role === "assistant")).toBe(true));
  expect(getChatSessions()[0].messages.find(message => message.role === "assistant")?.modelInfo)
    .toEqual({ provider: "platform", model: "本机规则引擎" });
});
