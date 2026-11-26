import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ResultToolbar } from "../src/renderers/result-shell/ResultToolbar";

vi.mock("../src/platform/aiExport", () => ({
  buildAiExportDocument: () => ({ text: "结果", fileName: "结果.txt" }),
  copyAiExportText: vi.fn(async () => true),
  downloadAiExportText: vi.fn(() => true),
}));

afterEach(() => vi.useRealTimers());

it("结果导出反馈悬浮显示并在三秒后消失", () => {
  vi.useFakeTimers();
  const { container } = render(<ResultToolbar kind="taiyi" conclusionText="结果" />);
  fireEvent.click(screen.getByRole("button", { name: "导出 TXT" }));
  const notice = screen.getByText("已导出 结果.txt");
  expect(notice.closest(".xy-toast-stack")?.parentElement).toBe(document.body);
  expect(container.contains(notice)).toBe(false);
  act(() => vi.advanceTimersByTime(2999));
  expect(notice).toBeVisible();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.queryByText("已导出 结果.txt")).toBeNull();
});
