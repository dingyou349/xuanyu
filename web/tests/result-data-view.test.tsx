import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataView } from "../src/ModuleResults";

describe("结果数据视图", () => {
  it("保留缺失值、空值和不可显示字段的处理", () => {
    const { rerender } = render(<DataView value={null} />);
    expect(screen.getByText("未提供")).toBeInTheDocument();
    rerender(<DataView value={[]} />);
    expect(screen.getByText("无条目")).toBeInTheDocument();
    rerender(<DataView value={{ snapshot: "不展示", title: "真实结果", aiPrompt: "不展示" }} label="测试" />);
    expect(screen.getByRole("table", { name: "测试字段表" })).toBeInTheDocument();
    expect(screen.getByText("真实结果")).toBeInTheDocument();
    expect(screen.queryByText("不展示")).not.toBeInTheDocument();
  });

  it("按需展开超过二十条的结果，保留后续数据", async () => {
    render(<DataView label="测试" value={Array.from({ length: 22 }, (_, i) => ({ name: `条目 ${i + 1}` }))} />);
    expect(screen.getByRole("table", { name: "测试数据表" })).toBeInTheDocument();
    expect(screen.getByText("条目 20")).toBeInTheDocument();
    expect(screen.queryByText("条目 21")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("展开剩余 2 条"));
    await waitFor(() => expect(screen.getByText("条目 22")).toBeInTheDocument());
  });

  it("深层字段可继续展开", async () => {
    render(<DataView value={{ a: { b: { c: { d: { e: { title: "深层值" } } } } } }} />);
    expect(screen.queryByText("深层值")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("展开更多字段"));
    await waitFor(() => expect(screen.getByText("深层值")).toBeInTheDocument());
  });
});
