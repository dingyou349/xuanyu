import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { XianQinPanel } from "../src/renderers/xianqin/XianQinPanel";
import { getYanqinSettings } from "../src/platform/yanqin/yanqinStore.js";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";

const native = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/tauriBridge", () => ({ invokeUniversalBackendRpc: native }));
vi.mock("../src/renderers/xianqin/XianQinCaseArchive", () => ({
  XianQinCaseArchive: ({ onLoad, onClearLoaded }: any) => <div>
    <button onClick={() => onLoad({ recordId: "case", name: "旧事盘", ft: null, cast: null, mq: null, lunarMonth: null, settings: getYanqinSettings(), sub: "stars" })}>载入测试事盘</button>
    <button onClick={onClearLoaded}>返回测试当前盘</button>
  </div>,
}));

const chart = (date: string, gender = "female") => ({
  params: { date, time: "10:00:00", zone: "+08:00", gender },
});
const response = (marker: string) => ({ ResultCode: 0, Result: {
  snapshot: `主盘 ${marker}`,
  sections: [
    { title: "三星·元辰", rows: [{ label: "元辰禽", value: marker }] },
    { title: "大限", rows: [{ label: "行限方向", value: `方向 ${marker}` }] },
    { title: "流年小限", rows: [{ label: "1岁", value: `流年 ${marker}` }] },
    { title: "神煞·待校", rows: [{ label: "孤辰", value: `神煞 ${marker}` }] },
  ],
} });
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

beforeEach(() => { native.mockReset(); });

describe("演禽 3.13.2 主盘", () => {
  it("按真实输入加载星禽与运限，并在两个页签复用同一结果", async () => {
    native.mockResolvedValue(response("女命元辰"));
    render(<XianQinPanel chart={chart("1988-04-30")} />);
    expect(native).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "星禽" }));
    expect(await screen.findByText("女命元辰")).toBeTruthy();
    await waitFor(() => expect(collectMountedAiSnapshots().find((item) => item.id === "xianqin.main")?.text).toBe("主盘 女命元辰"));
    expect(native).toHaveBeenCalledWith("mingother/xianqin/main", {
      date: "1988-04-30", time: "10:00:00", zone: "+08:00", gender: "female",
    });
    fireEvent.click(screen.getByRole("tab", { name: "运限" }));
    expect(screen.getByText("方向 女命元辰")).toBeTruthy();
    expect(screen.getByText("流年 女命元辰")).toBeTruthy();
    expect(screen.getByText("神煞 女命元辰")).toBeTruthy();
    expect(native).toHaveBeenCalledTimes(1);
  });

  it("输入换人和载入事盘时立即隐藏旧结果，忽略迟到响应", async () => {
    const first = deferred<any>();
    const second = deferred<any>();
    native.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockResolvedValue(response("当前"));
    const view = render(<XianQinPanel chart={chart("1988-04-30")} />);
    fireEvent.click(screen.getByRole("tab", { name: "星禽" }));
    view.rerender(<XianQinPanel chart={chart("1990-01-01", "male")} />);
    await waitFor(() => expect(native).toHaveBeenCalledTimes(2));
    await act(async () => { second.resolve(response("新盘")); });
    expect(await screen.findByText("新盘")).toBeTruthy();
    await act(async () => { first.resolve(response("旧盘")); });
    expect(screen.queryByText("旧盘")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "载入测试事盘" }));
    expect(screen.queryByText("新盘")).toBeNull();
    expect(screen.getByText(/事盘未保存主命盘/)).toBeTruthy();
    await waitFor(() => expect(collectMountedAiSnapshots().find((item) => item.id === "xianqin.main")).toBeUndefined());
    fireEvent.click(screen.getByRole("button", { name: "返回测试当前盘" }));
    expect(await screen.findByText("当前")).toBeTruthy();
  });

  it("缺少资料时不猜测，服务失败后可重试", async () => {
    const view = render(<XianQinPanel chart={{ params: { date: "1988-04-30", time: "10:00:00" } }} />);
    fireEvent.click(screen.getByRole("tab", { name: "运限" }));
    expect(screen.getByText(/需要日期、时间、时区和性别/)).toBeTruthy();
    expect(native).not.toHaveBeenCalled();
    native.mockRejectedValueOnce(new Error("服务不可达")).mockResolvedValueOnce(response("重试成功"));
    view.rerender(<XianQinPanel chart={chart("1988-04-30")} />);
    expect(await screen.findByText(/服务不可达/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "重试主命盘" }));
    expect(await screen.findByText("方向 重试成功")).toBeTruthy();
  });

  it("支持旧档案的布尔性别", async () => {
    native.mockResolvedValue(response("旧档案"));
    const oldChart = { params: { date: "1988-04-30", time: "10:00:00", zone: "+08:00", gender: false } };
    render(<XianQinPanel chart={oldChart} />);
    fireEvent.click(screen.getByRole("tab", { name: "星禽" }));
    expect(await screen.findByText("旧档案")).toBeTruthy();
    expect(native).toHaveBeenCalledWith("mingother/xianqin/main", expect.objectContaining({ gender: "female" }));
    fireEvent.click(screen.getByRole("tab", { name: "投胎" }));
    expect(screen.getByText(/女命/)).toBeTruthy();
  });
});
