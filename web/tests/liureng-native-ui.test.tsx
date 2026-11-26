import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LiuRenNativeBoard } from "../src/renderers/liureng/LiuRenNativeBoard";
import { computeLiurenCase, previousMidTerm } from "../src/platform/liureng/compute";
import { Solar } from "lunar-javascript";

/**
 * 六壬真实工作台：天地盘/四课/三传全部来自原版函数体（金标见 parity 套件）。
 */
describe("大六壬真实起课", () => {
  const chart = { kind: "liureng-gods", params: { date: "2026-10-17", time: "12:00:00" } };

  it("盘式选择公布当前状态，并用方向键切换实际盘面", async () => {
    render(<LiuRenNativeBoard chart={chart} />);
    const square = await screen.findByRole("radio", { name: /十二宫方阵盘/ });
    expect(square).toHaveAttribute("aria-checked", "true");
    square.focus(); fireEvent.keyDown(square, { key: "ArrowRight" });
    const dial = screen.getByRole("radio", { name: /浑天双环式盘/ });
    await waitFor(() => expect(dial).toHaveAttribute("aria-checked", "true"));
    expect(screen.queryByRole("table", { name: "六壬天地盘" })).toBeNull();
  });

  it("渲染天地盘十二宫、四课与三传", async () => {
    render(<LiuRenNativeBoard chart={chart} />);
    const pan = await screen.findByRole("table", { name: "六壬天地盘" });
    expect(pan.querySelectorAll("tbody tr")).toHaveLength(12);
    const keTable = screen.getByRole("table", { name: "六壬四课" });
    expect(keTable.querySelectorAll("tbody tr")).toHaveLength(4);

    const expected = computeLiurenCase({ date: "2026-10-17", time: "12:00:00", guirengType: 2, diurnal: "auto" });
    expect(expected.ok).toBe(true);
    expect(document.body.textContent).toContain(expected.layout.guizi);
    expect(document.body.textContent).toContain(expected.sanChuan.name);
    expect(document.body.textContent).toContain(expected.sanChuan.cuang.join(" / "));
  });

  it("贵人法切换后按原版五档重排", async () => {
    render(<LiuRenNativeBoard chart={chart} />);
    await screen.findByRole("table", { name: "六壬天地盘" });
    fireEvent.change(screen.getByLabelText("六壬贵人法"), { target: { value: "0" } });
    const expected = computeLiurenCase({ date: "2026-10-17", time: "12:00:00", guirengType: 0, diurnal: "auto" });
    await waitFor(() => expect(document.body.textContent).toContain(expected.layout.guizi));
  });

  it("手动月将覆盖中气过宫并原样生效", async () => {
    render(<LiuRenNativeBoard chart={chart} />);
    fireEvent.change(screen.getByLabelText("六壬月将法"), { target: { value: "manual" } });
    fireEvent.change(screen.getByLabelText("六壬月将"), { target: { value: "辰" } });
    const expected = computeLiurenCase({
      date: "2026-10-17", time: "12:00:00", guirengType: 2, diurnal: "auto",
      yuejiangMethod: "manual", yuejiang: "辰",
    });
    await waitFor(() => expect(document.body.textContent).toContain("辰（手动）"));
    // 月将加时：天盘在「时支」位置落月将
    const timeIdx = expected.layout.downZi.indexOf(expected.layout.timezi);
    expect(expected.layout.upZi[timeIdx]).toBe("辰");
  });

  it("中气过宫：由前一中气推月将（2026-10-17 在霜降前 → 秋分后辰将）", () => {
    const lunar = Solar.fromYmdHms(2026, 10, 17, 12, 0, 0).getLunar();
    expect(previousMidTerm(lunar).name).toBe("秋分");
    const computed = computeLiurenCase({ date: "2026-10-17", time: "12:00:00" });
    expect(computed.meta?.yue).toBe("辰");
  });

  it("表单目录选项（params.options）在面板上生效：贵人法/昼夜/月将/阴阳归属", async () => {
    const options = { guirengType: 1, diurnal: "night", yuejiangMethod: "manual", yuejiang: "辰", yinyangSystem: "yinyang" } as const;
    render(
      <LiuRenNativeBoard chart={{ kind: "liureng-gods", params: { date: "2026-10-17", time: "12:00:00", options } }} />,
    );
    expect((screen.getByLabelText("六壬贵人法") as HTMLSelectElement).value).toBe("1");
    expect((screen.getByLabelText("六壬昼夜") as HTMLSelectElement).value).toBe("night");
    expect((screen.getByLabelText("六壬月将法") as HTMLSelectElement).value).toBe("manual");
    expect((screen.getByLabelText("六壬月将") as HTMLSelectElement).value).toBe("辰");
    expect((screen.getByLabelText("六壬阴阳归属") as HTMLSelectElement).value).toBe("yinyang");

    await screen.findByRole("table", { name: "六壬天地盘" });
    const expected = computeLiurenCase({ date: "2026-10-17", time: "12:00:00", ...options });
    expect(expected.ok).toBe(true);
    expect(document.body.textContent).toContain(expected.layout.guizi);
    expect(document.body.textContent).toContain("辰（手动）");
    expect(document.body.textContent).toContain("夜占");
  });

  it("缺日期时明确拒绝，不渲染盘面", async () => {
    render(<LiuRenNativeBoard chart={{ kind: "liureng-gods", params: {} }} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/需要真实公历日期/);
    expect(screen.queryByRole("table", { name: "六壬天地盘" })).toBeNull();
  });
});
