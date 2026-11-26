import { render, screen, act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  XQToastProvider as ToastProvider,
  useXQToast as useToast,
  XQEmptyState as EmptyState,
  XQSkeleton as Skeleton,
} from "../src/components/xq-ui";

function Trigger() {
  const toast = useToast();
  return <button onClick={() => toast("已保存")}>触发</button>;
}

describe("feedback", () => {
  it("shows and hides a toast", async () => {
    vi.useFakeTimers();
    render(<ToastProvider><Trigger /></ToastProvider>);
    act(() => screen.getByRole("button", { name: "触发" }).click());
    expect(screen.getByRole("status")).toHaveTextContent("已保存");
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.queryByRole("status")).toBeNull();
    vi.useRealTimers();
  });
  it("EmptyState renders action", () => {
    render(<EmptyState title="暂无档案" description="先录入生辰" action={<button>新建</button>} />);
    expect(screen.getByRole("heading", { name: "暂无档案" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "新建" })).toBeTruthy();
  });
  it("Skeleton exposes busy state", () => {
    render(<Skeleton lines={3} />);
    expect(screen.getByTestId("xy-skeleton")).toHaveAttribute("aria-busy", "true");
  });
});
