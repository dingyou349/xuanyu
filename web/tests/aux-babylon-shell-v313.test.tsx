import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";

describe("巴比伦辅盘外层", () => {
  it("直接进入巴比伦时只显示该工作台，隐藏无效的通用结果工具条与重复标题", async () => {
    render(<AuxiliaryChartBoard chart={{ kind: "germany", result: {} }} variant="babylonian" />);
    expect(await screen.findByLabelText("巴比伦占星面板")).toBeInTheDocument();
    expect(screen.queryByRole("toolbar", { name: "结果工具条" })).not.toBeInTheDocument();
    expect(screen.queryByText("辅盘 · 原生结果")).not.toBeInTheDocument();
  });
});
