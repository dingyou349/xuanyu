import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NativeResultTable } from "../src/renderers/shared/NativeResultTable";
import { Table } from "../src/components/ui/table";

const columns = [{ key: "name", title: "名称" }, { key: "value", title: "数值", numeric: true }];
const rows = Array.from({ length: 125 }, (_, i) => ({ name: `条目${i + 1}`, value: i }));

describe("共享资料表展示契约", () => {
  it("窄栏表保留表名，并移除横向滚动区域的额外焦点", () => {
    render(<Table density="compact" fitToPane aria-label="四角对比">
      <thead><tr><th scope="col">角点</th></tr></thead>
      <tbody><tr><td>上升</td></tr></tbody>
    </Table>);
    expect(screen.getByRole("table", { name: "四角对比" })).toHaveAttribute("data-table-fit", "true");
    expect(screen.queryByRole("region", { name: /四角对比.*滚动/ })).not.toBeInTheDocument();
  });
  it("分页到末页后收缩结果仍保持有效页和首尾按钮状态", () => {
    const view = render(<NativeResultTable title="样本" columns={columns} rows={rows} />);
    fireEvent.click(screen.getByRole("button", { name: "末页" }));
    expect(screen.getByRole("status")).toHaveTextContent("第 101–125 行，共 125 行");
    expect(screen.getByRole("button", { name: "下一页" })).toBeDisabled();
    view.rerender(<NativeResultTable title="样本" columns={columns} rows={rows.slice(0, 60)} />);
    expect(screen.getByRole("status")).toHaveTextContent("第 51–60 行，共 60 行");
    fireEvent.click(screen.getByRole("button", { name: "首页" }));
    expect(screen.getByRole("button", { name: "上一页" })).toBeDisabled();
  });

  it("空结果保留表头并说明状态，非法页长仍能显示有限行", () => {
    const view = render(<NativeResultTable title="样本" columns={columns} rows={[]} pageSize={0} />);
    expect(screen.getByRole("columnheader", { name: "名称" })).toBeInTheDocument();
    expect(screen.getByText("暂无数据")).toBeInTheDocument();
    view.rerender(<NativeResultTable title="样本" columns={columns} rows={rows} pageSize={NaN} />);
    expect(within(screen.getByRole("table", { name: "样本" })).getByText("条目1")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /样本.*滚动/ })).toHaveAttribute("tabindex", "0");
  });
});
