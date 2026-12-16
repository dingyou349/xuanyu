import React from "react";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { chooseSelectOption } from "./helpers/select";
import moduleResults from "./fixtures/module-results.json";

const mocks = vi.hoisted(() => ({ publicApi: vi.fn() }));
vi.mock("../src/api", () => ({ publicApi: mocks.publicApi }));
vi.mock("../src/components/ui/apple", () => ({
  AppleSelect: ({ label, value, options, onChange }: any) => (
    <button
      type="button"
      aria-label={String(label || "select")}
      onClick={() => {
        const first = options[0]?.value;
        const next = value === first ? options[1]?.value : first;
        if (next !== undefined) onChange?.(next);
      }}
    >
      {label || "select"}
    </button>
  ),
}));

import { INDIA_DASHA_VARIANT_SPECS } from "../src/renderers/vedic/vedicConstants";
import { VedicSettingsSidebar } from "../src/renderers/vedic/VedicSettingsSidebar";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";

describe("Original StarQue Dasha variants are configurable from mobile", () => {
  it("exposes the algorithm section and time step to keyboard and assistive technology", () => {
    render(<VedicSettingsSidebar fields={{}} onFieldsChange={() => {}} />);
    const algorithm = screen.getByRole("button", { name: /星盘与算法/ });
    expect(algorithm).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("combobox", { name: "微调时间" })).toBeInTheDocument();
    fireEvent.click(algorithm);
    expect(algorithm).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("combobox", { name: "Chara Kāraka" })).toBeInTheDocument();
    expect(screen.getByText(/自然大运算法当前固定采用 Varahamihira/)).toBeInTheDocument();
  });

  it("contains exactly the v3.12 original 23 variant keys, with valid defaults and choices", () => {
    expect(INDIA_DASHA_VARIANT_SPECS).toHaveLength(23);
    expect(new Set(INDIA_DASHA_VARIANT_SPECS.map((s) => s.key)).size).toBe(23);
    for (const spec of INDIA_DASHA_VARIANT_SPECS) {
      expect(spec.values).toContain(spec.default);
      expect(spec.affects.length).toBeGreaterThan(5);
    }
    const chara = INDIA_DASHA_VARIANT_SPECS.find((s) => s.key === "charaDirection")!;
    expect(chara.default).toBe("lagna_parity_sign");
    expect(chara.values).toContain("ninth_foot");
    const annual = INDIA_DASHA_VARIANT_SPECS.find((s) => s.key === "annualNakYearBasis")!;
    expect(annual.values).toEqual(["classical360", "julian365_25"]);
  });

  it("sends only non-default school changes to the Rust dashaVariants object", () => {
    const onFieldsChange = vi.fn();
    const base = { dashaVariants: {} };
    const { container, rerender } = render(<VedicSettingsSidebar fields={base} onFieldsChange={onFieldsChange} />);
    expect(screen.queryByRole("combobox", { name: "Chara 大运 12 座全序方向" })).not.toBeInTheDocument();
    const variants = screen.getByRole("button", { name: /大运流派细项/ });
    fireEvent.click(variants);
    const scrollPane = container.querySelector(".xuanyu-india-input-stack");
    expect(scrollPane).toContainElement(variants);
    expect(scrollPane).toContainElement(screen.getByRole("combobox", { name: INDIA_DASHA_VARIANT_SPECS.at(-1)!.affects }));
    chooseSelectOption("Chara 大运 12 座全序方向", "ninth_foot");
    expect(onFieldsChange).toHaveBeenLastCalledWith({ dashaVariants: { charaDirection: "ninth_foot" } });
    rerender(<VedicSettingsSidebar fields={{ dashaVariants: { charaDirection: "ninth_foot" } }} onFieldsChange={onFieldsChange} />);
    chooseSelectOption("Chara 大运 12 座全序方向", "lagna_parity_sign（默认）");
    expect(onFieldsChange).toHaveBeenLastCalledWith({ dashaVariants: {} });
  });
});

describe("vedic school recalculate", () => {
  it("印度流派等界面设置在严格接口重算后仍随命盘保留", async () => {
    const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", hsys: 3, zodiacal: 0 };
    const chart = { kind: "india", name: "测试", params, result: {} } as any;
    mocks.publicApi.mockResolvedValue({ ...chart, result: (moduleResults as any).india, params: { ...params, options: { indiaHsys: 3, indiaAyanamsa: "krishnamurti" } } });
    const openResult = vi.fn();
    const hook = renderHook(() => useTechniqueCalculation({
      modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...params, name: "测试" } as any,
      setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(),
      setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult,
    }));
    const selected = { ...params, indiaSchool: "kp", indiaAspectParadigm: "kp", indiaDirection: "clockwise", indiaLagnaRef: "moon" };
    act(() => hook.result.current.triggerTechnique("india", selected as any, undefined, { force: true }));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
    expect(openResult.mock.calls[0][0].params).toMatchObject(selected);
  });
});
