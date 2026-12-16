import { openAiHistory, openAiSettingsTab } from "./helpers/aiWorkspaceNavigation";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { setSession } from "../src/api";
import { getDefaultCustomConfig, saveChatSessions, saveStoredCustomConfig, type ChatSession } from "../src/aiModelService";
import type { Session } from "../src/types";

const account = (id: string): Session => ({ accessToken: id, refreshToken: `refresh-${id}`, expiresIn: 900,
  user: { id, email: `${id}@example.test`, displayName: id, role: "USER", status: "ACTIVE" } });
const conversation = (id: string, content: string): ChatSession => ({ id, title: id, createdAt: 1, updatedAt: 2,
  messages: [{ id: "m", role: "assistant", content, createdAt: 1 }] });

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { setSession(null); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("switches account history without showing the previous account or anonymous conversations", async () => {
  saveChatSessions([conversation("anonymous", "匿名内容")]);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/ai/conversations")) {
      const token = (init.headers as Record<string, string>).Authorization;
      return Response.json([{ revision: 1, session: token === "Bearer A"
        ? conversation("account-A", "账号 A 内容") : conversation("account-B", "账号 B 内容") }]);
    }
    if (url.endsWith("/ai/status")) return Response.json({ configured: false });
    return Response.json([]);
  });
  setSession(account("A"));
  const view = render(<AIPanel session={account("A")} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole("button", { name: "account-A" }));
  expect(screen.getByText("账号 A 内容")).toBeVisible();
  expect(screen.queryByText("匿名内容")).toBeNull();

  setSession(account("B"));
  view.rerender(<AIPanel session={account("B")} currentChart={null} />);
  expect(screen.queryByText("账号 A 内容")).toBeNull();
  await openAiHistory();
  fireEvent.click(await screen.findByRole("button", { name: "account-B" }));
  expect(screen.getByText("账号 B 内容")).toBeVisible();
  expect(screen.queryByText("账号 A 内容")).toBeNull();

  setSession(null);
  view.rerender(<AIPanel session={null} currentChart={null} />);
  await waitFor(() => expect(screen.getByText("匿名内容")).toBeVisible());
  expect(screen.queryByText("账号 B 内容")).toBeNull();
});

it("does not report the offline rule engine as a configured server model while logged out", async () => {
  localStorage.setItem("xuanyu.ai.mode", "server");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ message: "unauthorized" }, { status: 401 })));
  await act(async () => { render(<AIPanel session={null} currentChart={null} />); });
  await openAiSettingsTab("模型与服务");
  expect(screen.getAllByText(/登录后可用/).length).toBeGreaterThan(0);
  expect(screen.queryAllByText(/服务端模型: 本机规则生成/)).toHaveLength(0);
});

it("keeps signed-in chat history isolated on this device when cloud archives are off", async () => {
  vi.stubEnv("VITE_CLOUD_ARCHIVES_ENABLED", "false");
  saveChatSessions([conversation("anonymous", "访客历史")]);
  const ownerKey = "xuanyu.ai.sessions.account.v1.A";
  localStorage.setItem(ownerKey, JSON.stringify([
    { revision: 1, pending: false, session: conversation("existing", "原有账号历史") },
  ]));
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), endpoint: "https://mock.example.test/v1", apiKey: "mock-key", model: "mock-model" });
  localStorage.setItem("xuanyu.ai.mode", "custom");
  const fetch = vi.fn(async (url: string) =>
    url.endsWith("/chat/completions")
      ? new Response('data: {"choices":[{"delta":{"content":"本地隔离回复"}}]}\n\ndata: [DONE]\n', { status: 200 })
      : Response.json([]),
  );
  vi.stubGlobal("fetch", fetch);
  setSession(account("A"));
  const view = render(<AIPanel session={account("A")} currentChart={null} />);
  expect(screen.getByText("原有账号历史")).toBeVisible();
  expect(screen.queryByText("访客历史")).toBeNull();

  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "仅保存在本机的问题" } });
  fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
  await waitFor(() => expect(JSON.parse(localStorage.getItem(ownerKey) || "[]")[0].session.messages).toHaveLength(3));
  expect(JSON.parse(localStorage.getItem(ownerKey) || "[]")[0].session.messages[1].content).toBe("仅保存在本机的问题");
  expect(Object.keys(localStorage).filter(key => key.startsWith(`${ownerKey}.pending.`))).toHaveLength(1);
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(fetch.mock.calls.some(([url]) => /\/ai\/(conversations|analyses)(\/|$)/.test(String(url)))).toBe(false);

  setSession(account("B"));
  view.rerender(<AIPanel session={account("B")} currentChart={null} />);
  expect(screen.queryByText("仅保存在本机的问题")).toBeNull();
});
