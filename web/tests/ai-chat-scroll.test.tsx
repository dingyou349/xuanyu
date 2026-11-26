import { afterEach, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { AiChatStreamView } from "../src/ai/AiChatStreamView";

afterEach(() => vi.restoreAllMocks());

it("从空对话顶部开始，并在出现消息时跟随最新内容", () => {
  const scrollTo = vi.fn();
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(600);
  const originalScrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: scrollTo });
  try {
    const props = {
      chatMessages: [],
      isStreaming: false,
      streamingText: "",
      streamingReasoning: "",
    };
    const view = render(<AiChatStreamView {...props} />);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "auto" });

    view.rerender(<AiChatStreamView {...props} chatMessages={[{ id: "1", role: "user", content: "测试问题", createdAt: 0 }]} />);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 600, behavior: "smooth" });

    view.rerender(<AiChatStreamView {...props} />);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "auto" });
  } finally {
    if (originalScrollTo) Object.defineProperty(HTMLElement.prototype, "scrollTo", originalScrollTo);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  }
});
