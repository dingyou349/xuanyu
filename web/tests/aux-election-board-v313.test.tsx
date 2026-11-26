import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/renderers/election/ElectionPanel", () => ({
  ElectionPanel: ({ active, referenceLayout }: any) => {
    const [text, setText] = React.useState("");
    return <div data-testid="election-panel" data-active={String(active)} data-reference={String(referenceLayout)}>
      <input aria-label="择日测试输入" value={text} onChange={event => setText(event.target.value)} />
    </div>;
  },
}));

import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";
const chart = { kind: "germany", name: "样本", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 }, result: { chart: { objects: [] } } } as any;

describe("择日辅盘入口", () => {
  it("切换辅盘时保留当前输入，切换来源命盘后重新初始化", async () => {
    const view = render(<AuxiliaryChartBoard chart={chart} variant="electional" />);
    expect(await screen.findByTestId("election-panel")).toHaveAttribute("data-reference", "true");
    fireEvent.change(screen.getByLabelText("择日测试输入"), { target: { value: "事件草稿" } });
    view.rerender(<AuxiliaryChartBoard chart={chart} variant="dice" />);
    await waitFor(() => expect(screen.getByTestId("election-panel")).toHaveAttribute("data-active", "false"));
    expect(screen.getByTestId("election-panel")).not.toBeVisible();
    view.rerender(<AuxiliaryChartBoard chart={chart} variant="electional" />);
    await waitFor(() => expect(screen.getByTestId("election-panel")).toHaveAttribute("data-active", "true"));
    expect(screen.getByLabelText("择日测试输入")).toHaveValue("事件草稿");
    view.rerender(<AuxiliaryChartBoard chart={{ ...chart, params: { ...chart.params, date: "1991-01-01" } }} variant="electional" />);
    expect(screen.getByLabelText("择日测试输入")).toHaveValue("");
  });
});
