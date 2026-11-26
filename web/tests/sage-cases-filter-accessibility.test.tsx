import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SageCasesSection } from "../src/profile/SageCasesSection";
import { triggerHaptic } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({ triggerHaptic: vi.fn() }));

describe("先贤案例分类选择", () => {
  it("方向键切换与重复激活保留筛选、搜索和导入操作", async () => {
    const onImport = vi.fn();
    const onChart = vi.fn();
    const onActive = vi.fn();
    render(<SageCasesSection onSelectForChart={onChart} onSetAsActiveProfile={onActive}
      onImportToMyProfiles={onImport} />);

    const group = screen.getByRole("radiogroup", { name: "先贤案例分类筛选" });
    const all = within(group).getByRole("radio", { name: "全部先贤" });
    const east = within(group).getByRole("radio", { name: "东方典籍名盘" });
    const west = within(group).getByRole("radio", { name: "西方星占泰斗" });
    const radios = within(group).getAllByRole("radio");
    expect(radios.filter((radio) => radio.tabIndex === 0)).toEqual([all]);
    all.focus();
    fireEvent.keyDown(all, { key: "ArrowRight" });
    await waitFor(() => expect(east).toHaveFocus());
    expect(east).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("朱元璋")).toBeInTheDocument();
    expect(screen.queryByText("阿尔伯特·爱因斯坦")).not.toBeInTheDocument();
    expect(radios.filter((radio) => radio.tabIndex === 0)).toEqual([east]);

    vi.mocked(triggerHaptic).mockClear();
    fireEvent.click(east);
    expect(triggerHaptic).toHaveBeenCalledWith("selection");
    expect(east).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("朱元璋")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox", { name: "搜索先贤案例" }), {
      target: { value: "朱元璋" },
    });
    const zhu = screen.getByText("朱元璋").closest("article")!;
    fireEvent.click(within(zhu).getByRole("button", { name: "以此先贤排盘 ↗" }));
    fireEvent.click(within(zhu).getByRole("button", { name: "设为主档案" }));
    fireEvent.click(within(zhu).getByRole("button", { name: "＋ 导入至我的档案" }));
    expect(onChart).toHaveBeenCalledOnce();
    expect(onActive).toHaveBeenCalledOnce();
    expect(onImport).toHaveBeenCalledOnce();
    expect(onImport.mock.calls[0][0].nameZh).toBe("朱元璋");
    expect(within(zhu).getByRole("button", { name: "✓ 已导入" })).toBeDisabled();
    fireEvent.click(west);
    expect(screen.getByText("未找到相关先贤案例")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重置所有筛选" }));
    expect(all).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("searchbox", { name: "搜索先贤案例" })).toHaveValue("");
    expect(screen.getByText("朱元璋")).toBeInTheDocument();
    expect(screen.getByText("阿尔伯特·爱因斯坦")).toBeInTheDocument();
  });
});
