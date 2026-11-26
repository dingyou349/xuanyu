import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiExternalConnectionPanel } from "../src/ai/AiExternalConnectionPanel";

const proposal = {
  id: "proposal-1", status: "pending", recordId: "record-1", recordName: "张三", reason: "更正档案标记", createdAt: "2026-10-29T00:00:00Z", beforeRevision: 2,
  fields: [
    { key: "name", label: "姓名", before: "张三", after: "张三（校正）", accepted: false },
    { key: "notes", label: "备注", before: "旧备注", after: "新备注", accepted: false },
  ], acceptedFields: [],
};
afterEach(() => vi.unstubAllGlobals());

async function openAdmin() {
  fireEvent.click(screen.getByRole("button", { name: "管理提案与撤销" }));
  fireEvent.change(screen.getByLabelText("本机审批凭据"), { target: { value: "human-only-secret" } });
  fireEvent.click(screen.getByRole("button", { name: "读取提案与操作记录" }));
  await screen.findByText("更正档案标记");
}

describe("v3.12 human proposal review", () => {
  it("previews the actual field diff and applies only fields explicitly selected by the user", async () => {
    localStorage.clear();
    let applied = false;
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetcher = vi.fn(async (raw: string | URL | Request, init?: RequestInit) => {
      const url = String(raw); calls.push({ url, init });
      if (url.endsWith("/accept")) { applied = true; return Response.json({ ok: true, data: { proposal: { ...proposal, status: "accepted", acceptedFields: ["name"] } } }); }
      if (url.endsWith("/proposals")) return Response.json({ ok: true, data: { proposals: [{ ...proposal, status: applied ? "accepted" : "pending", acceptedFields: applied ? ["name"] : [] }] } });
      if (url.endsWith("/actions")) return Response.json({ ok: true, data: { actions: [] } });
      throw Error(url);
    });
    vi.stubGlobal("fetch", fetcher);
    render(<AiExternalConnectionPanel initialToken="account-secret" />);
    await openAdmin();
    expect(screen.getByText("旧备注")).toBeVisible();
    expect(screen.getByText("新备注")).toBeVisible();
    expect(screen.getByRole("button", { name: "采纳所选字段" })).toBeDisabled();
    expect(calls.every(call => call.init?.method !== "POST")).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "采纳姓名" }));
    fireEvent.click(screen.getByRole("button", { name: "采纳所选字段" }));
    await screen.findByText(/已采纳所选字段/);
    const write = calls.find(call => call.url.endsWith("/accept"))!;
    expect(JSON.parse(String(write.init?.body))).toEqual({ fields: ["name"] });
    expect(write.init?.headers).toEqual({ authorization: "Bearer account-secret", "X-Horosa-Admin-Token": "human-only-secret", "content-type": "application/json" });
    expect(JSON.stringify(localStorage)).not.toContain("secret");
  });

  it("keeps pending changes visible when the saved record revision has changed", async () => {
    vi.stubGlobal("fetch", vi.fn(async (raw: string | URL | Request) => {
      const url = String(raw);
      if (url.endsWith("/accept")) return Response.json({ ok: false, error: { code: "REVISION_CONFLICT", message: "档案已有新的修改，请重新提案" } }, { status: 409 });
      return Response.json({ ok: true, data: url.endsWith("/proposals") ? { proposals: [proposal] } : { actions: [] } });
    }));
    render(<AiExternalConnectionPanel initialToken="account-secret" />);
    await openAdmin();
    fireEvent.click(screen.getByRole("checkbox", { name: "采纳姓名" }));
    fireEvent.click(screen.getByRole("button", { name: "采纳所选字段" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("alert")).toHaveTextContent("档案已有新的修改");
    expect(screen.getByText("张三（校正）")).toBeVisible();
    expect(screen.queryByText(/已采纳所选字段/)).toBeNull();
  });

  it("shows uncertain operations for review and prevents another write", async () => {
    const uncertainProposal = { ...proposal, status: "uncertain", operation: { kind: "revert", fields: ["name"], expectedRevision: 3, startedAt: proposal.createdAt } };
    const uncertainAction = { id: "action-9", proposalId: proposal.id, recordId: proposal.recordId, recordName: proposal.recordName,
      createdAt: proposal.createdAt, status: "uncertain", fields: [proposal.fields[0]], revision: 3 };
    const fetcher = vi.fn(async (raw: string | URL | Request) => Response.json({ ok: true, data:
      String(raw).endsWith("/proposals") ? { proposals: [uncertainProposal] } : { actions: [uncertainAction] } }));
    vi.stubGlobal("fetch", fetcher);
    render(<AiExternalConnectionPanel initialToken="account-secret" />);
    await openAdmin();
    expect(screen.getByRole("article", { name: "张三的变更提案" })).toHaveTextContent("结果待核对");
    expect(screen.getByRole("article", { name: "张三的变更提案" })).toHaveTextContent("撤销");
    expect(screen.getByRole("article", { name: "张三的变更提案" })).toHaveTextContent("涉及字段：姓名");
    expect(screen.getByRole("article", { name: "张三的变更提案" })).toHaveTextContent("原修订：3");
    expect(screen.getByRole("article", { name: "张三的操作记录" })).toHaveTextContent("结果待核对");
    expect(screen.queryByRole("button", { name: "采纳所选字段" })).toBeNull();
    expect(screen.queryByRole("button", { name: "撤销这次修改" })).toBeNull();
    expect(screen.getByRole("button", { name: "检查档案状态" })).toBeEnabled();
    expect(fetcher.mock.calls).toHaveLength(2);
  });

  it("disables retry after a write with an uncertain response until the records are refreshed", async () => {
    vi.stubGlobal("fetch", vi.fn(async (raw: string | URL | Request) => {
      const url = String(raw);
      if (url.endsWith("/accept")) return Response.json({ ok: false, error: { code: "OPERATION_UNCERTAIN", message: "结果未确认" } }, { status: 409 });
      return Response.json({ ok: true, data: url.endsWith("/proposals") ? { proposals: [proposal] } : { actions: [] } });
    }));
    render(<AiExternalConnectionPanel initialToken="account-secret" />);
    await openAdmin();
    fireEvent.click(screen.getByRole("checkbox", { name: "采纳姓名" }));
    fireEvent.click(screen.getByRole("button", { name: "采纳所选字段" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("结果未确认");
    expect(screen.getByRole("button", { name: "采纳所选字段" })).toBeDisabled();
    expect(screen.getByText(/刷新后核对/)).toBeVisible();
  });

  it("reports an unchanged snapshot without enabling a retry of an uncertain operation", async () => {
    const uncertainProposal = { ...proposal, status: "uncertain", operation: { kind: "accept", fields: ["name"], expectedRevision: 2, startedAt: proposal.createdAt } };
    const fetcher = vi.fn(async (raw: string | URL | Request) => {
      const url = String(raw);
      if (url.endsWith("/check")) return Response.json({ ok: true, data: { outcome: "unchanged", proposal: uncertainProposal } });
      return Response.json({ ok: true, data: url.endsWith("/proposals") ? { proposals: [uncertainProposal] } : { actions: [] } });
    });
    vi.stubGlobal("fetch", fetcher);
    render(<AiExternalConnectionPanel initialToken="account-secret" />);
    await openAdmin();
    fireEvent.click(screen.getByRole("button", { name: "检查档案状态" }));
    await screen.findByText(/当前档案尚未变化，结果仍待核对/);
    expect(screen.getByRole("article", { name: "张三的变更提案" })).toHaveTextContent("结果待核对");
    expect(screen.queryByRole("button", { name: "采纳所选字段" })).toBeNull();
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith("/admin/proposals/proposal-1/check"))).toBe(true);
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith("/accept"))).toBe(false);
  });

  it("uses the actual action id for undo and never includes acceptance in the public tool list", async () => {
    const action = { id: "action-9", proposalId: "proposal-1", recordId: "record-1", recordName: "张三", createdAt: proposal.createdAt, status: "applied", fields: [proposal.fields[0]], revision: 3 };
    const fetcher = vi.fn(async (raw: string | URL | Request) => {
      const url = String(raw);
      if (url.endsWith("/undo")) return Response.json({ ok: true, data: { proposal: { ...proposal, status: "reverted" } } });
      return Response.json({ ok: true, data: url.endsWith("/proposals") ? { proposals: [proposal] } : { actions: [action] } });
    });
    vi.stubGlobal("fetch", fetcher);
    render(<AiExternalConnectionPanel initialToken="account-secret" />);
    await openAdmin();
    fireEvent.click(screen.getByRole("button", { name: "撤销这次修改" }));
    await screen.findByText(/已撤销这次修改/);
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith("/admin/actions/action-9/undo"))).toBe(true);
  });

  it("discards a previous account response and clears its approval credential when the account changes", async () => {
    let release: ((value: Response) => void) | undefined;
    vi.stubGlobal("fetch", vi.fn(async (raw: string | URL | Request) => String(raw).endsWith("/proposals") ? new Promise<Response>(resolve => { release = resolve; }) : Response.json({ ok: true, data: { actions: [] } })));
    render(<AiExternalConnectionPanel initialToken="old-account" />);
    fireEvent.click(screen.getByRole("button", { name: "管理提案与撤销" }));
    fireEvent.change(screen.getByLabelText("本机审批凭据"), { target: { value: "human-only-secret" } });
    fireEvent.click(screen.getByRole("button", { name: "读取提案与操作记录" }));
    await waitFor(() => expect(release).toBeTypeOf("function"));
    fireEvent.change(screen.getByLabelText("服务端账号访问令牌"), { target: { value: "new-account" } });
    await act(async () => release?.(Response.json({ ok: true, data: { proposals: [proposal] } })));
    expect(screen.queryByText("更正档案标记")).toBeNull();
    expect(screen.queryByDisplayValue("human-only-secret")).toBeNull();
  });

  it("rejects a remote endpoint before sending either credential", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    render(<AiExternalConnectionPanel initialToken="account-secret" />);
    fireEvent.change(screen.getByLabelText("外部 REST 地址"), { target: { value: "https://example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "管理提案与撤销" }));
    fireEvent.change(screen.getByLabelText("本机审批凭据"), { target: { value: "human-only-secret" } });
    fireEvent.click(screen.getByRole("button", { name: "读取提案与操作记录" }));
    await screen.findByRole("alert");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps an acknowledged write visible when the following list refresh fails", async () => {
    let applied = false;
    vi.stubGlobal("fetch", vi.fn(async (raw: string | URL | Request) => {
      const url = String(raw);
      if (url.endsWith("/accept")) { applied = true; return Response.json({ ok: true, data: { proposal: { ...proposal, status: "accepted", acceptedFields: ["name"] } } }); }
      if (applied) return Response.json({ ok: false, error: { code: "UNAVAILABLE", message: "记录暂时无法刷新" } }, { status: 503 });
      return Response.json({ ok: true, data: url.endsWith("/proposals") ? { proposals: [proposal] } : { actions: [] } });
    }));
    render(<AiExternalConnectionPanel initialToken="account-secret" />);
    await openAdmin();
    fireEvent.click(screen.getByRole("checkbox", { name: "采纳姓名" }));
    fireEvent.click(screen.getByRole("button", { name: "采纳所选字段" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("article", { name: "张三的变更提案" })).toHaveTextContent("已采纳");
    expect(screen.getByRole("alert")).toHaveTextContent("已提交");
    expect(screen.queryByRole("button", { name: "采纳所选字段" })).toBeNull();
  });
});
