import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiReadOnlyToolsDialog } from "../src/ai/AiReadOnlyToolsDialog";
import type { AiRequestMessage } from "../src/ai/aiSendContext";
import * as celebrities from "../src/ai/celebrityReadTools";
import * as placeTools from "../src/ai/placeReadTools";
import * as xuanshiTools from "../src/ai/xuanshiReadTools";
import * as publicTools from "../src/ai/publicReadTools";
import * as zeriTools from "../src/ai/zeriReadTools";
import type { ReadOnlyToolCall, ReadOnlyToolData, RecordToolData } from "../src/ai/readOnlyTools";
import { readTaskToolData } from "../src/ai/taskReadTools";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const emptySource = { sourceText: "", sourceEnabled: false, materialsText: "", materialsEnabled: false, records: [] as Array<{ name: string; label: string }> };
const actionBlock = (calls: Array<{ id: string; name: string; args?: unknown }>, prefix = "") =>
  `${prefix}\`\`\`xuanyu-action\n${JSON.stringify({ __xuanyuType: "action", __schema: 1, calls })}\n\`\`\``;
const singleAction = (id: string, name: string, args: unknown = {}, prefix = "") => actionBlock([{ id, name, args }], prefix);
const renderDialog = (
  goal: string,
  request: (messages: AiRequestMessage[], signal: AbortSignal, onChunk: (delta: string) => void) => Promise<string>,
  opts: Partial<{
    source: typeof emptySource;
    isCurrent: () => boolean;
    loadTaskData: (calls: ReadOnlyToolCall[], approvedIds: string[]) => Promise<ReadOnlyToolData[]>;
    loadRecordData: (calls: ReadOnlyToolCall[], approvedIds: string[]) => Promise<RecordToolData[]>;
    onComplete: (...args: unknown[]) => void;
    onClose: () => void;
  }> = {},
) => render(
  <AiReadOnlyToolsDialog
    goal={goal}
    source={opts.source ?? emptySource}
    model="测试模型"
    contextBlocked={false}
    isCurrent={opts.isCurrent ?? (() => true)}
    request={request}
    loadTaskData={opts.loadTaskData}
    loadRecordData={opts.loadRecordData}
    onComplete={opts.onComplete ?? vi.fn()}
    onClose={opts.onClose ?? vi.fn()}
  />,
);
const readPreview = (dialog: HTMLElement) => JSON.parse(within(dialog).getByLabelText("本轮完整消息").textContent || "[]");

describe("名人库只读工具界面", () => {
  const actBlock = singleAction("c1", "get_celebrity", { id: "adb-1" });

  it("名人详情与来源经过审核后才按预览发送，并在关闭时释放资源", async () => {
    const close = vi.fn();
    vi.spyOn(celebrities, "createCelebrityReader").mockReturnValue({
      close,
      read: vi.fn().mockResolvedValue([{
        tool: "get_celebrity", label: "名人资料详情",
        content: JSON.stringify({ person: { name: "示例", rodden: "AA" }, attribution: "Astro-Databank" }),
      }]),
    });
    const request = vi.fn().mockResolvedValueOnce(actBlock).mockResolvedValueOnce("找到示例人物");
    const view = renderDialog("检索名人", request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    const approve = await within(dialog).findByRole("button", { name: "批准并继续" });
    expect(dialog).toHaveTextContent("Astro-Databank");
    expect(request).toHaveBeenCalledTimes(1);
    const preview = readPreview(dialog);
    fireEvent.click(approve);
    await within(dialog).findByText("找到示例人物");
    expect(request.mock.calls[1][0]).toEqual(preview);
    view.unmount();
    expect(close).toHaveBeenCalledOnce();
  });

  it("停止读取后不展示或发送迟到的名人资料", async () => {
    let finish!: (value: ReadOnlyToolData[]) => void;
    const load = vi.fn().mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    vi.spyOn(celebrities, "createCelebrityReader").mockReturnValue({ close: vi.fn(), read: load });
    const request = vi.fn().mockResolvedValue(actBlock);
    renderDialog("检索名人", request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "停止" }));
    await act(async () => finish([{ tool: "get_celebrity", label: "名人资料", content: "迟到结果" }]));
    expect(screen.queryByText("迟到结果")).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("地点库只读工具界面", () => {
  it("离线地点结果在预览后经批准才发给模型", async () => {
    const request = vi.fn().mockResolvedValueOnce(singleAction("p1", "resolve_place", { query: "北京", dateStr: "2000-01-01" })).mockResolvedValueOnce("请确认地点");
    renderDialog("查北京", request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    const approve = await within(dialog).findByRole("button", { name: "批准并继续" });
    expect(dialog).toHaveTextContent("北京");
    expect(dialog).toHaveTextContent("+08:00");
    expect(request).toHaveBeenCalledTimes(1);
    const preview = readPreview(dialog);
    fireEvent.click(approve);
    await within(dialog).findByText("请确认地点");
    expect(request.mock.calls[1][0]).toEqual(preview);
  });

  it("地点库读取期间停止后，迟到的结果不会展示或发送", async () => {
    let finish!: (value: ReadOnlyToolData[]) => void;
    const load = vi.spyOn(placeTools, "readPlaceToolData").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const request = vi.fn().mockResolvedValue(singleAction("p1", "resolve_place", { query: "北京" }));
    renderDialog("查地点", request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "停止" }));
    await act(async () => finish([{ tool: "resolve_place", label: "地点", content: "迟到的地点结果" }]));
    expect(screen.queryByText("迟到的地点结果")).toBeNull();
    expect(screen.queryByRole("button", { name: "批准并继续" })).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("通用只读工具与任务对话界面", () => {
  const makeSource = () => ({ sourceText: "不可发送的命盘", sourceEnabled: false, materialsText: "已批准资料", materialsEnabled: true, records: [{ name: "甲", label: "本机" }] });
  const reqAct = (id: string, name: string) => singleAction(id, name, {}, "申请读取。\n");
  const setup = (request: (messages: AiRequestMessage[], signal: AbortSignal, onChunk: (delta: string) => void) => Promise<string>, isCurrent = () => true,
    loadTaskData?: (calls: ReadOnlyToolCall[], approvedIds: string[]) => Promise<ReadOnlyToolData[]>) => {
    const onClose = vi.fn(), onComplete = vi.fn();
    const view = renderDialog("分析资料", request, { source: makeSource(), isCurrent, loadTaskData, onComplete, onClose });
    return { view, close: onClose, complete: onComplete };
  };

  it("每轮单独批准并展示完整快照，最后才将回答加入对话", async () => {
    const request = vi.fn().mockResolvedValueOnce(reqAct("c1", "read_enabled_materials")).mockResolvedValueOnce(reqAct("c2", "list_records")).mockResolvedValueOnce("结合资料后的回答");
    const { complete } = setup(request);
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    await within(dialog).findByText("已批准资料");
    expect(request).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(request.mock.calls[0][0])).not.toContain("已批准资料");
    const preview = readPreview(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    await within(dialog).findByRole("button", { name: "批准并继续" });
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][0]).toEqual(preview);
    expect(JSON.stringify(request.mock.calls[1][0])).toContain("已批准资料");
    expect(JSON.stringify(request.mock.calls[1][0])).not.toContain("甲（本机）");
    expect(dialog).toHaveTextContent("已批准资料");
    expect(dialog).toHaveTextContent("甲（本机）");
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    await within(dialog).findByText("结合资料后的回答");
    expect(request).toHaveBeenCalledTimes(3);
    const sent = JSON.stringify(request.mock.calls[2][0]);
    expect(sent).toContain("已批准资料"); expect(sent).toContain("甲（本机）"); expect(sent).not.toContain("不可发送的命盘");
    expect(complete).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "加入对话" }));
    expect(complete).toHaveBeenCalledWith("结合资料后的回答", ["已启用资料", "可选命盘目录"], false);
  });

  it("任务资料先由当前账号读取和预览，批准之前不发送", async () => {
    const request = vi.fn().mockResolvedValueOnce(reqAct("t1", "list_tasks")).mockResolvedValueOnce("任务进度");
    const content = JSON.stringify({ items: [{ taskId: "goal:example", title: "本账号任务快照" }], total: 1, offset: 0, limit: 40, nextOffset: null });
    const load = vi.fn().mockResolvedValue([{ tool: "list_tasks", label: "任务摘要", content, taskIds: ["goal:example"] }]);
    setup(request, () => true, load);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    await within(dialog).findByText(content);
    expect(load).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(request.mock.calls[0][0])).not.toContain("本账号任务快照");
    const preview = readPreview(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    await within(dialog).findByText("任务进度");
    expect(request.mock.calls[1][0]).toEqual(preview);
  });

  it("未批准任务目录时，模型不能直接读取任务详情", async () => {
    const request = vi.fn().mockResolvedValue(singleAction("t1", "get_task", { taskId: "goal:example" }));
    const load = vi.fn().mockResolvedValue([{ tool: "get_task", label: "任务详情", content: "私人结果" }]);
    setup(request, () => true, load);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("目录");
    expect(load).not.toHaveBeenCalled();
    expect(screen.queryByText("私人结果")).toBeNull();
  });

  it("批准任务目录后才读取详情，详情仍须单独批准才能发送", async () => {
    const request = vi.fn().mockResolvedValueOnce(reqAct("t1", "list_tasks")).mockResolvedValueOnce(singleAction("t2", "get_task", { taskId: "goal:example" })).mockResolvedValueOnce("任务总结");
    const listGoals = vi.fn().mockResolvedValue([{ id: "example", owner: "owner", goal: "合成任务", criteria: "合成标准", status: "paused", createdAt: 1, updatedAt: 2, calls: 1, maxCalls: 4, maxTurns: 2, rounds: [{ answer: "合成任务私有结果", at: 2 }] }]);
    const load = vi.fn((calls: ReadOnlyToolCall[], approvedIds: string[]) => readTaskToolData(calls, "owner", { listGoals, listScheduled: vi.fn().mockResolvedValue([]) }, approvedIds));
    renderDialog("分析任务", request, { source: makeSource(), loadTaskData: load });
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    await waitFor(() => expect(dialog).toHaveTextContent("合成任务"));
    expect(dialog).not.toHaveTextContent("合成任务私有结果");
    expect(listGoals).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    await waitFor(() => expect(dialog).toHaveTextContent("合成任务私有结果"));
    expect(listGoals).toHaveBeenCalledTimes(2);
    expect(load.mock.calls[1][1]).toEqual(["goal:example"]);
    expect(JSON.stringify(request.mock.calls[1][0])).not.toContain("合成任务私有结果");
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    await within(dialog).findByText("任务总结");
    expect(JSON.stringify(request.mock.calls[2][0])).toContain("合成任务私有结果");
  });

  it("读取任务期间账号变化时丢弃结果且不发送", async () => {
    let current = true, finish!: (value: ReadOnlyToolData[]) => void;
    const load = vi.fn(() => new Promise<ReadOnlyToolData[]>(resolve => { finish = resolve; }));
    setup(vi.fn().mockResolvedValueOnce(reqAct("t1", "list_tasks")), () => current, load);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    current = false;
    await act(async () => finish([{ tool: "list_tasks", label: "任务摘要", content: "旧账号任务" }]));
    expect(screen.queryByText("旧账号任务")).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent("已变化");
  });

  it("停止读取任务后，迟到的快照不会展示或发送", async () => {
    let finish!: (value: ReadOnlyToolData[]) => void;
    const request = vi.fn().mockResolvedValueOnce(reqAct("t1", "list_tasks"));
    const load = vi.fn(() => new Promise<ReadOnlyToolData[]>(resolve => { finish = resolve; }));
    setup(request, () => true, load);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "停止" }));
    await act(async () => finish([{ tool: "list_tasks", label: "任务摘要", content: "迟到的任务快照" }]));
    expect(screen.queryByText("迟到的任务快照")).toBeNull();
    expect(screen.queryByRole("button", { name: "批准并继续" })).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("取消审批不会发送数据，失效后不再允许继续", async () => {
    let current = true;
    const request = vi.fn().mockResolvedValue(reqAct("c1", "read_enabled_materials"));
    const { close, view } = setup(request, () => current);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    await within(dialog).findByText("已批准资料");
    current = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    expect(request).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByRole("alert")).toHaveTextContent("已变化");
    fireEvent.click(within(dialog).getByRole("button", { name: "关闭" }));
    expect(close).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it("停止会中断请求并保留未完成片段供用户审阅，不执行其中动作", async () => {
    let signal!: AbortSignal;
    const request = vi.fn((_messages, activeSignal, onChunk) => new Promise<string>((_resolve, reject) => {
      signal = activeSignal; onChunk("未完成片段");
      activeSignal.addEventListener("abort", () => reject(new DOMException("停止", "AbortError")), { once: true });
    }));
    const { complete } = setup(request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "停止" }));
    expect(signal.aborted).toBe(true);
    expect(await screen.findByText("未完成片段")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "保存未完成片段" }));
    expect(complete).toHaveBeenCalledWith("未完成片段", [], true);
  });

  it("来源在模型请求期间变化时丢弃返回，不展示待批准数据", async () => {
    let current = true, resolve!: (value: string) => void;
    setup(vi.fn(() => new Promise<string>(done => { resolve = done; })), () => current);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    current = false;
    await act(async () => resolve(reqAct("c1", "read_enabled_materials")));
    expect(screen.queryByText("已批准资料")).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent("已变化");
  });

  it("模型追问由用户回答，确认前不会发送，预览与实际内容一致", async () => {
    const ask = singleAction("q1", "ask_user", { question: "出生时辰是否准确？", inputType: "choice", options: ["准确", "不清楚"] });
    const request = vi.fn().mockResolvedValueOnce(ask).mockResolvedValueOnce("收到补充");
    setup(request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    await within(dialog).findByText("出生时辰是否准确？");
    const approve = within(dialog).getByRole("button", { name: "批准并继续" });
    expect(approve).toBeDisabled();
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(within(within(dialog).getByRole("radiogroup", { name: "出生时辰是否准确？" })).getByRole("radio", { name: "不清楚" }));
    const preview = readPreview(dialog);
    expect(JSON.stringify(preview)).toContain("不清楚");
    fireEvent.click(approve);
    await within(dialog).findByText("收到补充");
    expect(request.mock.calls[1][0]).toEqual(preview);
  });

  it("追问期间来源变化时，用户回答不会被发送", async () => {
    let current = true;
    const request = vi.fn().mockResolvedValueOnce(singleAction("q1", "ask_user", { question: "请补充地点" }));
    setup(request, () => current);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    await screen.findByText("请补充地点");
    fireEvent.change(screen.getByLabelText("你的回答"), { target: { value: "示例地点" } });
    current = false;
    fireEvent.click(screen.getByRole("button", { name: "批准并继续" }));
    expect(screen.getByRole("alert")).toHaveTextContent("已变化");
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("档案目录与详情只读工具界面", () => {
  const id = "local:00000000-0000-4000-8000-000000000001";
  const list = { tool: "list_records" as const, label: "档案目录", content: JSON.stringify({ items: [{ recordId: id, title: "合成档案" }] }), recordIds: [id] };
  const detail = { tool: "get_record_detail" as const, label: "单条档案详情", content: "合成私人备注" };

  it("目录批准后才能读取详情；详情和实际发送使用同一预览", async () => {
    const request = vi.fn().mockResolvedValueOnce(singleAction("a", "list_records")).mockResolvedValueOnce(singleAction("b", "get_record_detail", { recordId: id })).mockResolvedValueOnce("完成");
    const load = vi.fn().mockResolvedValueOnce([list]).mockResolvedValueOnce([detail]);
    renderDialog("查看档案", request, { loadRecordData: load });
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    await within(dialog).findByText(list.content);
    expect(request).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0][1]).toEqual([]);
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    await within(dialog).findByText("合成私人备注");
    expect(load.mock.calls[1][1]).toEqual([id]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(request.mock.calls[1][0])).not.toContain("合成私人备注");
    const preview = readPreview(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    await within(dialog).findByText("完成");
    expect(request.mock.calls[2][0]).toEqual(preview);
    expect(JSON.stringify(request.mock.calls[2][0])).toContain("合成私人备注");
  });

  it("未经批准目录的猜测 ID 不会触发任何档案读取", async () => {
    const request = vi.fn().mockResolvedValueOnce(singleAction("a", "get_record_detail", { recordId: id }));
    const load = vi.fn();
    renderDialog("查看档案", request, { loadRecordData: load });
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("目录");
    expect(load).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("读取过程中切换账号会丢弃迟到结果", async () => {
    let current = true, finish!: (value: RecordToolData[]) => void;
    const request = vi.fn().mockResolvedValueOnce(singleAction("a", "list_records"));
    const load = vi.fn(() => new Promise<RecordToolData[]>(resolve => { finish = resolve; }));
    renderDialog("查看档案", request, { isCurrent: () => current, loadRecordData: load });
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    current = false;
    await act(async () => finish([list]));
    expect(screen.queryByText(list.content)).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent("已变化");
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("玄史资料只读工具界面", () => {
  const searchAct = singleAction("x1", "search_xuanshi", { query: "周公", kind: "events" });

  it("玄史检索结果经过预览批准后，才以预览中的内容发送", async () => {
    vi.spyOn(xuanshiTools, "readXuanshiToolData").mockResolvedValue([{ tool: "search_xuanshi", label: "玄史资料检索", content: JSON.stringify({ source: "随包玄史资料库", items: [{ id: "e-1", title: "周公占梦", citation: "史记·示例" }] }) }]);
    const request = vi.fn().mockResolvedValueOnce(searchAct).mockResolvedValueOnce("找到一条资料");
    renderDialog("检索玄史", request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    const approve = await within(dialog).findByRole("button", { name: "批准并继续" });
    expect(dialog).toHaveTextContent("周公占梦");
    expect(dialog).toHaveTextContent("史记·示例");
    expect(request).toHaveBeenCalledTimes(1);
    const preview = readPreview(dialog);
    fireEvent.click(approve);
    await within(dialog).findByText("找到一条资料");
    expect(request.mock.calls[1][0]).toEqual(preview);
  });

  it("读取中停止时丢弃迟到结果，不向模型发送", async () => {
    let finish!: (value: ReadOnlyToolData[]) => void;
    const load = vi.spyOn(xuanshiTools, "readXuanshiToolData").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const request = vi.fn().mockResolvedValue(searchAct);
    renderDialog("检索玄史", request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "停止" }));
    await act(async () => finish([{ tool: "search_xuanshi", label: "玄史", content: "迟到结果" }]));
    expect(screen.queryByText("迟到结果")).toBeNull();
    expect(screen.queryByRole("button", { name: "批准并继续" })).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("在同一审核路径展示新参考工具的分页结果，批准后发送同一份内容", async () => {
    const result = { tool: "browse_xuanshi", label: "玄史目录 · terms", content: '{"source":"玄史资料库","nextOffset":500,"content":"日食"}' } as const;
    const load = vi.spyOn(publicTools, "readPublicToolData").mockResolvedValue([result]);
    const request = vi.fn().mockResolvedValueOnce(singleAction("b1", "browse_xuanshi", { view: "terms", maxChars: 500 })).mockResolvedValueOnce("已读术语表");
    renderDialog("玄史术语", request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    const approve = await within(dialog).findByRole("button", { name: "批准并继续" });
    expect(load).toHaveBeenCalledWith([{ id: "b1", name: "browse_xuanshi", args: { view: "terms", maxChars: 500 } }], expect.any(AbortSignal));
    expect(dialog).toHaveTextContent("日食");
    expect(request).toHaveBeenCalledTimes(1);
    const preview = readPreview(dialog);
    fireEvent.click(approve);
    await within(dialog).findByText("已读术语表");
    expect(request.mock.calls[1][0]).toEqual(preview);
  });
});

describe("择日条件与搜索只读工具界面", () => {
  const weekend = { type: "week_day", params: { values: ["六", "日"] } };

  it("条件目录、搜索结果和单日解释均须逐轮批准才发给模型", async () => {
    const request = vi.fn().mockResolvedValueOnce(singleAction("z1", "list_zeri_conditions", { school: "huangli" }))
      .mockResolvedValueOnce(singleAction("z2", "search_zeri", { school: "huangli", start: "2026-10-17", end: "2026-10-23", conditions: weekend }))
      .mockResolvedValueOnce(singleAction("z3", "explain_zeri", { school: "huangli", at: "2026-10-17", conditions: weekend }))
      .mockResolvedValueOnce("示例回答");
    renderDialog("找示例周末", request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    const dialog = await screen.findByRole("dialog", { name: "只读工具对话" });
    expect(await within(dialog).findByText(/黄历择日条件目录/)).toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    expect(await within(dialog).findByText(/黄历择日搜索/)).toBeInTheDocument();
    expect(dialog).toHaveTextContent("2026-10-17");
    expect(request).toHaveBeenCalledTimes(2);
    const preview = readPreview(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    expect(await within(dialog).findByText(/黄历择日单日解释/)).toBeInTheDocument();
    expect(request.mock.calls[2][0]).toEqual(preview);
    fireEvent.click(within(dialog).getByRole("button", { name: "批准并继续" }));
    expect(await within(dialog).findByText("示例回答")).toBeInTheDocument();
  });

  it("停止时取消扫描并丢弃迟到数据", async () => {
    let finish!: (value: ReadOnlyToolData[]) => void, signal: AbortSignal | undefined;
    const load = vi.spyOn(zeriTools, "readZeriToolData").mockImplementation((_calls, s) => { signal = s; return new Promise(resolve => { finish = resolve; }); });
    const request = vi.fn().mockResolvedValue(singleAction("z1", "search_zeri", { school: "huangli", start: "2026-10-17", end: "2026-10-23", conditions: weekend }));
    renderDialog("找示例周末", request);
    fireEvent.click(screen.getByRole("button", { name: "开始只读工具对话" }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "停止" }));
    expect(signal?.aborted).toBe(true);
    await act(async () => finish([{ tool: "search_zeri", label: "黄历择日搜索", content: "迟到结果" }]));
    expect(screen.queryByText("迟到结果")).toBeNull();
    expect(screen.queryByRole("button", { name: "批准并继续" })).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
