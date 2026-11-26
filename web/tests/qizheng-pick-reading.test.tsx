import React from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QiZhengPickReading } from "../src/renderers/qizheng/QiZhengPickReading";

const data = {
  jdUt: 2461365.75,
  planets: [{ id: "Sun", label: "日", lonTropical: 0, lat: 0, speedLon: 1,
    retrograde: false, azimuth: 120, altitudeTrue: 20, altitudeAppa: 20.1 }],
  housesBySystem: { P: Array.from({ length: 12 }, (_, i) => i * 30) },
  staticHousesBySystem: null, staticAsc: null, stellarLon: null,
  ascmc: { asc: 0, mc: 270 }, rise: { sunrise: "06:00", sunset: "18:00", moonrise: null, moonset: null },
  lifeDeg: 0, lifeJd: 2461365.5, sunAzimuthSpeedDegPerMin: 0.2,
  trueSolarTime: "14:00:00", equationOfTimeMin: 4,
};

describe("天星择日信息", () => {
  it("展示已计算的择时、立命、升落与参考双列表", () => {
    render(<QiZhengPickReading electionData={data} transitParams={{ date: "2026-11-20", time: "14:05:00" }}
      election={{ eleLifeMode: "sunset", dynMode: "horizon", plate: "di" }}
      transitChart={{ chart: { objects: [{ id: "Sun", lon: 15.5 }] } }} />);
    expect(screen.getByText("2026-11-20 14:05:00")).toBeTruthy();
    expect(screen.getByText("日落立命 · 0.00°")).toBeTruthy();
    expect(screen.getByText("06:00 / 18:00")).toBeTruthy();
    expect(screen.getByText("14:00:00")).toBeTruthy();
    const row = screen.getByRole("row", { name: /日.*15戌30/ });
    expect(within(row).getByText("07辰山30")).toBeTruthy();
    expect(within(row).getByText("+20.00°")).toBeTruthy();
    expect(within(row).getByText("顺")).toBeTruthy();
  });

  it("黄道动盘使用所选宫头；逆行与地平下显示真实结果", () => {
    const { rerender } = render(<QiZhengPickReading electionData={data} election={{ hsys: "P", dynMode: "quick" }} />);
    expect(screen.getByText("07巽山30")).toBeTruthy();
    rerender(<QiZhengPickReading electionData={{ ...data, planets: [{ ...data.planets[0], retrograde: true, altitudeTrue: -1 }] }}
      election={{ hsys: "P", dynMode: "quick" }} />);
    expect(screen.getByText("逆")).toBeTruthy();
    expect(screen.getByText("−1.00°")).toBeTruthy();
  });

  it("请求中或失败时不保留旧盘，也不把缺失值显示为零", () => {
    const { rerender } = render(<QiZhengPickReading electionData={data} loading />);
    expect(screen.getByRole("status").textContent).toContain("计算中");
    expect(screen.queryByRole("table")).toBeNull();
    rerender(<QiZhengPickReading electionData={data} error="服务不可用" />);
    expect(screen.getByRole("alert").textContent).toContain("服务不可用");
    expect(screen.queryByRole("table")).toBeNull();
    rerender(<QiZhengPickReading electionData={{ ...data, lifeDeg: null, rise: {},
      planets: [{ ...data.planets[0], azimuth: null, altitudeTrue: null } as any] }} />);
    expect(screen.queryByText("日出立命 · 0.00°")).toBeNull();
    expect(screen.queryByText("07子山30")).toBeNull();
    expect(screen.queryByText("+0.00°")).toBeNull();
  });
});
