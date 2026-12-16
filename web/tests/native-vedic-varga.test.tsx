import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("../src/renderers/vedic/VedicSettingsSidebar", () => ({
  VedicSettingsSidebar: ({ onVargaChange, onFieldsChange }: any) => (
    <div>
      <button onClick={() => onVargaChange("D9")}>Select D9</button>
      <button onClick={() => onFieldsChange({ indiaAyanamsa: "raman" })}>Select Raman</button>
    </div>
  ),
}));
vi.mock("../src/renderers/vedic/VedicDashaDeck", () => ({
  VedicDashaDeck: () => <div data-testid="deck" />,
}));
vi.mock("../src/renderers/vedic/VedicSouthChart", () => ({
  VedicSouthChart: ({ chartObj, chartnum }: any) => (
    <div data-testid="chart-geometry" data-varga={chartnum}>
      {String(chartObj?.chart?.objects?.[0]?.lon ?? "missing")}
    </div>
  ),
}));
vi.mock("../src/renderers/vedic/VedicNorthChart", () => ({
  VedicNorthChart: () => <div />,
}));
vi.mock("../src/renderers/vedic/VedicEastChart", () => ({
  VedicEastChart: () => <div />,
}));

import { VedicStudio } from "../src/renderers/vedic/VedicStudio";
import { enterVedicProMode } from "./helpers/vedic";

describe("VedicStudio uses native varga and parameters", () => {
  it("recalculates D9 natively without displaying synthetic planetary coordinates", () => {
    const onRecalculate = vi.fn();
    const chart = {
      kind: "india",
      params: { date: "2000-01-01", time: "12:00:00", hsys: "W", chartnum: 1 },
    };
    const d1 = { params: { chartnum: 1 }, chart: { objects: [{ id: "Sun", lon: 10.42 }] } };
    const { rerender } = render(<VedicStudio chart={chart} result={d1} onRecalculate={onRecalculate} />);
    expect(screen.getByLabelText("当前印占盘面")).toHaveTextContent("D1");
    expect(screen.getByTestId("chart-geometry")).toHaveTextContent("10.42");
    expect(screen.getByLabelText("当前印占盘面")).toHaveTextContent("D1");
    enterVedicProMode(true);
    fireEvent.click(screen.getByText("Select D9"));
    expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({ chartnum: 9 }));
    expect(screen.getByTestId("chart-geometry")).toHaveAttribute("data-varga", "1");
    expect(screen.getByTestId("chart-geometry")).toHaveTextContent("10.42");
    expect(screen.getByRole("status")).toHaveTextContent("D9");

    const d9 = { params: { chartnum: 9 }, chart: { objects: [{ id: "Sun", lon: 244.22 }] } };
    rerender(<VedicStudio chart={chart} result={d9} onRecalculate={onRecalculate} />);
    expect(screen.getByLabelText("当前印占盘面")).toHaveTextContent("D9");
    expect(screen.getByTestId("chart-geometry")).toHaveAttribute("data-varga", "9");
    expect(screen.getByTestId("chart-geometry")).toHaveTextContent("244.22");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("propagates ayanamsa selection to native recomputation", () => {
    const onRecalculate = vi.fn();
    render(<VedicStudio
      chart={{ params: { date: "2026-10-10", indiaAyanamsa: "lahiri" } }}
      result={{ params: { chartnum: 1 }, chart: { objects: [] } }}
      onRecalculate={onRecalculate}
    />);
    enterVedicProMode(true);
    fireEvent.click(screen.getByText("Select Raman"));
    expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({
      indiaAyanamsa: "raman", date: "2026-10-10",
    }));
  });
});
