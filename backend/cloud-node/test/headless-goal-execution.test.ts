import { describe, expect, it, vi } from "vitest";
import { goalBudgetFailure, runHeadlessGoal, type GoalProgress } from "../src/headless/goalExecution.js";
import { newTaskBase, type GoalTask } from "../src/headless/scheduler.js";
import type { ContentModelChannel } from "../src/headless/tools/content.js";

function task(budget: Partial<GoalTask["budget"]> = {}): GoalTask {
  const base = newTaskBase(new Date("2026-10-07T08:00:00Z"), "Synthetic goal");
  return {
    ...base,
    kind: "goal",
    budget: { ...base.budget, ...budget },
    spec: {
      kind: "goal",
      goal: "Explain the supplied technique result",
      successCriteria: "Include the two requested facts",
      sourceCid: "example",
      techniques: ["xianqin"],
    },
  };
}

function setup(options: Partial<Parameters<typeof runHeadlessGoal>[0]> = {}) {
  const complete = vi.fn<ContentModelChannel["complete"]>();
  const progress = vi.fn<(state: GoalProgress) => void>();
  const abort = new AbortController();
  const channel: ContentModelChannel = { listModels: () => [], complete };
  const input = {
    task: task(),
    channel,
    selection: "local::synthetic",
    context: ["Only the selected archive facts"],
    signal: abort.signal,
    progress,
    ...options,
  };
  return { input, complete, progress, abort };
}

const verdict = (status: string, reason: string, nextStep = "") =>
  JSON.stringify({ status, reason, nextStep });

describe("v3.15 headless goal execution", () => {
  it("uses an independent criteria check, continues with feedback and reports progress", async () => {
    const { input, complete, progress } = setup({ consumedCalls: 2 });
    complete
      .mockResolvedValueOnce({ content: "Only the first requested fact" })
      .mockResolvedValueOnce({ content: verdict("continue", "Second fact is missing", "Add the second fact") })
      .mockResolvedValueOnce({ content: "Both requested facts" })
      .mockResolvedValueOnce({ content: verdict("done", "Both requested facts are present") });

    const result = await runHeadlessGoal(input);
    expect(result).toMatchObject({
      ok: true, outcome: "done", content: "Both requested facts", summary: "Both requested facts are present",
      spent: { turns: 2, calls: 6, costUsd: null, costUnpriced: true },
    });
    expect(complete).toHaveBeenCalledTimes(4);
    expect(complete.mock.calls.every(([request]) => request.signal === input.signal)).toBe(true);
    const messages = complete.mock.calls.map(([request]) => request.messages.map(({ content }) => content).join("\n"));
    expect(messages[0]).toContain("Only the selected archive facts");
    expect(messages[1]).toContain("Include the two requested facts");
    expect(messages[1]).toContain("Only the first requested fact");
    expect(messages[2]).toContain("Add the second fact");
    expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({
      phase: "judge", verdict: "done", spent: expect.objectContaining({ calls: 6, turns: 2 }),
    }));
  });

  it("reserves both writer and judge calls after already consumed reads and diagnostics", async () => {
    const { input, complete } = setup({ task: task({ maxCalls: 3 }), consumedCalls: 2 });
    expect(goalBudgetFailure(input.task, 2)).toContain("调用次数");
    expect(await runHeadlessGoal(input)).toMatchObject({
      ok: false, outcome: "failed", error: expect.stringContaining("调用次数"), spent: { calls: 2, turns: 0 },
    });
    expect(complete).not.toHaveBeenCalled();
  });

  it("allows a verdict on the last turn but forbids another generation", async () => {
    const { input, complete } = setup({ task: task({ maxTurns: 1 }) });
    complete
      .mockResolvedValueOnce({ content: "A partial deliverable" })
      .mockResolvedValueOnce({ content: verdict("continue", "Still incomplete", "Supply missing fact") });
    expect(await runHeadlessGoal(input)).toMatchObject({
      ok: false, outcome: "failed", error: expect.stringContaining("轮数"), content: "A partial deliverable",
      spent: { turns: 1, calls: 2 },
    });
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it("keeps the cumulative turn and call budgets when resuming an interrupted goal", async () => {
    const { input, complete } = setup({
      task: task({ maxTurns: 2, maxCalls: 5 }),
      spent: { turns: 1, calls: 3, costUsd: 0.01, measuredCostUsd: 0.01, costUnpriced: false },
      pricing: { inputPerMillionUsd: 10, outputPerMillionUsd: 100 },
      priorDraft: "The saved partial result",
    });
    const usage = { input_tokens: 100, output_tokens: 50, total_tokens: 150 };
    complete.mockResolvedValueOnce({ content: "Finished saved work", usage })
      .mockResolvedValueOnce({ content: verdict("done", "The saved work is complete"), usage });
    const result = await runHeadlessGoal(input);
    expect(result).toMatchObject({
      ok: true, outcome: "done", spent: { turns: 2, calls: 5, costUnpriced: false },
    });
    expect(result.spent.costUsd).toBeCloseTo(0.022);
    expect(complete.mock.calls[0]![0].messages[1]!.content).toContain("The saved partial result");
  });

  it("resumes a durable draft by judging it without charging the already consumed turn twice", async () => {
    const goal = task({ maxTurns: 1, maxCalls: 2 });
    goal.goalCheckpoint = { phase: "judge", selectedFacts: "Only the saved facts from the previous generation" };
    const { input, complete } = setup({
      task: goal,
      spent: { turns: 1, calls: 1, costUsd: null, measuredCostUsd: 0, costUnpriced: true },
      priorDraft: "The saved draft from the last permitted generation",
    });
    complete.mockResolvedValueOnce({ content: verdict("done", "The saved draft meets the criteria") });
    expect(await runHeadlessGoal(input)).toMatchObject({
      ok: true, outcome: "done", spent: { turns: 1, calls: 2 },
    });
    expect(complete).toHaveBeenCalledTimes(1);
    const message = complete.mock.calls[0]![0].messages[1]!.content;
    expect(message).toContain("The saved draft");
    expect(message).toContain("Only the saved facts from the previous generation");
    expect(message).not.toContain("Only the selected archive facts");
  });

  it("retains a durable successful verdict without retrying the model after the last call", async () => {
    const goal = task({ maxTurns: 1, maxCalls: 2 });
    goal.goalCheckpoint = { phase: "done", reason: "Criteria are met" };
    const { input, complete } = setup({
      task: goal,
      spent: { turns: 1, calls: 2, costUsd: null, measuredCostUsd: 0, costUnpriced: true },
      priorDraft: "Verified final result",
    });
    expect(await runHeadlessGoal(input)).toMatchObject({
      ok: true, outcome: "done", content: "Verified final result", summary: "Criteria are met", spent: { turns: 1, calls: 2 },
    });
    expect(complete).not.toHaveBeenCalled();
  });

  it("waits after two invalid or blocked checks and never treats the draft as verified", async () => {
    const { input, complete } = setup();
    complete
      .mockResolvedValueOnce({ content: "The author claims done" })
      .mockResolvedValueOnce({ content: "Not a JSON verdict" })
      .mockResolvedValueOnce({ content: "Still no additional evidence" })
      .mockResolvedValueOnce({ content: verdict("blocked", "Needs another fact") });
    expect(await runHeadlessGoal(input)).toMatchObject({
      ok: false, outcome: "waiting", content: "Still no additional evidence", error: "Needs another fact",
      spent: { turns: 2, calls: 4 },
    });
  });

  it("charges actual model usage and stops before the judge once the launch consumes the cap", async () => {
    const { input, complete } = setup({
      task: task({ maxCostUsd: 0.1 }), pricing: { inputPerMillionUsd: 20, outputPerMillionUsd: 200 },
    });
    complete.mockResolvedValueOnce({ content: "Draft", usage: { prompt_tokens: 1000, completion_tokens: 400 } });
    expect(await runHeadlessGoal(input)).toMatchObject({
      ok: false, outcome: "failed", error: expect.stringContaining("费用"), content: "Draft",
      spent: { turns: 1, calls: 1, costUsd: 0.1, measuredCostUsd: 0.1, costUnpriced: false },
    });
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("keeps cost unknown when one reply omits usage and retains the measured portion", async () => {
    const { input, complete } = setup({ pricing: { inputPerMillionUsd: 10, outputPerMillionUsd: 100 } });
    complete.mockResolvedValueOnce({ content: "Complete result", usage: { prompt_tokens: 1000, completion_tokens: 10 } })
      .mockResolvedValueOnce({ content: verdict("done", "Criteria are met") });
    const result = await runHeadlessGoal(input);
    expect(result).toMatchObject({
      ok: true, outcome: "done", spent: { turns: 1, calls: 2, costUsd: null, costUnpriced: true },
    });
    expect(result.spent.measuredCostUsd).toBeCloseTo(0.011);
  });

  it("accounts for the judge and stops with the observed cost above its target", async () => {
    const { input, complete } = setup({
      task: task({ maxCostUsd: 0.1 }), pricing: { inputPerMillionUsd: 20, outputPerMillionUsd: 200 },
    });
    const usage = { prompt_tokens: 1000, completion_tokens: 200 };
    complete.mockResolvedValueOnce({ content: "Complete deliverable", usage })
      .mockResolvedValueOnce({ content: verdict("done", "The goal is met"), usage });
    const result = await runHeadlessGoal(input);
    expect(result).toMatchObject({
      ok: false, outcome: "failed", error: expect.stringContaining("超出"), spent: { turns: 1, calls: 2, costUnpriced: false },
    });
    expect(result.spent.costUsd).toBeCloseTo(0.12);
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it("counts both failed provider attempts and stops after two consecutive failures", async () => {
    const { input, complete } = setup();
    complete.mockRejectedValue(new Error("Synthetic provider failure with private details"));
    const result = await runHeadlessGoal(input);
    expect(result).toMatchObject({
      ok: false, outcome: "failed", error: "模型连续两轮未能生成可用结果", spent: { turns: 2, calls: 2, costUsd: null },
    });
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it("counts the attempted call and propagates abort without running another check", async () => {
    const { input, complete, progress, abort } = setup();
    const reason = new Error("synthetic pause");
    complete.mockImplementationOnce(async () => {
      abort.abort(reason);
      return { content: "Late result" };
    });
    await expect(runHeadlessGoal(input)).rejects.toBe(reason);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({
      phase: "generate", spent: expect.objectContaining({ calls: 1, turns: 1 }),
    }));
  });
});
