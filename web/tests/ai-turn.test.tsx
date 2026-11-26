import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useAiPiTurn } from "../src/ai/useAiPiTurn";

const question = { id: "question", content: "测试问策" };

it("publishes reasoning and text separately and returns the final answer from Pi", async () => {
  const { result } = renderHook(useAiPiTurn);
  const controller = new AbortController();
  let finish!: (text: string) => void;
  const model = vi.fn((_signal, emit) => new Promise<string>(resolve => {
    finish = resolve;
    emit("甲", "先看");
    emit("乙", "命盘");
  }));
  let pending!: ReturnType<typeof result.current.send>;

  act(() => { pending = result.current.send(question, controller.signal, model); });
  await waitFor(() => expect(result.current.live).toEqual({ text: "甲乙", reasoning: "先看命盘" }));
  expect(result.current.status).toBe("streaming");

  await act(async () => {
    finish("归一化正文");
    await expect(pending).resolves.toMatchObject({
      status: "complete",
      text: "归一化正文",
      reasoning: "先看命盘",
    });
  });
  expect(model).toHaveBeenCalledTimes(1);
  expect(result.current.live).toBeNull();
});

it("retains streamed content and the original provider error when the request fails", async () => {
  const { result } = renderHook(useAiPiTurn);
  const error = new Error("result uncertain");

  await act(async () => {
    await expect(result.current.send(question, new AbortController().signal, async (_signal, emit) => {
      emit("已读到的内容", "已读到的推理");
      throw error;
    })).resolves.toMatchObject({ status: "failed", error, text: "已读到的内容", reasoning: "已读到的推理" });
  });
});

it("stops an unresponsive turn promptly and ignores late chunks across turns", async () => {
  const { result } = renderHook(useAiPiTurn);
  const first = new AbortController();
  const second = new AbortController();
  const upstream = vi.fn();
  let sendLate!: () => void;
  let pending!: ReturnType<typeof result.current.send>;

  act(() => {
    pending = result.current.send(question, first.signal, (signal, emit) => {
      signal.addEventListener("abort", upstream, { once: true });
      sendLate = () => emit("过期内容");
      return new Promise(() => {});
    });
  });
  await waitFor(() => expect(sendLate).toBeDefined());
  expect(result.current.status).toBe("submitted");
  await act(async () => {
    first.abort();
    await expect(pending).resolves.toEqual({ status: "aborted" });
  });
  expect(upstream).toHaveBeenCalledOnce();

  await act(async () => {
    const next = result.current.send({ ...question, id: "next" }, second.signal, async () => "完整正文");
    sendLate();
    await expect(next).resolves.toMatchObject({ status: "complete", text: "完整正文", reasoning: "" });
  });
  expect(result.current.live).toBeNull();
});

it("does not restore another conversation's tool activity after clearing it", async () => {
  const { result } = renderHook(useAiPiTurn);
  const controller = new AbortController();
  let pending!: ReturnType<typeof result.current.sendAgent>;
  act(() => {
    pending = result.current.sendAgent(question.id, {
      messages: [{ role: "user", content: question.content }],
      signal: controller.signal,
      reviewToolResults: true,
      tools: [{ name: "read", label: "已选资料", description: "读取资料",
        parameters: { type: "object" }, prepare: async () => ({ content: "合成资料" }) }],
      generate: async () => ({ text: "", toolCalls: [{ id: "sample", name: "read", arguments: {} }] }),
    });
  });
  await waitFor(() => expect(result.current.activity?.state.phase).toBe("approval"));
  await act(async () => {
    result.current.clearActivity();
    controller.abort();
    await pending;
  });
  expect(result.current.activity).toBeNull();
});
