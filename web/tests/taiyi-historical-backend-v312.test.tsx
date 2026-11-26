import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";
import fixture from "./fixtures/taiyi-historical-v312.json";

const api = vi.hoisted(() => ({ publicApi: vi.fn() }));
vi.mock("../src/api", () => api);
const chart = (index: number) => ({ kind: "taiyi", params: fixture.cases[index].params, result: fixture.cases[index].result });
beforeEach(() => { api.publicApi.mockReset(); });
describe("v3.12 Taiyi historical backend results", () => {
  it.each(fixture.cases.map((item, index) => [item.date, index] as const))("renders the real %s result when the local preview cannot compute it", async (_date, index) => {
    api.publicApi.mockResolvedValue({ result: fixture.cases[index].result });
    render(<TaiYiNativeBoard chart={chart(index)} />);
    await screen.findByLabelText("太乙概览");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body.textContent).toContain(fixture.cases[index].date);
    fireEvent.click(screen.getByRole("tab", { name: "十六宫" }));
    expect((await screen.findByRole("table", { name: "太乙十六宫" })).querySelectorAll("tbody tr")).toHaveLength(17);
  });

  it("does not display the previous historical chart while the next chart is loading", async () => {
    let finish: ((value: unknown) => void) | undefined;
    api.publicApi.mockResolvedValueOnce({ result: fixture.cases[1].result }).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(<TaiYiNativeBoard chart={chart(1)} />);
    await screen.findByLabelText("太乙概览");
    view.rerender(<TaiYiNativeBoard chart={chart(2)} />);
    expect(screen.queryByLabelText("太乙概览")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("正在读取太乙结果");
    await act(async () => finish?.({ result: fixture.cases[2].result }));
    await screen.findByLabelText("太乙概览");
    expect(document.body.textContent).toContain("10001-03-15");
    expect(document.body.textContent).not.toContain("-0044-03-15");
  });

  it("reports an unavailable real result instead of displaying an unsupported local preview", async () => {
    api.publicApi.mockRejectedValue(Error("核心服务暂时不可用"));
    render(<TaiYiNativeBoard chart={{ kind: "taiyi", params: fixture.cases[1].params }} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("核心服务暂时不可用");
    expect(screen.queryByLabelText("太乙概览")).toBeNull();
  });
});
