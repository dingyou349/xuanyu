import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { KinastroNativePanel } from "../src/renderers/shusuan/KinastroNativePanel";

afterEach(() => vi.unstubAllGlobals());

it("剪贴板不可用时显示悬浮失败提示，不误报复制成功", async () => {
  vi.stubGlobal("navigator", { clipboard: undefined });
  const { container } = render(<KinastroNativePanel school="beiji" chart={{ result: { beiji: { year: "甲子" }, snapshot: "实际快照" } }} />);
  fireEvent.click(screen.getByRole("button", { name: "复制快照" }));
  const notice = await screen.findByText("复制失败，请使用“显示全文”手动选择");
  expect(notice.closest(".xy-toast-stack")?.parentElement).toBe(document.body);
  expect(container.contains(notice)).toBe(false);
  expect(screen.queryByText("原生快照已复制")).toBeNull();
});
