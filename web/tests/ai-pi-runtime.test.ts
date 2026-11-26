import { describe, expect, it, vi } from "vitest";
import { createPiRun, type PiRunOptions, type PiTool } from "../src/ai/piAgentRuntime";
import type { AiAgentActivity } from "../src/ai/AiAgentRun";

const facts = "【太阳返照 · 2026】上升处女";
const tool: PiTool = {
  name: "calculate_technique",
  label: "补算太阳返照",
  description: "计算当前命盘的太阳返照",
  parameters: { type: "object", properties: { key: { const: "solarreturn" } }, required: ["key"], additionalProperties: false },
  prepare: async () => ({ content: facts }),
};

function setup(overrides: Partial<PiRunOptions> = {}) {
  const controller = new AbortController();
  const activity: AiAgentActivity[] = [];
  const seen = vi.fn();
  const generate: PiRunOptions["generate"] = async (request) => {
    request.beforeDispatch();
    seen(request.messages, request.tools);
    if (seen.mock.calls.length === 1) return { text: "", toolCalls: [
      { id: "step-1", name: tool.name, arguments: { key: "solarreturn" } },
    ] };
    request.onChunk("以返照为依据", "核对");
    return { text: "以返照为依据。", toolCalls: [] };
  };
  const run = createPiRun({
    messages: [{ role: "system", content: "依据已确认的资料。" }, { role: "user", content: "看这一年" }],
    signal: controller.signal, generate, tools: [tool],
    ...overrides,
    onActivity: state => {
      activity.push(state);
      overrides.onActivity?.(state);
    },
  });
  return { run, controller, activity, seen };
}

async function atApproval(activity: AiAgentActivity[]) {
  await vi.waitFor(() => expect(activity.at(-1)?.phase).toBe("approval"));
  return activity.at(-1)!.steps.at(-1)!;
}

describe("问策 Pi 工具回合", () => {
  it("默认将校验通过的工具结果纳入下一次请求，工具步骤仅显示状态", async () => {
    const order: string[] = [];
    const generate = vi.fn<PiRunOptions["generate"]>()
      .mockResolvedValueOnce({ text: "", toolCalls: [
        { id: "step-1", name: tool.name, arguments: { key: "solarreturn" } },
      ] })
      .mockImplementationOnce(async request => {
        order.push("请求");
        request.beforeDispatch();
        return { text: "以返照为依据。", toolCalls: [] };
      });
    const { run, activity, controller } = setup({
      generate,
      onActivity: state => {
        if (state.steps.some(step => step.state === "sent") && !order.includes("已纳入请求")) {
          order.push("已纳入请求");
        }
      },
    });
    try {
      await vi.waitFor(() => expect(generate).toHaveBeenCalledTimes(2), { timeout: 1_000 });
      await expect(run.answer).resolves.toMatchObject({ status: "complete", steps: [
        { id: "step-1", label: tool.label, state: "sent" },
      ] });
      expect(generate.mock.calls[1][0].messages).toContainEqual(expect.objectContaining({
        role: "tool", content: facts, callId: "step-1",
      }));
      expect(order).toEqual(["请求", "已纳入请求"]);
      expect(activity.every(state => state.phase !== "approval" && state.steps.every(step => step.preview === undefined))).toBe(true);
    } finally {
      controller.abort();
      await run.answer;
    }
  });

  it("自动发送前来源变化时，中止后续请求并将步骤标为未发送", async () => {
    let current = true;
    const { run, activity, controller, seen } = setup({
      isCurrent: () => current,
      onActivity: state => {
        if (state.steps.some(step => step.state === "ready")) current = false;
      },
    });
    try {
      await vi.waitFor(() => expect(activity.at(-1)?.phase).toBe("error"), { timeout: 1_000 });
      await expect(run.answer).resolves.toMatchObject({ status: "failed", steps: [
        { id: "step-1", label: tool.label, state: "error", detail: "未发送" },
      ] });
      expect(seen).toHaveBeenCalledOnce();
      expect(activity.every(state => state.steps.every(step => step.state !== "sent" && step.preview === undefined))).toBe(true);
    } finally {
      controller.abort();
      await run.answer;
    }
  });

  it("只在批准后发送预览的原文，并在下一次模型请求加入附加要求", async () => {
    const { run, activity, seen } = setup({ reviewToolResults: true });
    const approval = await atApproval(activity);
    expect(approval.preview).toBe(facts);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(run.steer("只看下半年")).toBe(true);
    expect(run.decide(approval.id, true)).toBe(true);
    expect(run.decide(approval.id, true)).toBe(false);
    await expect(run.answer).resolves.toMatchObject({
      status: "complete", text: "以返照为依据。", reasoning: "核对",
      steering: [{ content: "只看下半年" }],
    });
    expect(seen.mock.calls[1][0]).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: "tool", content: facts, callId: "step-1" }),
      expect.objectContaining({ role: "user", content: "只看下半年" }),
    ]));
    expect(activity.at(-1)?.steps.at(-1)?.state).toBe("approved");
  });

  it("拒绝后可继续回答，工具结果不会包含预览内容", async () => {
    const { run, activity, seen } = setup({ reviewToolResults: true });
    const approval = await atApproval(activity);
    run.decide(approval.id, false);
    expect((await run.answer).status).toBe("complete");
    expect(JSON.stringify(seen.mock.calls[1][0])).not.toContain(facts);
    expect(activity.at(-1)?.steps.at(-1)?.state).toBe("denied");
    expect(activity.at(-1)?.steps.at(-1)).not.toHaveProperty("preview");
  });

  it("批准等待时停止，延迟点击无法发出旧盘资料", async () => {
    const { run, activity, controller, seen } = setup({ reviewToolResults: true });
    const approval = await atApproval(activity);
    controller.abort();
    expect(run.decide(approval.id, true)).toBe(false);
    expect((await run.answer).status).toBe("aborted");
    expect(seen).toHaveBeenCalledTimes(1);
    expect(activity.at(-1)?.phase).toBe("stopped");
  });

  it("停止不响应取消的本机工具，也不采用稍后返回的内容", async () => {
    const preparing = vi.fn();
    const { run, activity, controller, seen } = setup({
      tools: [{ ...tool, prepare: () => { preparing(); return new Promise(() => {}); } }],
    });
    await vi.waitFor(() => expect(preparing).toHaveBeenCalledOnce());
    controller.abort();
    await expect(run.answer).resolves.toEqual({ status: "aborted" });
    expect(activity.at(-1)?.phase).toBe("stopped");
    expect(seen).toHaveBeenCalledTimes(1);
  }, 2_000);

  it("来源变更后，即使按下批准也不会发送已准备的旧内容", async () => {
    let current = true;
    const { run, activity, seen } = setup({ reviewToolResults: true, isCurrent: () => current });
    const approval = await atApproval(activity);
    current = false;
    expect(run.decide(approval.id, true)).toBe(false);
    await expect(run.answer).resolves.toMatchObject({ status: "failed", error: expect.any(Error) });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("保留普通对话中先显示的文本与原始失败", async () => {
    const failure = new Error("request uncertain");
    const { run } = setup({
      tools: [],
      generate: async ({ onChunk }) => { onChunk("读到的内容", "推理"); throw failure; },
    });
    await expect(run.answer).resolves.toMatchObject({
      status: "failed", text: "读到的内容", reasoning: "推理", error: failure,
    });
  });

  it("后续模型请求在开始输出前失败时，仍返回之前可见的正文", async () => {
    const failure = new Error("continuation interrupted");
    const generate = vi.fn<PiRunOptions["generate"]>()
      .mockImplementationOnce(async ({ onChunk }) => {
        onChunk("我会先读取返照。", "准备计算");
        return { text: "我会先读取返照。", toolCalls: [
          { id: "step-1", name: tool.name, arguments: { key: "solarreturn" } },
        ] };
      })
      .mockRejectedValueOnce(failure);
    const { run } = setup({ generate });
    await expect(run.answer).resolves.toMatchObject({
      status: "failed", text: "我会先读取返照。", reasoning: "准备计算", error: failure,
    });
  });

  it("停止不响应取消的模型请求并丢弃随后到达的增量", async () => {
    const started = vi.fn();
    const onText = vi.fn();
    let emitLate: (() => void) | undefined;
    const { run, controller } = setup({
      tools: [], onText,
      generate: ({ onChunk }) => {
        emitLate = () => onChunk("旧回答");
        started();
        return new Promise(() => {});
      },
    });
    await vi.waitFor(() => expect(started).toHaveBeenCalledOnce());
    controller.abort();
    await expect(run.answer).resolves.toEqual({ status: "aborted" });
    emitLate?.();
    expect(onText).not.toHaveBeenCalledWith("旧回答", "");
  }, 2_000);
});
