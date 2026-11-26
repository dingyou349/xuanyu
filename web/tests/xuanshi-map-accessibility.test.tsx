import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import XuanShiMap from "../src/xuanshi/XuanShiMap";

vi.mock("../src/xuanshi/dataService", () => ({
  fetchMap: async () => {
    const points = Array.from({ length: 51 }, (_, index) => ({
      modern: `城市${String(index + 1).padStart(2, "0")}`,
      count: 51 - index,
      lat: 35,
      lng: 110,
    }));
    return { points, total: points.length, all_total: points.length };
  },
}));

describe("玄学地图的完整城市列表", () => {
  it("超过前 50 个的地图点也能通过键盘到达和选择", async () => {
    const onSelectPoint = vi.fn();
    render(<XuanShiMap onSelectPoint={onSelectPoint} />);

    await screen.findByRole("button", { name: /城市01/ });
    expect(screen.queryByRole("button", { name: /城市51/ })).not.toBeInTheDocument();
    const expand = screen.getByRole("button", { name: "展开其余 1 座城市" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expand.focus();
    expect(expand).toHaveFocus();
    fireEvent.click(expand);
    expect(expand).toHaveAttribute("aria-expanded", "true");

    const city = screen.getByRole("button", { name: /城市51/ });
    city.focus();
    expect(city).toHaveFocus();
    fireEvent.click(city);
    expect(onSelectPoint).toHaveBeenCalledWith(expect.objectContaining({ modern: "城市51" }));
    expect(city).toHaveAttribute("aria-pressed", "true");
  });
});
