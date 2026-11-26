import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AiConversationHistory } from "../src/ai/AiConversationHistory";

it("explains that storage-limited edits are kept locally and can be retried", () => {
  const retry = vi.fn();
  render(<AiConversationHistory sessions={[]} activeId={null} onNew={() => {}} onSelect={() => {}} onSetFlags={() => {}}
    sync={{ sessions: [], pendingCount: 1, status: "limit-reached", conflictCount: 0 }} onRetry={retry} />);
  expect(screen.getByRole("status")).toHaveTextContent("上限");
  expect(screen.getByRole("status")).toHaveTextContent("本机");
  fireEvent.click(screen.getByRole("button", { name: "重试同步" }));
  expect(retry).toHaveBeenCalledOnce();
});
