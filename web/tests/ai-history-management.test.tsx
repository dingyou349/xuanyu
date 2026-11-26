import { openAiHistory } from "./helpers/aiWorkspaceNavigation";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { setSession } from "../src/api";
import { getChatSessions, saveChatSessions, type ChatSession } from "../src/aiModelService";
import type { Session } from "../src/types";

const item = (id: string, title: string, content: string): ChatSession => ({
  id, title, createdAt: 1, updatedAt: 2,
  messages: [{ id: `${id}-message`, role: "assistant", content, createdAt: 1 }],
});

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { setSession(null); vi.unstubAllGlobals(); });

async function openConversationActions(history: HTMLElement, title: string) {
  const trigger = await within(history).findByRole("button", { name: `对话操作 ${title}` });
  fireEvent.click(trigger);
  return screen.findByRole("menu", { name: `对话操作 ${title}` });
}

it("searches message content, and persists favorites and reversible archives locally", async () => {
  const title = "第二段历史对话的完整标题";
  saveChatSessions([item("one", "第一段", "甲木资料"), item("two", title, "乙木资料")]);
  render(<AIPanel session={null} currentChart={null} />);
  const history = await openAiHistory();
  fireEvent.change(within(history).getByLabelText("搜索对话"), { target: { value: "乙木" } });
  expect(within(history).getByRole("button", { name: title })).toHaveAttribute("title", title);
  expect(within(history).queryByRole("button", { name: "第一段" })).toBeNull();

  const menu = await openConversationActions(history, title);
  fireEvent.click(within(menu).getByRole("menuitem", { name: "收藏" }));
  expect(getChatSessions().find((session) => session.id === "two")?.favorite).toBe(true);
  await waitFor(() => expect(menu).not.toBeVisible());

  const favoriteMenu = await openConversationActions(history, title);
  expect(within(favoriteMenu).getByRole("menuitem", { name: "取消收藏" })).toBeVisible();
  fireEvent.click(within(favoriteMenu).getByRole("menuitem", { name: "归档" }));
  expect(within(history).queryByRole("button", { name: title })).toBeNull();
  fireEvent.click(within(history).getByRole("button", { name: "归档" }));
  expect(within(history).getByRole("button", { name: title })).toBeVisible();
  const archivedMenu = await openConversationActions(history, title);
  fireEvent.click(within(archivedMenu).getByRole("menuitem", { name: "恢复" }));
  expect(getChatSessions().find((session) => session.id === "two")).toMatchObject({ favorite: true, archived: false });
});

it("groups the history drawer title with its new conversation and close controls", async () => {
  render(<AIPanel session={null} currentChart={null} />);
  const history = await openAiHistory();
  const header = within(history).getByText("对话", { exact: true }).parentElement;
  expect(header).toContainElement(within(history).getByRole("button", { name: "新对话" }));
  const close = within(history).getByRole("button", { name: "关闭对话历史" });
  expect(header).toContainElement(close);
  fireEvent.click(close);
  await waitFor(() => expect(history).not.toBeVisible());
});

it("does not automatically reopen an archived conversation at startup", () => {
  saveChatSessions([{ ...item("archived", "旧对话", "已归档的内容"), archived: true }, item("current", "当前对话", "当前内容")]);
  render(<AIPanel session={null} currentChart={null} />);
  expect(screen.getByText("当前内容")).toBeVisible();
  expect(screen.queryByText("已归档的内容")).toBeNull();
});

it("synchronizes history flags with the signed-in account", async () => {
  const account: Session = { accessToken: "history-token", refreshToken: "refresh", expiresIn: 900,
    user: { id: "history-owner", email: "history@example.test", displayName: "测试", role: "USER", status: "ACTIVE" } };
  let remote = { revision: 1, session: item("cloud", "云端对话", "跨设备内容") };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (url.endsWith("/ai/conversations") && (!init.method || init.method === "GET")) return Response.json([remote]);
    if (url.endsWith("/ai/conversations/cloud") && init.method === "POST") {
      const payload = JSON.parse(String(init.body));
      expect(payload.expectedRevision).toBe(remote.revision);
      remote = { revision: remote.revision + 1, session: payload.session };
      return Response.json(remote);
    }
    return Response.json({ configured: false });
  });
  setSession(account);
  render(<AIPanel session={account} currentChart={null} />);
  const history = await openAiHistory();
  const menu = await openConversationActions(history, "云端对话");
  fireEvent.click(within(menu).getByRole("menuitem", { name: "收藏" }));
  await waitFor(() => expect(remote.session.favorite).toBe(true));
  expect(remote.revision).toBe(2);
});
