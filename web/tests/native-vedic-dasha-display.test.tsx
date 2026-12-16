import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { VedicDashaDeck } from "../src/renderers/vedic/VedicDashaDeck";
import { openVedicDeckTab } from "./helpers/vedic";

describe("India Dasha inspector consumes original native data", () => {
  it("renders actual D1 D60 source-deity segments, not a calculation from selected varga", () => {
    render(<VedicDashaDeck chartObj={{
      chart: { objects: [{ id: "Sun", lon: 10 }] },
      jyotish: { shashtiamsa: {
        available: true, planets: [
          { planet: "Sun", segment: 22, deityIndex: 22,
            deity: "Brahmā", nature: "benefic", signLabel: "双鱼" },
        ], beneficCount: 1, maleficCount: 0,
      }},
    }} />);
    openVedicDeckTab("分盘");
    expect(screen.getByText(/Brahmā/)).toHaveTextContent("第 22 / 60");
    expect(screen.getByText(/Brahmā/)).toHaveTextContent("双鱼");
  });

  it("renders native Jaimini Chara order without fabricating unavailable calendar dates", () => {
    render(<VedicDashaDeck chartParams={{ dashaSystem: "chara" }} chartObj={{
      jyotish: { extendedDashas: {
        chara: { system: "Chara", mahadashas: [
          { rasi: "Cancer", rasiLabel: "巨蟹", years: 11,
            antardashas: [{ rasi: "Gemini", rasiLabel: "双子", periodYears: 2, lord: "Mercury" }] },
        ]},
      }},
    }} />);
    expect(screen.getByText("巨蟹")).toBeInTheDocument();
    expect(screen.getByText("起止日历日期未提供")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /巨蟹/ }));
    expect(screen.getByText("双子")).toBeInTheDocument();
  });

  it("renders Naisargika period dates from Rust output", () => {
    render(<VedicDashaDeck chartParams={{ dashaSystem: "naisargika" }} chartObj={{
      jyotish: { dasha: { naisargika: { available: true, system: "Naisargika", periods: [
        { planet: "Moon", planetCN: "月", years: 1,
          start: "1993-06-26", end: "1994-06-26", startAge: 0, endAge: 1 },
      ]}}},
    }} />);
    expect(screen.getByText("1993-06-26 ~ 1994-06-26")).toBeInTheDocument();
    expect(screen.queryByText(/未返回 Rust/)).not.toBeInTheDocument();
  });
});
