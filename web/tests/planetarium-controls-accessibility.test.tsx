import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PlanetariumBabylon from "../src/planetarium/PlanetariumBabylon";

vi.mock("../src/planetarium/PlanetariumRenderer", () => ({
  default: class {}, asterismColor: () => null, toSkyVector: () => null, toSkyVectorInto: () => null,
}));

beforeEach(() => {
  localStorage.clear();
  // The runtime implements these lifecycle methods, while React's base type marks them optional.
  const lifecycle = PlanetariumBabylon.prototype as unknown as {
    componentDidMount(): void;
    componentDidUpdate(): void;
    componentWillUnmount(): void;
  };
  vi.spyOn(lifecycle, "componentDidMount").mockImplementation(() => {});
  vi.spyOn(lifecycle, "componentDidUpdate").mockImplementation(() => {});
  vi.spyOn(lifecycle, "componentWillUnmount").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("天文馆三维控制", () => {
  it("按小时和日期步进可跨越闰日并回到原时刻", () => {
    vi.spyOn(PlanetariumBabylon.prototype as any, "requestState").mockImplementation(() => {});
    render(<PlanetariumBabylon fields={{ date: { value: "2024-02-28" }, time: { value: "23:30:00" }, zone: { value: "+08:00" } }} />);

    fireEvent.click(screen.getByRole("button", { name: "+1时" }));
    expect(screen.getByRole("button", { name: "修改观测时间，当前 2024-02-29 00:30:00" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "+1日" }));
    expect(screen.getByRole("button", { name: "修改观测时间，当前 2024-03-01 00:30:00" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "-1日" }));
    fireEvent.click(screen.getByRole("button", { name: "-1时" }));
    expect(screen.getByRole("button", { name: "修改观测时间，当前 2024-02-28 23:30:00" })).toBeInTheDocument();
  });

  it("观察模式与播放速度支持方向键，暂停保留独立操作", async () => {
    render(<PlanetariumBabylon fields={{}} />);
    const views = screen.getByRole("radiogroup", { name: "观察模式" });
    const ground = within(views).getByRole("radio", { name: "地表观测" });
    const orbit = within(views).getByRole("radio", { name: "天球外观" });
    expect(ground).toBeChecked();
    await act(async () => { ground.focus(); });
    fireEvent.keyDown(ground, { key: "ArrowRight" });
    await waitFor(() => expect(orbit).toHaveFocus());
    expect(orbit).toBeChecked();

    const speeds = screen.getByRole("radiogroup", { name: "时间播放速度" });
    const one = within(speeds).getByRole("radio", { name: "1x" });
    const sixty = within(speeds).getByRole("radio", { name: "60x" });
    fireEvent.click(one);
    expect(one).toBeChecked();
    await act(async () => { one.focus(); });
    fireEvent.keyDown(one, { key: "ArrowRight" });
    await waitFor(() => expect(sixty).toHaveFocus());
    expect(sixty).toBeChecked();
    const pause = screen.getByRole("button", { name: "暂停" });
    expect(pause).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(pause);
    expect(pause).toHaveAttribute("aria-pressed", "true");
    expect(sixty).not.toBeChecked();
  });

  it("恒星图层状态控制共享星等滑块，键盘可调整数值", () => {
    render(<PlanetariumBabylon fields={{}} />);
    const stars = screen.getByRole("button", { name: "恒星" });
    const slider = screen.getByRole("slider", { name: "星等上限" });
    expect(stars).toHaveAttribute("aria-pressed", "false");
    expect(slider).toBeDisabled();
    fireEvent.click(stars);
    expect(stars).toHaveAttribute("aria-pressed", "true");
    expect(slider).toBeEnabled();
    const before = Number(slider.getAttribute("aria-valuenow"));
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(Number(slider.getAttribute("aria-valuenow"))).toBeCloseTo(before + 0.1);
    expect(screen.getByRole("button", { name: "角距测量" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "角距测量" }));
    expect(screen.getByRole("button", { name: "角距测量·开" })).toHaveAttribute("aria-pressed", "true");
  });
});
