import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiExternalConnectionPanel } from "../src/ai/AiExternalConnectionPanel";
import { RelocationTargetInput } from "../src/ai/RelocationTargetInput";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";

vi.mock("../src/direction/ReturnLocationMap", () => ({ ReturnLocationMap: () => <div>地图占位</div> }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn(), invokeUniversalBackendRpc: vi.fn() }));
vi.mock("../src/renderers/qizheng/QiZhengMoiraPanel", () => ({
  QiZhengMoiraPanel: ({ snapshotSourceSignature }: { snapshotSourceSignature?: string }) =>
    <output data-testid="qizheng-source">{snapshotSourceSignature || "未确认来源"}</output>,
}));
vi.mock("../src/renderers/qizheng/qizhengFullChart", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/renderers/qizheng/qizhengFullChart")>()),
  useGuolaoFullChart: () => ({ status: "ready", value: { guolaoSource: "full-astrology", chart: { objects: [] } }, params: {}, error: "" }),
}));
vi.mock("../src/components/time/TimePlaceControls", () => ({
  TimePlaceControls: ({ label, value, onChange }: any) =>
    <button onClick={() => onChange({ ...value, date: "1991-05-18" }, "edit")}>修改{label}草稿</button>,
}));

describe("v3.12 human proposal review", () => {
  const proposal = {
    id: "proposal-1", status: "pending", recordId: "record-1", recordName: "张三", reason: "更正档案标记", createdAt: "2026-10-29T00:00:00Z", beforeRevision: 2,
    fields: [
      { key: "name", label: "姓名", before: "张三", after: "张三（校正）", accepted: false },
      { key: "notes", label: "备注", before: "旧备注", after: "新备注", accepted: false },
    ], acceptedFields: [],
  };
  afterEach(() => vi.unstubAllGlobals());

  async function openAdmin(fetcher?: typeof fetch, token = "account-secret") {
    if (fetcher) vi.stubGlobal("fetch", fetcher);
    render(<AiExternalConnectionPanel initialToken={token} />);
    fireEvent.click(screen.getByRole("button", { name: "管理提案与撤销" }));
    fireEvent.change(screen.getByLabelText("本机审批口令"), { target: { value: "human-only-secret" } });
    fireEvent.click(screen.getByRole("button", { name: "读取提案与操作记录" }));
    await screen.findByText("更正档案标记");
  }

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
    await openAdmin(fetcher);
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
    await openAdmin(vi.fn(async (raw: string | URL | Request) => {
      const url = String(raw);
      if (url.endsWith("/accept")) return Response.json({ ok: false, error: { code: "REVISION_CONFLICT", message: "档案已有新的修改，请重新提案" } }, { status: 409 });
      return Response.json({ ok: true, data: url.endsWith("/proposals") ? { proposals: [proposal] } : { actions: [] } });
    }));
    fireEvent.click(screen.getByRole("checkbox", { name: "采纳姓名" }));
    fireEvent.click(screen.getByRole("button", { name: "采纳所选字段" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("alert")).toHaveTextContent("档案已有新的修改");
    expect(screen.getByText("张三（校正）")).toBeVisible();
    expect(screen.queryByText(/已采纳所选字段/)).toBeNull();
  });

  it("shows uncertain operations for review and prevents another write", async () => {
    const uncertainProposal = { ...proposal, status: "uncertain", operation: { kind: "revert", fields: ["name"], expectedRevision: 3, startedAt: proposal.createdAt } };
    const uncertainAction = { id: "action-9", proposalId: proposal.id, recordId: proposal.recordId, recordName: proposal.recordName, createdAt: proposal.createdAt, status: "uncertain", fields: [proposal.fields[0]], revision: 3 };
    const fetcher = vi.fn(async (raw: string | URL | Request) => Response.json({ ok: true, data: String(raw).endsWith("/proposals") ? { proposals: [uncertainProposal] } : { actions: [uncertainAction] } }));
    await openAdmin(fetcher);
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
    await openAdmin(vi.fn(async (raw: string | URL | Request) => {
      const url = String(raw);
      if (url.endsWith("/accept")) return Response.json({ ok: false, error: { code: "OPERATION_UNCERTAIN", message: "结果未确认" } }, { status: 409 });
      return Response.json({ ok: true, data: url.endsWith("/proposals") ? { proposals: [proposal] } : { actions: [] } });
    }));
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
    await openAdmin(fetcher);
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
    await openAdmin(fetcher);
    fireEvent.click(screen.getByRole("button", { name: "撤销这次修改" }));
    await screen.findByText(/已撤销这次修改/);
    expect(fetcher.mock.calls.some(([url]) => String(url).endsWith("/admin/actions/action-9/undo"))).toBe(true);
  });

  it("discards a previous account response and clears its approval credential when the account changes", async () => {
    let release: ((value: Response) => void) | undefined;
    vi.stubGlobal("fetch", vi.fn(async (raw: string | URL | Request) => String(raw).endsWith("/proposals") ? new Promise<Response>(resolve => { release = resolve; }) : Response.json({ ok: true, data: { actions: [] } })));
    render(<AiExternalConnectionPanel initialToken="old-account" />);
    fireEvent.click(screen.getByRole("button", { name: "管理提案与撤销" }));
    fireEvent.change(screen.getByLabelText("本机审批口令"), { target: { value: "human-only-secret" } });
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
    fireEvent.change(screen.getByLabelText("本机审批口令"), { target: { value: "human-only-secret" } });
    fireEvent.click(screen.getByRole("button", { name: "读取提案与操作记录" }));
    await screen.findByRole("alert");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps an acknowledged write visible when the following list refresh fails", async () => {
    let applied = false;
    await openAdmin(vi.fn(async (raw: string | URL | Request) => {
      const url = String(raw);
      if (url.endsWith("/accept")) { applied = true; return Response.json({ ok: true, data: { proposal: { ...proposal, status: "accepted", acceptedFields: ["name"] } } }); }
      if (applied) return Response.json({ ok: false, error: { code: "UNAVAILABLE", message: "记录暂时无法刷新" } }, { status: 503 });
      return Response.json({ ok: true, data: url.endsWith("/proposals") ? { proposals: [proposal] } : { actions: [] } });
    }));
    fireEvent.click(screen.getByRole("checkbox", { name: "采纳姓名" }));
    fireEvent.click(screen.getByRole("button", { name: "采纳所选字段" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("article", { name: "张三的变更提案" })).toHaveTextContent("已采纳");
    expect(screen.getByRole("alert")).toHaveTextContent("已提交");
    expect(screen.queryByRole("button", { name: "采纳所选字段" })).toBeNull();
  });
});

describe("重置盘目标地点", () => {
  it("初始未提供，空值或越界不得提交；零经纬可明确应用", () => {
    const change = vi.fn(); render(<RelocationTargetInput value={null} onChange={change} />);
    expect(screen.getByText(/未提供重置地点/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "应用地点" }));
    expect(screen.getByRole("alert")).toHaveTextContent("经纬度");
    fireEvent.change(screen.getByLabelText("重置纬度"), { target: { value: "91" } });
    fireEvent.change(screen.getByLabelText("重置经度"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "应用地点" }));
    expect(change).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("重置纬度"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "应用地点" }));
    expect(change).toHaveBeenCalledWith(expect.objectContaining({ relocLat: "0", relocLon: "0" }));
  });

  it("取消草稿不提交，清除地点须由用户明确操作", () => {
    const change = vi.fn(), dirty = vi.fn();
    render(<RelocationTargetInput value={{ relocLat: "51n30", relocLon: "0w07" }} onChange={change} onDirtyChange={dirty} />);
    fireEvent.change(screen.getByLabelText("重置纬度"), { target: { value: "33s52" } });
    expect(dirty).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "取消修改" }));
    expect(screen.getByLabelText("重置纬度")).toHaveValue("51n30");
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "清除地点" }));
    expect(change).toHaveBeenCalledWith(null);
  });

  it("来源切换后显示新的受控值，不继承前一人的草稿", () => {
    const change = vi.fn(); const { rerender } = render(<RelocationTargetInput scopeLabel="本人" value={{ relocLat: 30, relocLon: 120 }} onChange={change} />);
    fireEvent.change(screen.getByLabelText("本人重置纬度"), { target: { value: "33" } });
    rerender(<RelocationTargetInput scopeLabel="本人" value={null} onChange={change} />);
    expect(screen.getByLabelText("本人重置纬度")).toHaveValue("");
    expect(change).not.toHaveBeenCalled();
  });

  it("地点弹窗取消后重开仍未选择，零点必须明确确认", () => {
    const change = vi.fn(); render(<RelocationTargetInput value={null} onChange={change} />);
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    let dialog = screen.getByRole("dialog", { name: "经纬度查找" });
    expect(within(dialog).getByText("尚未选择地点")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "确定" })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole("option", { name: /伦敦/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    dialog = screen.getByRole("dialog", { name: "经纬度查找" });
    expect(within(dialog).getByText("尚未选择地点")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("手输纬度"), { target: { value: "0" } });
    fireEvent.change(within(dialog).getByLabelText("手输经度"), { target: { value: "0" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "应用" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    expect(change).toHaveBeenCalledWith(expect.objectContaining({ relocLat: 0, relocLon: 0 }));
  });

  it("地点选择须确认才提交，并且不提供不会生效的目标时区控件", () => {
    const change = vi.fn(); render(<RelocationTargetInput value={null} onChange={change} />);
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    const dialog = screen.getByRole("dialog", { name: "经纬度查找" });
    fireEvent.click(within(dialog).getByRole("option", { name: /伦敦/ }));
    expect(change).not.toHaveBeenCalled();
    expect(within(dialog).queryByLabelText("地点时区")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    expect(change).toHaveBeenCalledWith(expect.objectContaining({ relocName: expect.stringContaining("伦敦") }));
  });

  it("同坐标的不同来源也不会沿用前一份草稿", () => {
    const value = { relocLat: 0, relocLon: 0 }, change = vi.fn();
    const { rerender } = render(<RelocationTargetInput sourceKey="one" value={value} onChange={change} />);
    fireEvent.change(screen.getByLabelText("重置纬度"), { target: { value: "33" } });
    rerender(<RelocationTargetInput sourceKey="two" value={value} onChange={change} />);
    expect(screen.getByLabelText("重置纬度")).toHaveValue("0");
    expect(change).not.toHaveBeenCalled();
  });
});

describe("七政工作台快照归属与草稿失效", () => {
  const chart = { kind: "qizheng", name: "合成甲", params: { date: "1990-05-18", time: "16:30:00", zone: "+08:00", longitude: 116.4, latitude: 39.9, chartStyle: "moira" } };

  afterEach(() => {
    __resetTechniqueSnapshots();
    localStorage.removeItem("xuanyu:qizheng-view-mode");
    localStorage.removeItem("xuanyu:qizheng-pin-settings");
    localStorage.removeItem("xuanyu.studio.qizheng.viewMode");
    localStorage.removeItem("xuanyu.studio.qizheng.pinnedSidebar");
  });

  it("工作台只将已保存的同参命盘传给快照，修改草稿后立即取消归属", () => {
    saveTechniqueSnapshot("guolao", "此前的果老盘", { sourceSignature: sourceSignature(chart) });
    const onRecalculate = vi.fn();
    render(<QiZhengStudio chart={chart} onRecalculate={onRecalculate} />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(screen.getByTestId("qizheng-source")).toHaveTextContent(sourceSignature(chart));
    fireEvent.click(screen.getByRole("button", { name: "七政参数设置" }));
    fireEvent.click(screen.getByRole("button", { name: "修改七政草稿" }));
    expect(screen.getByTestId("qizheng-source")).toHaveTextContent("未确认来源");
    expect(loadTechniqueSnapshot("guolao")?.invalidated).toBe(true);
    expect(onRecalculate).not.toHaveBeenCalled();
  });
});
