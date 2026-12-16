import { openAiHistory } from "./helpers/aiWorkspaceNavigation";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { setSession } from "../src/api";
import { getChatSessions, saveChatSessions, type ChatSession } from "../src/aiModelService";
import type { Session } from "../src/types";

const exportFile = vi.hoisted(() => vi.fn());
vi.mock("../src/archive/files", async importOriginal => ({
  ...await importOriginal<typeof import("../src/archive/files")>(), exportArchiveFile: exportFile,
}));

const conversation = (id: string, title: string): ChatSession => ({
  id, title, createdAt: 1, updatedAt: 2,
  messages: [{ id: `${id}-message`, role: "user", content: title, createdAt: 1 }],
});

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); exportFile.mockReset(); });
afterEach(() => { setSession(null); vi.unstubAllGlobals(); });

it("only applies a batch to selected conversations still visible after filtering", async () => {
  saveChatSessions([conversation("one", "甲"), conversation("two", "乙")]);
  render(<AIPanel session={null} currentChart={null} />);
  await openAiHistory();
  const history = within(screen.getByRole("navigation", { name: "本机对话历史" }));
  fireEvent.click(history.getByRole("button", { name: "批量管理" }));
  fireEvent.click(history.getByRole("checkbox", { name: "全选当前结果" }));
  fireEvent.change(history.getByLabelText("搜索对话"), { target: { value: "乙" } });
  fireEvent.click(history.getByRole("button", { name: "批量收藏" }));
  expect(getChatSessions().find(item => item.id === "one")?.favorite).toBeUndefined();
  expect(getChatSessions().find(item => item.id === "two")?.favorite).toBe(true);
  expect(history.getByRole("button", { name: "批量收藏" })).toBeDisabled();
});

it("exports only the selected conversations using their latest stored contents", async () => {
  saveChatSessions([conversation("one", "甲"), conversation("two", "乙")]);
  exportFile.mockResolvedValue("download");
  render(<AIPanel session={null} currentChart={null} />);
  await openAiHistory();
  const history = within(screen.getByRole("navigation", { name: "本机对话历史" }));
  fireEvent.click(history.getByRole("button", { name: "批量管理" }));
  fireEvent.click(history.getByRole("checkbox", { name: "选择对话 甲" }));
  saveChatSessions([{ ...conversation("one", "甲"), messages: [{ id: "latest", role: "user", content: "新内容", createdAt: 3 }] }, conversation("two", "乙")]);
  fireEvent.click(history.getByRole("button", { name: "批量导出" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "导出 JSON" }));
  await waitFor(() => expect(exportFile).toHaveBeenCalledOnce());
  const [data, , filename] = exportFile.mock.calls[0];
  expect(data).toMatchObject({ format: "xuanyu.ai.conversations", version: 1,
    sessions: [{ id: "one", messages: [{ content: "新内容" }] }] });
  expect(filename).toMatch(/^xuanyu-ai-conversations-.*\.json$/);
});

it("persists a batch through account synchronization without replacing message content", async () => {
  const account: Session = { accessToken: "history-token", refreshToken: "refresh", expiresIn: 900,
    user: { id: "batch-owner", email: "batch@example.test", displayName: "测试", role: "USER", status: "ACTIVE" } };
  const remote = new Map(["one", "two"].map(id => [id, { revision: 1, session: conversation(id, id) }]));
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (url.endsWith("/ai/conversations") && (!init.method || init.method === "GET")) return Response.json([...remote.values()]);
    const id = url.match(/\/ai\/conversations\/(one|two)$/)?.[1];
    if (id && init.method === "POST") {
      const payload = JSON.parse(String(init.body));
      const previous = remote.get(id)!;
      expect(payload.expectedRevision).toBe(previous.revision);
      const next = { revision: previous.revision + 1, session: payload.session };
      remote.set(id, next);
      return Response.json(next);
    }
    return Response.json({ configured: false });
  });
  setSession(account);
  render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  const history = within(await screen.findByRole("navigation", { name: "账号对话历史" }));
  await history.findByRole("button", { name: "one" });
  fireEvent.click(history.getByRole("button", { name: "批量管理" }));
  fireEvent.click(history.getByRole("checkbox", { name: "全选当前结果" }));
  fireEvent.click(history.getByRole("button", { name: "批量归档" }));
  await waitFor(() => expect([...remote.values()].every(row => row.session.archived)).toBe(true));
  expect(remote.get("one")?.session.messages[0].content).toBe("one");
  expect(remote.get("two")?.session.messages[0].content).toBe("two");
});
